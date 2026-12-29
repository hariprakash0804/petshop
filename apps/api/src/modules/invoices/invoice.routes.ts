import { Router, Request, Response } from 'express';
import { extractAuthUser } from '../../middleware/auth.middleware';
import { requireAuth } from '../../common/rbac';
import { AppError } from '../../common/errors';
import { invoiceService } from './invoice.service';

export const invoiceRouter = Router();

invoiceRouter.get('/:orderId/pdf', async (req: Request, res: Response) => {
  try {
    const user = requireAuth(extractAuthUser(req));
    const orderId = String(req.params.orderId ?? '');
    const invoice = await invoiceService.getInvoiceForUser(user, orderId);
    const pdfBuffer = await invoiceService.renderInvoicePdfBuffer(invoice);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`,
    );
    res.status(200).send(pdfBuffer);
  } catch (err) {
    if (err instanceof AppError) {
      const status =
        err.extensions?.code === 'UNAUTHENTICATED'
          ? 401
          : err.extensions?.code === 'FORBIDDEN'
            ? 403
            : err.extensions?.code === 'NOT_FOUND'
              ? 404
              : 400;
      res.status(status).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Failed to generate invoice PDF' });
  }
});
