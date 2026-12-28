import { PermissionKey } from '@petshop/shared';
import { prisma } from '../database/prisma';
import { AppError } from '../common/errors';
import { AuthUser, requirePermission } from '../common/rbac';

const FORMULA_PREFIXES = ['=', '+', '-', '@', '\t', '\r'];

export function escapeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return '""';
  let str = String(raw);
  if (FORMULA_PREFIXES.some((prefix) => str.startsWith(prefix))) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

export type CsvReportType =
  | 'CUSTOMERS'
  | 'SELLERS'
  | 'PRODUCTS'
  | 'ORDERS'
  | 'PAYMENTS'
  | 'INVENTORY'
  | 'COMMISSIONS'
  | 'PAYOUTS'
  | 'PET_LISTINGS'
  | 'WELFARE_REPORTS';

export async function exportReportCsv(
  actor: AuthUser,
  reportType: CsvReportType,
  dateFrom?: string,
  dateTo?: string,
): Promise<string> {
  const dateFilter =
    dateFrom || dateTo
      ? {
          ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
          ...(dateTo ? { lte: new Date(dateTo) } : {}),
        }
      : undefined;

  switch (reportType) {
    case 'CUSTOMERS': {
      requirePermission(actor, PermissionKey.USER_MANAGE);
      const rows = await prisma.user.findMany({
        where: { deletedAt: null, ...(dateFilter ? { createdAt: dateFilter } : {}) },
        select: { id: true, firstName: true, lastName: true, email: true, isSuspended: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['ID', 'Name', 'Email', 'Status', 'Created At'],
        rows.map((r) => [
          r.id,
          `${r.firstName} ${r.lastName}`,
          r.email,
          r.isSuspended ? 'SUSPENDED' : 'ACTIVE',
          r.createdAt.toISOString(),
        ]),
      );
    }

    case 'SELLERS': {
      requirePermission(actor, PermissionKey.SELLER_MANAGE);
      const rows = await prisma.sellerProfile.findMany({
        where: dateFilter ? { createdAt: dateFilter } : {},
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['ID', 'Business Name', 'Seller Name', 'State', 'Status', 'Products', 'Live Pets', 'Cert Expiry'],
        rows.map((s) => [
          s.id,
          s.businessName,
          s.sellerName,
          s.state,
          s.status,
          s.canSellProducts,
          s.canSellLivePets,
          s.certificateExpiryDate.toISOString().slice(0, 10),
        ]),
      );
    }

    case 'PRODUCTS': {
      requirePermission(actor, PermissionKey.PRODUCT_MANAGE);
      const rows = await prisma.product.findMany({
        where: { deletedAt: null },
        include: { category: true, brand: true },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['SKU', 'Name', 'Category', 'Brand', 'Price', 'Active', 'Sold'],
        rows.map((p) => [
          p.sku,
          p.name,
          p.category.name,
          p.brand.name,
          Number(p.basePrice).toFixed(2),
          p.isActive,
          p.soldCount,
        ]),
      );
    }

    case 'ORDERS': {
      requirePermission(actor, PermissionKey.ORDER_MANAGE);
      const rows = await prisma.order.findMany({
        where: dateFilter ? { createdAt: dateFilter } : {},
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['Order Number', 'Customer Email', 'Status', 'Payment Method', 'Subtotal', 'Tax', 'Shipping', 'Grand Total', 'Created At'],
        rows.map((o) => [
          o.orderNumber,
          o.user.email,
          o.status,
          o.paymentMethod,
          Number(o.subtotal).toFixed(2),
          Number(o.taxTotal).toFixed(2),
          Number(o.shippingTotal).toFixed(2),
          Number(o.grandTotal).toFixed(2),
          o.createdAt.toISOString(),
        ]),
      );
    }

    case 'PAYMENTS': {
      requirePermission(actor, PermissionKey.ORDER_MANAGE);
      const rows = await prisma.payment.findMany({
        where: dateFilter ? { createdAt: dateFilter } : {},
        include: { order: { select: { orderNumber: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['Payment ID', 'Order Number', 'Provider', 'Status', 'Amount', 'Created At'],
        rows.map((p) => [
          p.id,
          p.order.orderNumber,
          p.provider,
          p.status,
          Number(p.amount).toFixed(2),
          p.createdAt.toISOString(),
        ]),
      );
    }

    case 'INVENTORY': {
      requirePermission(actor, PermissionKey.INVENTORY_MANAGE);
      const rows = await prisma.inventory.findMany({
        include: { variant: { include: { product: true } } },
        orderBy: { quantity: 'asc' },
      });
      return buildCsv(
        ['SKU', 'Product', 'Variant', 'Quantity', 'Low Stock Threshold'],
        rows.map((i) => [
          i.variant.sku,
          i.variant.product.name,
          i.variant.name,
          i.quantity,
          i.lowStockThreshold,
        ]),
      );
    }

    case 'COMMISSIONS': {
      requirePermission(actor, PermissionKey.PAYOUT_MANAGE);
      const rows = await prisma.sellerCommission.findMany({
        where: dateFilter ? { createdAt: dateFilter } : {},
        include: { seller: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['ID', 'Seller', 'Rate %', 'Commission', 'Net Earnings', 'Eligible', 'Payout ID'],
        rows.map((c) => [
          c.id,
          c.seller.businessName,
          Number(c.commissionRate).toFixed(2),
          Number(c.commissionAmount).toFixed(2),
          Number(c.netEarnings).toFixed(2),
          c.isEligible,
          c.payoutId ?? 'UNPAID',
        ]),
      );
    }

    case 'PAYOUTS': {
      requirePermission(actor, PermissionKey.PAYOUT_MANAGE);
      const rows = await prisma.payout.findMany({
        where: dateFilter ? { createdAt: dateFilter } : {},
        include: { seller: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['Payout ID', 'Seller', 'Amount', 'Status', 'Reference', 'Created At'],
        rows.map((p) => [
          p.id,
          p.seller.businessName,
          Number(p.amount).toFixed(2),
          p.status,
          p.reference ?? '',
          p.createdAt.toISOString(),
        ]),
      );
    }

    case 'PET_LISTINGS': {
      requirePermission(actor, PermissionKey.PET_LISTING_MODERATE);
      const rows = await prisma.livePetListing.findMany({
        include: { seller: { select: { businessName: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['ID', 'Pet Name', 'Species', 'Breed', 'Age Weeks', 'Price', 'Status', 'Seller'],
        rows.map((l) => [
          l.id,
          l.petName,
          l.species,
          l.breed,
          l.ageWeeks,
          Number(l.askingPrice).toFixed(2),
          l.status,
          l.seller.businessName,
        ]),
      );
    }

    case 'WELFARE_REPORTS': {
      requirePermission(actor, PermissionKey.WELFARE_REPORT_REVIEW);
      const rows = await prisma.petWelfareReport.findMany({
        include: { listing: { select: { petName: true, species: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return buildCsv(
        ['Report ID', 'Pet', 'Species', 'Reason', 'Status', 'Created At'],
        rows.map((r) => [
          r.id,
          r.listing.petName,
          r.listing.species,
          r.reason,
          r.status,
          r.createdAt.toISOString(),
        ]),
      );
    }

    default:
      throw new AppError('Unsupported CSV report type', 'BAD_USER_INPUT');
  }
}
