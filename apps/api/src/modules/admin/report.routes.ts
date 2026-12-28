import { Router, Request, Response } from 'express';
import { extractAuthUser } from '../../middleware/auth.middleware';
import { requireAuth } from '../../common/rbac';
import { AppError } from '../../common/errors';
import { CsvReportType, exportReportCsv } from '../../utils/csv';

export const adminReportRouter = Router();

adminReportRouter.get('/:reportType/export', async (req: Request, res: Response) => {
  try {
    const user = requireAuth(extractAuthUser(req));
    const rawType = Array.isArray(req.params.reportType)
      ? req.params.reportType[0]
      : req.params.reportType;
    const reportType = (rawType ?? '').toUpperCase() as CsvReportType;
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;

    const csv = await exportReportCsv(user, reportType, dateFrom, dateTo);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="petshop-${reportType.toLowerCase()}.csv"`,
    );
    res.status(200).send(csv);
  } catch (err) {
    if (err instanceof AppError) {
      const code = err.extensions?.code;
      const status = code === 'UNAUTHENTICATED' ? 401 : code === 'FORBIDDEN' ? 403 : 400;
      res.status(status).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: 'Failed to export report' });
  }
});
