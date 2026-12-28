import { OrderStatus, Prisma, RoleName, SellerStatus, WelfareReportStatus } from '@prisma/client';
import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { AuthUser, requirePermission } from '../../common/rbac';

export type AnalyticsGranularity = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class SimpleTtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly ttlMs = 15_000;

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T): void {
    this.store.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }

  invalidate(): void {
    this.store.clear();
  }
}

export const analyticsCache = new SimpleTtlCache();

export class AnalyticsService {
  async getDashboardOverview(actor: AuthUser, dateFrom?: string, dateTo?: string) {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);

    const cacheKey = `overview:${dateFrom ?? ''}:${dateTo ?? ''}`;
    const cached = analyticsCache.get<Record<string, number>>(cacheKey);
    if (cached) return cached;

    const dateFilter: Prisma.DateTimeFilter | undefined =
      dateFrom || dateTo
        ? {
            ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
            ...(dateTo ? { lte: new Date(dateTo) } : {}),
          }
        : undefined;

    const [
      revenueAgg,
      totalOrders,
      pendingOrders,
      totalCustomers,
      totalSellers,
      approvedSellers,
      pendingSellerApplications,
      totalProducts,
      activePetListings,
      soldPetsAgg,
      lowStockRows,
      pendingWelfareReviews,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: {
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
          ...(dateFilter ? { createdAt: dateFilter } : {}),
        },
        _sum: { grandTotal: true },
      }),
      prisma.order.count({
        where: dateFilter ? { createdAt: dateFilter } : {},
      }),
      prisma.order.count({
        where: { status: OrderStatus.PENDING },
      }),
      prisma.user.count({
        where: {
          deletedAt: null,
          roles: { some: { role: { name: RoleName.CUSTOMER } } },
        },
      }),
      prisma.sellerProfile.count(),
      prisma.sellerProfile.count({ where: { status: SellerStatus.APPROVED } }),
      prisma.sellerProfile.count({
        where: { status: { in: [SellerStatus.PENDING, SellerStatus.UNDER_REVIEW] } },
      }),
      prisma.product.count({ where: { deletedAt: null } }),
      prisma.livePetListing.count({ where: { status: 'AVAILABLE' } }),
      prisma.livePetListing.aggregate({
        where: { status: 'SOLD' },
        _count: { _all: true },
        _sum: { askingPrice: true },
      }),
      prisma.$queryRaw<Array<{ cnt: bigint }>>`
        SELECT COUNT(*)::bigint AS cnt
        FROM "Inventory"
        WHERE "quantity" <= "lowStockThreshold"
      `,
      prisma.petWelfareReport.count({
        where: { status: { in: [WelfareReportStatus.OPEN, WelfareReportStatus.UNDER_INVESTIGATION] } },
      }),
    ]);

    const result = {
      totalRevenue: Number(revenueAgg._sum.grandTotal ?? 0),
      totalOrders,
      pendingOrders,
      totalCustomers,
      totalSellers,
      approvedSellers,
      pendingSellerApplications,
      totalProducts,
      activePetListings,
      totalLivePetSalesCount: soldPetsAgg._count._all,
      totalLivePetSalesAmount: Number(soldPetsAgg._sum.askingPrice ?? 0),
      lowStockProducts: Number(lowStockRows[0]?.cnt ?? 0),
      pendingWelfareReviews,
    };

    analyticsCache.set(cacheKey, result);
    return result;
  }

  async getRevenueAnalytics(
    actor: AuthUser,
    granularity: AnalyticsGranularity = 'MONTH',
    dateFrom?: string,
    dateTo?: string,
  ) {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);

    const truncUnit =
      granularity === 'DAY'
        ? 'day'
        : granularity === 'WEEK'
          ? 'week'
          : granularity === 'YEAR'
            ? 'year'
            : 'month';

    const start = dateFrom ? new Date(dateFrom) : new Date(Date.now() - 180 * 86_400_000);
    const end = dateTo ? new Date(dateTo) : new Date();

    const rows = await prisma.$queryRawUnsafe<
      Array<{
        period: Date;
        revenue: string | number;
        orders: bigint;
      }>
    >(
      `
      SELECT DATE_TRUNC('${truncUnit}', "createdAt") AS period,
             COALESCE(SUM("grandTotal"), 0) AS revenue,
             COUNT(*)::bigint AS orders
      FROM "Order"
      WHERE "status" NOT IN ('CANCELLED', 'RETURNED')
        AND "createdAt" >= $1
        AND "createdAt" <= $2
      GROUP BY 1
      ORDER BY 1 ASC
      `,
      start,
      end,
    );

    const commissionRows = await prisma.$queryRawUnsafe<
      Array<{
        period: Date;
        commissions: string | number;
        seller_earnings: string | number;
      }>
    >(
      `
      SELECT DATE_TRUNC('${truncUnit}', "createdAt") AS period,
             COALESCE(SUM("commissionAmount"), 0) AS commissions,
             COALESCE(SUM("netEarnings"), 0) AS seller_earnings
      FROM "SellerCommission"
      WHERE "createdAt" >= $1
        AND "createdAt" <= $2
      GROUP BY 1
      ORDER BY 1 ASC
      `,
      start,
      end,
    );

    const commMap = new Map(
      commissionRows.map((c) => [
        c.period.toISOString(),
        { commissions: Number(c.commissions), sellerEarnings: Number(c.seller_earnings) },
      ]),
    );

    return rows.map((r) => {
      const iso = r.period.toISOString();
      const comm = commMap.get(iso);
      return {
        period: iso.slice(0, 10),
        revenue: Number(r.revenue),
        orders: Number(r.orders),
        commissions: comm?.commissions ?? 0,
        sellerEarnings: comm?.sellerEarnings ?? 0,
      };
    });
  }

  async getStatusDistributions(actor: AuthUser) {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);

    const [orderGroups, paymentGroups] = await Promise.all([
      prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.payment.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    return {
      orderStatuses: orderGroups.map((g) => ({ status: g.status, count: g._count._all })),
      paymentStatuses: paymentGroups.map((g) => ({ status: g.status, count: g._count._all })),
    };
  }

  async getTopProductsAndCategories(actor: AuthUser) {
    requirePermission(actor, PermissionKey.ANALYTICS_READ);

    const [topProducts, categoryRows, topSellers] = await Promise.all([
      prisma.product.findMany({
        where: { deletedAt: null },
        orderBy: { soldCount: 'desc' },
        take: 8,
        select: { id: true, name: true, sku: true, soldCount: true, basePrice: true },
      }),
      prisma.$queryRaw<Array<{ category: string; sales: string | number; units: bigint }>>`
        SELECT c."name" AS category,
               COALESCE(SUM(p."soldCount" * p."basePrice"), 0) AS sales,
               COALESCE(SUM(p."soldCount"), 0)::bigint AS units
        FROM "Category" c
        LEFT JOIN "Product" p ON p."categoryId" = c."id" AND p."deletedAt" IS NULL
        WHERE c."deletedAt" IS NULL
        GROUP BY c."id", c."name"
        ORDER BY sales DESC
        LIMIT 10
      `,
      prisma.sellerProfile.findMany({
        where: { status: SellerStatus.APPROVED },
        take: 5,
        include: {
          sellerOrders: {
            select: { grossAmount: true, netSellerEarnings: true },
          },
        },
      }),
    ]);

    return {
      topProducts: topProducts.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        soldCount: p.soldCount,
        estimatedRevenue: Number((p.soldCount * Number(p.basePrice)).toFixed(2)),
      })),
      categorySales: categoryRows.map((c) => ({
        category: c.category,
        sales: Number(c.sales),
        units: Number(c.units),
      })),
      topSellers: topSellers.map((s) => ({
        id: s.id,
        businessName: s.businessName,
        totalSales: Number(
          s.sellerOrders.reduce((sum, o) => sum + Number(o.grossAmount), 0).toFixed(2),
        ),
        orderCount: s.sellerOrders.length,
      })),
    };
  }
}

export const analyticsService = new AnalyticsService();
