import { PermissionKey, sendMessageSchema } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser } from '../../common/rbac';
import { sanitizePlainText } from '../../utils/sanitize';
import { notificationService } from '../notifications/notification.service';

export class MessagingService {
  async listMyConversations(userId: string) {
    const convs = await prisma.conversation.findMany({
      where: {
        participants: { some: { userId } },
      },
      include: {
        participants: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return convs.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      lastMessage: c.messages[0]?.body ?? null,
    }));
  }

  async getConversation(actor: AuthUser, conversationId: string) {
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { id: true, firstName: true, lastName: true } } },
        },
      },
    });

    if (!conv) {
      throw new AppError('Conversation not found', 'NOT_FOUND');
    }

    const isParticipant = conv.participants.some((p) => p.userId === actor.id);
    const isAdminOnReported =
      conv.status === 'REPORTED' && actor.permissions.includes(PermissionKey.USER_MANAGE);

    if (!isParticipant && !isAdminOnReported) {
      throw new AppError('You do not have access to this conversation', 'FORBIDDEN');
    }

    return {
      ...conv,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
      messages: conv.messages.map((m) => ({
        ...m,
        senderName: `${m.sender.firstName} ${m.sender.lastName}`,
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }

  async sendMessage(userId: string, input: unknown) {
    const parsed = sendMessageSchema.safeParse(input);
    if (!parsed.success) {
      throw new AppError('Invalid message input', 'BAD_USER_INPUT', {
        fields: parsed.error.flatten().fieldErrors,
      });
    }

    const data = parsed.data;
    const cleanBody = sanitizePlainText(data.body);
    if (!cleanBody) {
      throw new AppError('Message cannot be empty', 'BAD_USER_INPUT');
    }
    let conversationId = data.conversationId;
    let recipientIds: string[] = [];

    if (conversationId) {
      const conv = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: true },
      });
      if (!conv) {
        throw new AppError('Conversation not found', 'NOT_FOUND');
      }
      if (!conv.participants.some((p) => p.userId === userId)) {
        throw new AppError('You are not a participant in this conversation', 'FORBIDDEN');
      }
      recipientIds = conv.participants.filter((p) => p.userId !== userId).map((p) => p.userId);
    } else {
      if (!data.recipientUserId || data.recipientUserId === userId) {
        throw new AppError('Valid recipientUserId is required', 'BAD_USER_INPUT');
      }
      const recipient = await prisma.user.findUnique({ where: { id: data.recipientUserId } });
      if (!recipient) {
        throw new AppError('Recipient not found', 'NOT_FOUND');
      }

      const created = await prisma.conversation.create({
        data: {
          contextType: data.contextType,
          contextId: data.contextId ?? null,
          status: 'OPEN',
          participants: {
            create: [{ userId }, { userId: data.recipientUserId }],
          },
        },
      });
      conversationId = created.id;
      recipientIds = [data.recipientUserId];
    }

    const msg = await prisma.$transaction(async (tx) => {
      const m = await tx.message.create({
        data: {
          conversationId: conversationId!,
          senderId: userId,
          body: cleanBody,
        },
        include: { sender: { select: { firstName: true, lastName: true } } },
      });

      await tx.conversation.update({
        where: { id: conversationId! },
        data: { updatedAt: new Date() },
      });

      return m;
    });

    for (const rid of recipientIds) {
      await notificationService.dispatch({
        userId: rid,
        type: 'MESSAGE',
        title: 'New Message',
        message: `${msg.sender.firstName}: ${data.body.slice(0, 80)}`,
        linkUrl: `/messages/${conversationId}`,
      });
    }

    return {
      ...msg,
      senderName: `${msg.sender.firstName} ${msg.sender.lastName}`,
      createdAt: msg.createdAt.toISOString(),
    };
  }

  async markConversationRead(userId: string, conversationId: string): Promise<boolean> {
    const updated = await prisma.conversationParticipant.updateMany({
      where: { conversationId, userId },
      data: { lastReadAt: new Date() },
    });
    if (updated.count === 0) {
      throw new AppError('Conversation not found', 'NOT_FOUND');
    }
    return true;
  }

  async reportConversation(userId: string, conversationId: string, reason: string): Promise<boolean> {
    const part = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!part) {
      throw new AppError('Conversation not found', 'NOT_FOUND');
    }
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { status: 'REPORTED', reportNotes: reason },
    });
    return true;
  }
}

export const messagingService = new MessagingService();
