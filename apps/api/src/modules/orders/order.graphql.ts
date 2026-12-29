import { OrderStatus, PaymentStatus } from '@prisma/client';
import { PermissionKey, ShippingMethod } from '@petshop/shared';
import { requireAuth, requirePermission } from '../../common/rbac';
import { inventoryService } from '../inventory/inventory.service';
import { paymentService } from '../payments/payment.service';
import { orderService } from './order.service';
import type { GraphQLContext } from '../../app';

export const orderTypeDefs = /* GraphQL */ `
  enum ShippingMethod {
    STANDARD
    EXPRESS
  }

  enum PaymentProvider {
    COD
    STRIPE_STUB
    RAZORPAY
  }

  enum PaymentStatus {
    PENDING
    PROCESSING
    AUTHORIZED
    PAID
    FAILED
    CANCELLED
    REFUND_PENDING
    REFUNDED
    PARTIALLY_REFUNDED
  }

  enum OrderStatus {
    PENDING
    CONFIRMED
    PROCESSING
    SHIPPED
    DELIVERED
    CANCELLED
    RETURN_REQUESTED
    RETURNED
  }

  type ShippingQuote {
    method: ShippingMethod!
    label: String!
    fee: Float!
    estimatedDays: String!
  }

  type CheckoutPricing {
    subtotal: Float!
    itemDiscountTotal: Float!
    couponDiscountTotal: Float!
    discountTotal: Float!
    taxTotal: Float!
    shippingTotal: Float!
    grandTotal: Float!
    appliedCouponCode: String
    shippingQuote: ShippingQuote!
  }

  type OrderItem {
    id: ID!
    variantId: ID!
    productNameSnapshot: String!
    variantNameSnapshot: String!
    skuSnapshot: String!
    originalUnitPrice: Float!
    unitPrice: Float!
    discountAmount: Float!
    quantity: Int!
    lineTotal: Float!
  }

  type OrderStatusHistory {
    id: ID!
    fromStatus: OrderStatus
    toStatus: OrderStatus!
    changedById: ID
    note: String
    createdAt: String!
  }

  type PaymentTransaction {
    id: ID!
    status: PaymentStatus!
    amount: Float!
    providerRef: String
    note: String
    createdAt: String!
  }

  type Payment {
    id: ID!
    provider: PaymentProvider!
    status: PaymentStatus!
    amount: Float!
    transactionRef: String
    createdAt: String!
    transactions: [PaymentTransaction!]!
  }

  type ReturnRequest {
    id: ID!
    orderId: ID!
    reason: String!
    description: String
    status: String!
    refundStatus: String!
    refundAmount: Float
    inventoryRestored: Boolean!
    resolutionNote: String
    createdAt: String!
  }

  type OrderCustomerSummary {
    id: ID!
    email: String!
    firstName: String!
    lastName: String!
  }

  type Order {
    id: ID!
    orderNumber: String!
    status: OrderStatus!
    subtotal: Float!
    discountTotal: Float!
    shippingTotal: Float!
    taxTotal: Float!
    grandTotal: Float!
    shippingMethod: String!
    paymentMethod: PaymentProvider!
    shippingAddressJson: String!
    notes: String
    createdAt: String!
    user: OrderCustomerSummary!
    items: [OrderItem!]!
    statusHistory: [OrderStatusHistory!]!
    payments: [Payment!]!
    returnRequests: [ReturnRequest!]!
  }

  type InventoryTransactionLog {
    id: ID!
    type: String!
    quantityDelta: Int!
    referenceId: String
    note: String
    createdAt: String!
    productName: String!
    variantName: String!
    sku: String!
  }

  input PlaceOrderInput {
    addressId: ID!
    shippingMethod: ShippingMethod = STANDARD
    paymentMethod: PaymentProvider = COD
    couponCode: String
    idempotencyKey: String!
    notes: String
  }

  input RequestReturnInput {
    orderId: ID!
    reason: String!
    description: String
  }

  input AdminOrderFilterInput {
    status: OrderStatus
    search: String
    dateFrom: String
    dateTo: String
  }

  type RazorpayOrderPayload {
    keyId: String!
    providerOrderId: String!
    amountPaise: Int!
    currency: String!
    orderId: ID!
    orderNumber: String!
  }

  type PaymentReconciliationItem {
    paymentId: ID!
    orderId: ID!
    orderNumber: String!
    provider: PaymentProvider!
    status: PaymentStatus!
    amountPaise: Int!
    currency: String!
    consistent: Boolean!
    issues: [String!]!
  }

  input VerifyRazorpayPaymentInput {
    orderId: ID!
    razorpayPaymentId: String!
    razorpaySignature: String!
  }

  extend type Query {
    previewCheckout(shippingMethod: ShippingMethod = STANDARD, couponCode: String): CheckoutPricing!
    myOrders: [Order!]!
    myOrder(id: ID!): Order!
    trackOrder(orderNumber: String!): Order!
    adminOrders(filter: AdminOrderFilterInput): [Order!]!
    adminOrder(id: ID!): Order!
    inventoryTransactions(limit: Int = 50): [InventoryTransactionLog!]!
    adminPaymentReconciliation(verifyWithGateway: Boolean = false): [PaymentReconciliationItem!]!
  }

  extend type Mutation {
    placeOrder(input: PlaceOrderInput!): Order!
    createRazorpayOrder(orderId: ID!): RazorpayOrderPayload!
    verifyRazorpayPayment(input: VerifyRazorpayPaymentInput!): Order!
    adminRefundPayment(paymentId: ID!, amountInr: Float, reason: String, idempotencyKey: String): Payment!
    cancelOrder(orderId: ID!, reason: String!): Order!
    requestReturn(input: RequestReturnInput!): ReturnRequest!
    updateOrderStatus(orderId: ID!, status: OrderStatus!, note: String): Order!
    cancelOrderByAdmin(orderId: ID!, reason: String!): Order!
    approveReturn(returnRequestId: ID!, note: String, restoreInventory: Boolean = true): ReturnRequest!
    rejectReturn(returnRequestId: ID!, note: String!): ReturnRequest!
    updatePaymentStatus(paymentId: ID!, status: PaymentStatus!, note: String): Payment!
  }
`;

export const orderResolvers = {
  Order: {
    subtotal: (p: { subtotal: unknown }) => Number(p.subtotal),
    discountTotal: (p: { discountTotal: unknown }) => Number(p.discountTotal),
    shippingTotal: (p: { shippingTotal: unknown }) => Number(p.shippingTotal),
    taxTotal: (p: { taxTotal: unknown }) => Number(p.taxTotal),
    grandTotal: (p: { grandTotal: unknown }) => Number(p.grandTotal),
    shippingAddressJson: (p: { shippingAddressSnapshot: unknown }) =>
      JSON.stringify(p.shippingAddressSnapshot),
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  OrderItem: {
    originalUnitPrice: (p: { originalUnitPrice: unknown }) => Number(p.originalUnitPrice),
    unitPrice: (p: { unitPrice: unknown }) => Number(p.unitPrice),
    discountAmount: (p: { discountAmount: unknown }) => Number(p.discountAmount),
    lineTotal: (p: { lineTotal: unknown }) => Number(p.lineTotal),
  },

  OrderStatusHistory: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  Payment: {
    amount: (p: { amount: unknown }) => Number(p.amount),
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  PaymentTransaction: {
    amount: (p: { amount: unknown }) => Number(p.amount),
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  ReturnRequest: {
    refundAmount: (p: { refundAmount: unknown }) =>
      p.refundAmount !== null && p.refundAmount !== undefined ? Number(p.refundAmount) : null,
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  Query: {
    previewCheckout: async (
      _parent: unknown,
      args: { shippingMethod?: ShippingMethod; couponCode?: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return orderService.previewCheckout(user.id, args);
    },

    myOrders: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return orderService.getMyOrders(user.id);
    },

    myOrder: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return orderService.getMyOrder(user.id, args.id);
    },

    trackOrder: async (_parent: unknown, args: { orderNumber: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return orderService.trackOrder(user.id, args.orderNumber);
    },

    adminOrders: async (
      _parent: unknown,
      args: { filter?: { status?: OrderStatus; search?: string; dateFrom?: string; dateTo?: string } },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return orderService.adminListOrders(actor, args.filter);
    },

    adminOrder: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return orderService.adminGetOrder(actor, args.id);
    },

    inventoryTransactions: async (
      _parent: unknown,
      args: { limit?: number },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      const rows = await inventoryService.listInventoryTransactions(actor, args.limit);
      return rows.map((r) => ({
        id: r.id,
        type: r.type,
        quantityDelta: r.quantityDelta,
        referenceId: r.referenceId,
        note: r.note,
        createdAt: r.createdAt.toISOString(),
        productName: r.inventory.variant.product.name,
        variantName: r.inventory.variant.name,
        sku: r.inventory.variant.sku,
      }));
    },

    adminPaymentReconciliation: async (
      _parent: unknown,
      args: { verifyWithGateway?: boolean },
      ctx: GraphQLContext,
    ) => {
      const actor = requirePermission(ctx.user, PermissionKey.ANALYTICS_READ);
      return paymentService.reconcilePayments(actor, args.verifyWithGateway ?? false);
    },
  },

  Mutation: {
    placeOrder: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return orderService.placeOrder(user.id, args.input);
    },

    createRazorpayOrder: async (_parent: unknown, args: { orderId: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return paymentService.createRazorpayOrderForCustomer(user.id, args.orderId);
    },

    verifyRazorpayPayment: async (
      _parent: unknown,
      args: { input: { orderId: string; razorpayPaymentId: string; razorpaySignature: string } },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return paymentService.verifyRazorpayCheckoutPayment(user.id, args.input);
    },

    adminRefundPayment: async (
      _parent: unknown,
      args: { paymentId: string; amountInr?: number; reason?: string; idempotencyKey?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requirePermission(ctx.user, PermissionKey.ORDER_MANAGE);
      return paymentService.processRazorpayRefund(
        actor,
        args.paymentId,
        args.amountInr,
        args.reason,
        undefined,
        args.idempotencyKey,
      );
    },

    cancelOrder: async (
      _parent: unknown,
      args: { orderId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return orderService.cancelOrderByCustomer(user.id, args);
    },

    requestReturn: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return orderService.requestReturn(user.id, args.input);
    },

    updateOrderStatus: async (
      _parent: unknown,
      args: { orderId: string; status: OrderStatus; note?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return orderService.adminUpdateOrderStatus(actor, args.orderId, args.status, args.note);
    },

    cancelOrderByAdmin: async (
      _parent: unknown,
      args: { orderId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return orderService.adminUpdateOrderStatus(
        actor,
        args.orderId,
        OrderStatus.CANCELLED,
        args.reason,
      );
    },

    approveReturn: async (
      _parent: unknown,
      args: { returnRequestId: string; note?: string; restoreInventory?: boolean },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return orderService.approveReturn(
        actor,
        args.returnRequestId,
        args.note,
        args.restoreInventory ?? true,
      );
    },

    rejectReturn: async (
      _parent: unknown,
      args: { returnRequestId: string; note: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return orderService.rejectReturn(actor, args.returnRequestId, args.note);
    },

    updatePaymentStatus: async (
      _parent: unknown,
      args: { paymentId: string; status: PaymentStatus; note?: string },
      ctx: GraphQLContext,
    ) => {
      requirePermission(ctx.user, PermissionKey.ORDER_MANAGE);
      return paymentService.transitionPaymentStatus({
        paymentId: args.paymentId,
        nextStatus: args.status,
        note: args.note,
      });
    },
  },
};
