import PDFDocument from 'pdfkit';
import { Prisma } from '@prisma/client';
import { PermissionKey, formatINR } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AppError } from '../../common/errors';
import { AuthUser, requirePermission } from '../../common/rbac';

export class InvoiceService {
  private async allocateInvoiceNumberTx(
    tx: Prisma.TransactionClient,
    prefix: string,
  ): Promise<string> {
    await tx.invoiceSequence.upsert({
      where: { prefix },
      update: {},
      create: { prefix, nextNumber: 1 },
    });

    const rows = await tx.$queryRaw<Array<{ nextNumber: number }>>`
      UPDATE "InvoiceSequence"
      SET "nextNumber" = "nextNumber" + 1, "updatedAt" = NOW()
      WHERE "prefix" = ${prefix}
      RETURNING "nextNumber" - 1 AS "nextNumber"
    `;

    const seq = rows[0]?.nextNumber ?? 1;
    const year = new Date().getFullYear();
    return `${prefix}-${year}-${String(seq).padStart(6, '0')}`;
  }

  async generateInvoiceForOrder(orderId: string) {
    const existing = await prisma.invoice.findUnique({ where: { orderId } });
    if (existing) {
      return existing;
    }

    return prisma.$transaction(async (tx) => {
      const again = await tx.invoice.findUnique({ where: { orderId } });
      if (again) {
        return again;
      }

      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      if (!order) {
        throw new AppError('Order not found for invoice generation', 'NOT_FOUND');
      }

      const settingRow = await tx.platformSetting.findUnique({
        where: { key: 'PLATFORM_CONFIG' },
      });
      const cfg = (settingRow?.value as Record<string, unknown> | null) ?? {};
      const prefix = typeof cfg.invoicePrefix === 'string' && cfg.invoicePrefix ? cfg.invoicePrefix : 'PS-INV';
      const invoiceNumber = await this.allocateInvoiceNumberTx(tx, prefix);

      const sellerIdentitySnapshot = {
        legalName: typeof cfg.legalBusinessName === 'string' ? cfg.legalBusinessName : 'PetShop 2.0 Commerce',
        gstin: typeof cfg.gstin === 'string' ? cfg.gstin : null,
        state: typeof cfg.platformState === 'string' ? cfg.platformState : 'Tamil Nadu',
      };

      let cgstTotal = 0;
      let sgstTotal = 0;
      let igstTotal = 0;
      for (const item of order.items) {
        cgstTotal += Number(item.cgstAmount);
        sgstTotal += Number(item.sgstAmount);
        igstTotal += Number(item.igstAmount);
      }
      if (cgstTotal === 0 && sgstTotal === 0 && igstTotal === 0 && Number(order.taxTotal) > 0) {
        igstTotal = Number(order.taxTotal);
      }

      const payment = order.payments[0];
      const taxableTotal = Math.max(0, Number(order.subtotal) - Number(order.discountTotal));

      return tx.invoice.create({
        data: {
          orderId: order.id,
          invoiceNumber,
          currency: order.currency,
          sellerIdentitySnapshot: sellerIdentitySnapshot as Prisma.InputJsonValue,
          billingAddressSnapshot: order.shippingAddressSnapshot as Prisma.InputJsonValue,
          shippingAddressSnapshot: order.shippingAddressSnapshot as Prisma.InputJsonValue,
          lineItemsSnapshot: order.items.map((it) => ({
            productName: it.productNameSnapshot,
            variantName: it.variantNameSnapshot,
            sku: it.skuSnapshot,
            hsnCode: it.hsnCode,
            quantity: it.quantity,
            unitPrice: Number(it.unitPrice),
            discountAmount: Number(it.discountAmount),
            cgstAmount: Number(it.cgstAmount),
            sgstAmount: Number(it.sgstAmount),
            igstAmount: Number(it.igstAmount),
            lineTotal: Number(it.lineTotal),
          })) as Prisma.InputJsonValue,
          subtotal: order.subtotal,
          discountTotal: order.discountTotal,
          taxableTotal,
          cgstTotal,
          sgstTotal,
          igstTotal,
          shippingTotal: order.shippingTotal,
          grandTotal: order.grandTotal,
          paymentMethod: order.paymentMethod,
          paymentStatus: payment?.status ?? 'PENDING',
        },
      });
    });
  }

  async getInvoiceForUser(actor: AuthUser, orderId: string) {
    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new AppError('Order not found', 'NOT_FOUND');
    }

    const isAdmin = actor.permissions.includes(PermissionKey.ORDER_MANAGE);
    if (!isAdmin && order.userId !== actor.id) {
      throw new AppError('Not authorized to access this invoice', 'FORBIDDEN');
    }

    return this.generateInvoiceForOrder(orderId);
  }

  async issueCreditNote(actor: AuthUser, orderId: string) {
    requirePermission(actor, PermissionKey.ORDER_MANAGE);
    const invoice = await this.generateInvoiceForOrder(orderId);
    if (invoice.creditNoteNumber) {
      return invoice;
    }

    return prisma.$transaction(async (tx) => {
      const creditNoteNumber = await this.allocateInvoiceNumberTx(tx, 'PS-CN');
      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { creditNoteNumber },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: 'CREDIT_NOTE_ISSUED',
          entityType: 'Invoice',
          entityId: invoice.id,
          metadata: { orderId, creditNoteNumber },
        },
      });
      return updated;
    });
  }

  async renderInvoicePdfBuffer(invoice: Awaited<ReturnType<typeof this.generateInvoiceForOrder>>): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const seller = invoice.sellerIdentitySnapshot as {
        legalName?: string;
        gstin?: string | null;
        state?: string;
      };
      const ship = invoice.shippingAddressSnapshot as {
        recipient?: string;
        streetLine1?: string;
        city?: string;
        state?: string;
        postalCode?: string;
      };
      const items = invoice.lineItemsSnapshot as Array<{
        productName: string;
        sku: string;
        hsnCode?: string | null;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
      }>;

      doc.fontSize(18).text('TAX INVOICE', { align: 'right' });
      doc.fontSize(10).text(`Invoice No: ${invoice.invoiceNumber}`, { align: 'right' });
      doc.text(`Issued: ${invoice.issuedAt.toISOString().slice(0, 10)}`, { align: 'right' });
      if (invoice.creditNoteNumber) {
        doc.text(`Credit Note: ${invoice.creditNoteNumber}`, { align: 'right' });
      }

      doc.moveUp(3);
      doc.fontSize(14).text(seller.legalName ?? 'PetShop 2.0 Commerce');
      doc.fontSize(10).text(`State: ${seller.state ?? 'Tamil Nadu'}`);
      if (seller.gstin) {
        doc.text(`GSTIN: ${seller.gstin}`);
      }

      doc.moveDown(1.5);
      doc.fontSize(11).text('Bill To / Ship To:', { underline: true });
      doc.fontSize(10).text(
        `${ship.recipient ?? ''}\n${ship.streetLine1 ?? ''}\n${ship.city ?? ''}, ${ship.state ?? ''} - ${ship.postalCode ?? ''}`,
      );

      doc.moveDown(1);
      doc.fontSize(11).text('Line Items:', { underline: true });
      doc.moveDown(0.5);
      for (const item of items) {
        doc.fontSize(10).text(
          `${item.productName} (${item.sku})${item.hsnCode ? ` [HSN: ${item.hsnCode}]` : ''} — Qty ${item.quantity} × ${formatINR(item.unitPrice)} = ${formatINR(item.lineTotal)}`,
        );
      }

      doc.moveDown(1);
      doc.fontSize(10).text(`Subtotal: ${formatINR(Number(invoice.subtotal))}`, { align: 'right' });
      doc.text(`Discount: -${formatINR(Number(invoice.discountTotal))}`, { align: 'right' });
      doc.text(`Taxable Value: ${formatINR(Number(invoice.taxableTotal))}`, { align: 'right' });
      doc.text(`CGST: ${formatINR(Number(invoice.cgstTotal))}`, { align: 'right' });
      doc.text(`SGST: ${formatINR(Number(invoice.sgstTotal))}`, { align: 'right' });
      doc.text(`IGST: ${formatINR(Number(invoice.igstTotal))}`, { align: 'right' });
      doc.text(`Shipping: ${formatINR(Number(invoice.shippingTotal))}`, { align: 'right' });
      doc.fontSize(12).text(`Grand Total (${invoice.currency}): ${formatINR(Number(invoice.grandTotal))}`, {
        align: 'right',
      });
      doc.moveDown(0.5);
      doc.fontSize(9).text(`Payment: ${invoice.paymentMethod} (${invoice.paymentStatus})`);

      doc.end();
    });
  }
}

export const invoiceService = new InvoiceService();
