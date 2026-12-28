import { ReviewStatus } from '@prisma/client';
import { requireAuth } from '../../common/rbac';
import { AnalyticsGranularity, analyticsCache, analyticsService } from '../analytics/analytics.service';
import { adminFinancialService } from '../analytics/admin-financial.service';
import { adminInventoryService } from '../inventory/admin-inventory.service';
import { adminCustomerService } from '../users/admin-customer.service';
import { adminSettingsService } from './admin-settings.service';
import { CsvReportType, exportReportCsv } from '../../utils/csv';
import type { GraphQLContext } from '../../app';

export const adminTypeDefs = /* GraphQL */ `
  enum AnalyticsGranularity {
    DAY
    WEEK
    MONTH
    YEAR
  }

  enum CsvReportType {
    CUSTOMERS
    SELLERS
    PRODUCTS
    ORDERS
    PAYMENTS
    INVENTORY
    COMMISSIONS
    PAYOUTS
    PET_LISTINGS
    WELFARE_REPORTS
  }

  type AdminDashboardOverview {
    totalRevenue: Float!
    totalOrders: Int!
    pendingOrders: Int!
    totalCustomers: Int!
    totalSellers: Int!
    approvedSellers: Int!
    pendingSellerApplications: Int!
    totalProducts: Int!
    activePetListings: Int!
    totalLivePetSalesCount: Int!
    totalLivePetSalesAmount: Float!
    lowStockProducts: Int!
    pendingWelfareReviews: Int!
  }

  type RevenueAnalyticsPoint {
    period: String!
    revenue: Float!
    orders: Int!
    commissions: Float!
    sellerEarnings: Float!
  }

  type StatusCount {
    status: String!
    count: Int!
  }

  type StatusDistributions {
    orderStatuses: [StatusCount!]!
    paymentStatuses: [StatusCount!]!
  }

  type TopProductMetric {
    id: ID!
    name: String!
    sku: String!
    soldCount: Int!
    estimatedRevenue: Float!
  }

  type CategorySalesMetric {
    category: String!
    sales: Float!
    units: Int!
  }

  type TopSellerMetric {
    id: ID!
    businessName: String!
    totalSales: Float!
    orderCount: Int!
  }

  type CatalogPerformanceMetrics {
    topProducts: [TopProductMetric!]!
    categorySales: [CategorySalesMetric!]!
    topSellers: [TopSellerMetric!]!
  }

  type AdminCustomerRow {
    id: ID!
    email: String!
    firstName: String!
    lastName: String!
    phone: String
    isActive: Boolean!
    isSuspended: Boolean!
    lastLoginAt: String
    createdAt: String!
    totalOrders: Int!
    totalSpending: Float!
  }

  type PaginatedAdminCustomers {
    items: [AdminCustomerRow!]!
    total: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
  }

  type AdminCustomerDetail {
    id: ID!
    email: String!
    firstName: String!
    lastName: String!
    phone: String
    isActive: Boolean!
    isSuspended: Boolean!
    createdAt: String!
    lastLoginAt: String
    addresses: [Address!]!
  }

  type AdminInventoryRow {
    id: ID!
    variantId: ID!
    sku: String!
    productName: String!
    variantName: String!
    categoryName: String!
    sellerName: String!
    quantity: Int!
    lowStockThreshold: Int!
    isLowStock: Boolean!
  }

  type LowStockAlert {
    id: ID!
    inventoryId: ID!
    variantId: ID!
    threshold: Int!
    currentQuantity: Int!
    status: String!
    createdAt: String!
  }

  type AdminFinancialSummary {
    grossProductSales: Float!
    discounts: Float!
    shippingRevenue: Float!
    taxCollected: Float!
    refunds: Float!
    platformCommissions: Float!
    sellerPayableBalance: Float!
    paidSellerPayouts: Float!
    pendingPayouts: Float!
  }

  type AdminPaymentRow {
    id: ID!
    provider: String!
    status: String!
    amount: Float!
    transactionRef: String
    createdAt: String!
    orderNumber: String!
    customerEmail: String!
  }

  type AdminCommissionRow {
    id: ID!
    sellerId: ID!
    sellerName: String!
    commissionRate: Float!
    commissionAmount: Float!
    netEarnings: Float!
    isEligible: Boolean!
    payoutId: ID
    createdAt: String!
  }

  type AdminPayoutRow {
    id: ID!
    sellerId: ID!
    sellerName: String!
    amount: Float!
    status: String!
    reference: String
    createdAt: String!
  }

  type AdminAuditLogRow {
    id: ID!
    action: String!
    entityType: String!
    entityId: String
    actorEmail: String!
    metadataJson: String
    createdAt: String!
  }

  type PaginatedAuditLogs {
    items: [AdminAuditLogRow!]!
    total: Int!
    page: Int!
    pageSize: Int!
    totalPages: Int!
  }

  type PlatformSettings {
    platformName: String!
    currency: String!
    taxRatePercent: Float!
    freeShippingThreshold: Float!
    standardShippingFee: Float!
    expressShippingFee: Float!
    defaultCommissionPercent: Float!
    defaultLowStockThreshold: Int!
  }

  input PlatformSettingsInput {
    platformName: String!
    currency: String!
    taxRatePercent: Float!
    freeShippingThreshold: Float!
    standardShippingFee: Float!
    expressShippingFee: Float!
    defaultCommissionPercent: Float!
    defaultLowStockThreshold: Int!
  }

  type AdminReviewRow {
    id: ID!
    productName: String!
    userEmail: String!
    rating: Int!
    title: String
    comment: String!
    status: String!
    createdAt: String!
  }

  extend type Query {
    adminDashboardOverview(dateFrom: String, dateTo: String): AdminDashboardOverview!
    adminRevenueAnalytics(
      granularity: AnalyticsGranularity = MONTH
      dateFrom: String
      dateTo: String
    ): [RevenueAnalyticsPoint!]!
    adminStatusDistributions: StatusDistributions!
    adminCatalogPerformance: CatalogPerformanceMetrics!
    adminCustomers(
      search: String
      status: String
      page: Int = 1
      pageSize: Int = 15
    ): PaginatedAdminCustomers!
    adminCustomer(id: ID!): AdminCustomerDetail!
    adminInventory(search: String, lowStockOnly: Boolean, outOfStockOnly: Boolean): [AdminInventoryRow!]!
    adminLowStockAlerts(status: String): [LowStockAlert!]!
    adminFinancialSummary: AdminFinancialSummary!
    adminPayments: [AdminPaymentRow!]!
    adminCommissions: [AdminCommissionRow!]!
    adminPayouts: [AdminPayoutRow!]!
    adminAuditLogs(action: String, entityType: String, page: Int = 1, pageSize: Int = 25): PaginatedAuditLogs!
    adminPlatformSettings: PlatformSettings!
    adminReviews(status: String): [AdminReviewRow!]!
    adminExportCsv(reportType: CsvReportType!, dateFrom: String, dateTo: String): String!
  }

  extend type Mutation {
    suspendCustomer(customerId: ID!, reason: String!): Boolean!
    reactivateCustomer(customerId: ID!): Boolean!
    adjustInventory(variantId: ID!, quantityDelta: Int!, note: String!): Boolean!
    acknowledgeLowStockAlert(alertId: ID!): LowStockAlert!
    updateSellerCommissionRate(sellerId: ID!, ratePercent: Float!): SellerProfile!
    updatePlatformSettings(input: PlatformSettingsInput!): PlatformSettings!
    moderateReview(reviewId: ID!, status: String!): Boolean!
    moderateProductApproval(productId: ID!, approvalStatus: String!, isActive: Boolean!): Boolean!
  }
`;

export const adminResolvers = {
  LowStockAlert: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  Query: {
    adminDashboardOverview: async (
      _parent: unknown,
      args: { dateFrom?: string; dateTo?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return analyticsService.getDashboardOverview(actor, args.dateFrom, args.dateTo);
    },

    adminRevenueAnalytics: async (
      _parent: unknown,
      args: { granularity?: AnalyticsGranularity; dateFrom?: string; dateTo?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return analyticsService.getRevenueAnalytics(
        actor,
        args.granularity,
        args.dateFrom,
        args.dateTo,
      );
    },

    adminStatusDistributions: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return analyticsService.getStatusDistributions(actor);
    },

    adminCatalogPerformance: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return analyticsService.getTopProductsAndCategories(actor);
    },

    adminCustomers: async (
      _parent: unknown,
      args: { search?: string; status?: 'ACTIVE' | 'SUSPENDED'; page?: number; pageSize?: number },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminCustomerService.listCustomers(actor, args);
    },

    adminCustomer: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return adminCustomerService.getCustomerDetail(actor, args.id);
    },

    adminInventory: async (
      _parent: unknown,
      args: { search?: string; lowStockOnly?: boolean; outOfStockOnly?: boolean },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminInventoryService.listInventory(actor, args);
    },

    adminLowStockAlerts: async (
      _parent: unknown,
      args: { status?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminInventoryService.listLowStockAlerts(actor, args.status);
    },

    adminFinancialSummary: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return adminFinancialService.getFinancialSummary(actor);
    },

    adminPayments: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      const rows = await adminFinancialService.listPayments(actor);
      return rows.map((p) => ({
        id: p.id,
        provider: p.provider,
        status: p.status,
        amount: Number(p.amount),
        transactionRef: p.transactionRef,
        createdAt: p.createdAt.toISOString(),
        orderNumber: p.order.orderNumber,
        customerEmail: p.order.user.email,
      }));
    },

    adminCommissions: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      const rows = await adminFinancialService.listCommissions(actor);
      return rows.map((c) => ({
        id: c.id,
        sellerId: c.sellerId,
        sellerName: c.seller.businessName,
        commissionRate: Number(c.commissionRate),
        commissionAmount: Number(c.commissionAmount),
        netEarnings: Number(c.netEarnings),
        isEligible: c.isEligible,
        payoutId: c.payoutId,
        createdAt: c.createdAt.toISOString(),
      }));
    },

    adminPayouts: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      const rows = await adminFinancialService.listPayouts(actor);
      return rows.map((p) => ({
        id: p.id,
        sellerId: p.sellerId,
        sellerName: p.seller.businessName,
        amount: Number(p.amount),
        status: p.status,
        reference: p.reference,
        createdAt: p.createdAt.toISOString(),
      }));
    },

    adminAuditLogs: async (
      _parent: unknown,
      args: { action?: string; entityType?: string; page?: number; pageSize?: number },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminSettingsService.listAuditLogs(actor, args);
    },

    adminPlatformSettings: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return adminSettingsService.getPlatformSettings(actor);
    },

    adminReviews: async (_parent: unknown, args: { status?: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      const rows = await adminSettingsService.listReviews(actor, args.status as ReviewStatus | undefined);
      return rows.map((r) => ({
        id: r.id,
        productName: r.product.name,
        userEmail: r.user.email,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
      }));
    },

    adminExportCsv: async (
      _parent: unknown,
      args: { reportType: CsvReportType; dateFrom?: string; dateTo?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return exportReportCsv(actor, args.reportType, args.dateFrom, args.dateTo);
    },
  },

  Mutation: {
    suspendCustomer: async (
      _parent: unknown,
      args: { customerId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      analyticsCache.invalidate();
      return adminCustomerService.suspendCustomer(actor, args.customerId, args.reason);
    },

    reactivateCustomer: async (
      _parent: unknown,
      args: { customerId: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      analyticsCache.invalidate();
      return adminCustomerService.reactivateCustomer(actor, args.customerId);
    },

    adjustInventory: async (
      _parent: unknown,
      args: { variantId: string; quantityDelta: number; note: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      analyticsCache.invalidate();
      await adminInventoryService.adjustInventory(
        actor,
        args.variantId,
        args.quantityDelta,
        args.note,
      );
      return true;
    },

    acknowledgeLowStockAlert: async (
      _parent: unknown,
      args: { alertId: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminInventoryService.acknowledgeLowStockAlert(actor, args.alertId);
    },

    updateSellerCommissionRate: async (
      _parent: unknown,
      args: { sellerId: string; ratePercent: number },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminFinancialService.updateSellerCommissionRate(
        actor,
        args.sellerId,
        args.ratePercent,
      );
    },

    updatePlatformSettings: async (
      _parent: unknown,
      args: { input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return adminSettingsService.updatePlatformSettings(actor, args.input);
    },

    moderateReview: async (
      _parent: unknown,
      args: { reviewId: string; status: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      await adminSettingsService.moderateReview(actor, args.reviewId, args.status as ReviewStatus);
      return true;
    },

    moderateProductApproval: async (
      _parent: unknown,
      args: { productId: string; approvalStatus: 'APPROVED' | 'REJECTED' | 'FLAGGED'; isActive: boolean },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      analyticsCache.invalidate();
      await adminSettingsService.moderateProductApproval(
        actor,
        args.productId,
        args.approvalStatus,
        args.isActive,
      );
      return true;
    },
  },
};
