import { Prisma } from '@prisma/client';
import { PermissionKey, createSupportTicketSchema } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';
import { sanitizePlainText } from '../../utils/sanitize';

function generateTicketNumber(): string {
  return `TKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export class SupportService {
  async createTicket(userId: string, input: unknown) {
    const parsed = createSupportTicketSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid support ticket input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const cleanSubject = sanitizePlainText(data.subject);
    const cleanDescription = sanitizePlainText(data.description);
    if (!cleanSubject || !cleanDescription) {
      throw new AppError('Subject and description cannot be empty', 'BAD_USER_INPUT');
    }

    return prisma.$transaction(async (tx) => {
      const ticket = await tx.supportTicket.create({
        data: {
          ticketNumber: generateTicketNumber(),
          userId,
          category: data.category,
          priority: data.category === 'PET_WELFARE' ? 'HIGH' : 'MEDIUM',
          status: 'OPEN',
          subject: cleanSubject,
          description: cleanDescription,
          attachmentUrls: (data.attachmentUrls ?? []) as Prisma.InputJsonValue,
          messages: {
            create: {
              senderId: userId,
              body: cleanDescription,
              isInternalNote: false,
            },
          },
        },
        include: { messages: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'SUPPORT_TICKET_CREATED',
          entityType: 'SupportTicket',
          entityId: ticket.id,
          metadata: { category: data.category, ticketNumber: ticket.ticketNumber },
        },
      });

      return ticket;
    });
  }

  async listMyTickets(userId: string) {
    return prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getTicket(actor: AuthUser, ticketId: string) {
    const isAdmin =
      actor.permissions.includes(PermissionKey.USER_MANAGE) ||
      actor.permissions.includes(PermissionKey.ORDER_MANAGE);

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
        assignments: { orderBy: { assignedAt: 'desc' } },
      },
    });

    if (!ticket) {
      throw new AppError('Support ticket not found', 'NOT_FOUND');
    }

    if (!isAdmin && ticket.userId !== actor.id) {
      throw new AppError('Support ticket not found', 'NOT_FOUND');
    }

    // Never expose internal admin notes to customers
    const visibleMessages = isAdmin
      ? ticket.messages
      : ticket.messages.filter((m) => !m.isInternalNote);

    return {
      ...ticket,
      messages: visibleMessages,
    };
  }

  async replyToTicket(
    actor: AuthUser,
    ticketId: string,
    body: string,
    isInternalNote = false,
  ) {
    const cleanBody = sanitizePlainText(body);
    if (!cleanBody) {
      throw new AppError('Reply message cannot be empty', 'BAD_USER_INPUT');
    }

    const isAdmin =
      actor.permissions.includes(PermissionKey.USER_MANAGE) ||
      actor.permissions.includes(PermissionKey.ORDER_MANAGE);

    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw new AppError('Support ticket not found', 'NOT_FOUND');
    }

    if (!isAdmin && ticket.userId !== actor.id) {
      throw new AppError('Support ticket not found', 'NOT_FOUND');
    }

    if (isInternalNote && !isAdmin) {
      throw new AppError('Only administrators can add internal notes', 'FORBIDDEN');
    }

    return prisma.$transaction(async (tx) => {
      const msg = await tx.supportTicketMessage.create({
        data: {
          ticketId,
          senderId: actor.id,
          body: cleanBody,
          isInternalNote,
        },
      });

      if (!isInternalNote) {
        await tx.supportTicket.update({
          where: { id: ticketId },
          data: {
            status: isAdmin ? 'WAITING_FOR_CUSTOMER' : 'IN_PROGRESS',
          },
        });
      }

      return msg;
    });
  }

  async closeTicket(actor: AuthUser, ticketId: string) {
    const isAdmin =
      actor.permissions.includes(PermissionKey.USER_MANAGE) ||
      actor.permissions.includes(PermissionKey.ORDER_MANAGE);

    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket || (!isAdmin && ticket.userId !== actor.id)) {
      throw new AppError('Support ticket not found', 'NOT_FOUND');
    }

    return prisma.supportTicket.update({
      where: { id: ticketId },
      data: { status: 'CLOSED' },
    });
  }

  async adminListTickets(actor: AuthUser, status?: string) {
    requirePermission(actor, PermissionKey.USER_MANAGE);
    return prisma.supportTicket.findMany({
      where: status ? { status } : {},
      orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
      take: 100,
    });
  }

  async assignTicket(actor: AuthUser, ticketId: string, assignedToId: string) {
    requirePermission(actor, PermissionKey.USER_MANAGE);
    return prisma.$transaction(async (tx) => {
      await tx.supportTicketAssignment.create({
        data: {
          ticketId,
          assignedToId,
          assignedById: actor.id,
        },
      });
      return tx.supportTicket.update({
        where: { id: ticketId },
        data: { status: 'IN_PROGRESS' },
      });
    });
  }

  async updateTicketStatus(
    actor: AuthUser,
    ticketId: string,
    status: string,
    priority?: string,
  ) {
    requirePermission(actor, PermissionKey.USER_MANAGE);
    return prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        status,
        ...(priority ? { priority } : {}),
      },
    });
  }
}

export const supportService = new SupportService();
