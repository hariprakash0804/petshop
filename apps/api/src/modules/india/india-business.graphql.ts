import { INDIAN_STATES_AND_UTS, PermissionKey, ShippingMethod } from '@petshop/shared';
import { requireAuth, requirePermission } from '../../common/rbac';
import { gstTaxService } from '../tax/gst-tax.service';
import { invoiceService } from '../invoices/invoice.service';
import { shippingService } from '../shipping/shipping.service';
import { privacyService } from '../privacy/privacy.service';
import type { GraphQLContext } from '../../app';

export const indiaBusinessTypeDefs = /* GraphQL */ `
  type TaxRuleDTO {
    id: ID!
    version: Int!
    cgstPercent: Float!
    sgstPercent: Float!
    igstPercent: Float!
    isInclusive: Boolean!
    effectiveFrom: String!
    effectiveTo: String
    isActive: Boolean!
    createdAt: String!
  }

  type TaxCategoryDTO {
    id: ID!
    code: String!
    name: String!
    hsnCode: String
    description: String
    isActive: Boolean!
    createdAt: String!
    updatedAt: String!
    rules: [TaxRuleDTO!]!
  }

  type ShippingQuotePreviewDTO {
    method: String!
    label: String!
    fee: Float!
    handlingFee: Float
    codAllowed: Boolean
    zoneName: String
    estimatedDays: String!
  }

  type ShippingZoneDTO {
    id: ID!
    name: String!
    state: String
    pinPrefixes: [String!]!
    isServiceable: Boolean!
    codAllowed: Boolean!
    baseFee: Float!
    freeShippingThreshold: Float!
    handlingFee: Float!
    perKgFee: Float!
    estimatedDays: String!
    isActive: Boolean!
  }

  type InvoiceDTO {
    id: ID!
    orderId: ID!
    invoiceNumber: String!
    creditNoteNumber: String
    currency: String!
    subtotal: Float!
    discountTotal: Float!
    taxableTotal: Float!
    cgstTotal: Float!
    sgstTotal: Float!
    igstTotal: Float!
    shippingTotal: Float!
    grandTotal: Float!
    paymentMethod: String!
    paymentStatus: String!
    issuedAt: String!
  }

  type PrivacyConsentDTO {
    id: ID!
    purpose: String!
    granted: Boolean!
    policyVersion: String!
    source: String!
    createdAt: String!
  }

  type DataExportRequestDTO {
    id: ID!
    status: String!
    createdAt: String!
    completedAt: String
  }

  type AccountDeletionRequestDTO {
    id: ID!
    userId: ID!
    reason: String
    status: String!
    reviewNote: String
    createdAt: String!
    reviewedAt: String
  }

  type PrivacySummaryDTO {
    consents: [PrivacyConsentDTO!]!
    exports: [DataExportRequestDTO!]!
    deletions: [AccountDeletionRequestDTO!]!
  }

  type CompliancePolicyDTO {
    id: ID!
    policyKey: String!
    version: String!
    title: String!
    summary: String!
    isActive: Boolean!
    publishedAt: String!
  }

  input CreateTaxCategoryInput {
    code: String!
    name: String!
    hsnCode: String
    description: String
    isActive: Boolean = true
  }

  input CreateTaxRuleInput {
    taxCategoryId: ID!
    cgstPercent: Float!
    sgstPercent: Float!
    igstPercent: Float!
    isInclusive: Boolean = false
    effectiveFrom: String
    effectiveTo: String
  }

  input UpdateTaxCategoryInput {
    name: String
    hsnCode: String
    description: String
    isActive: Boolean
  }

  input UpsertShippingZoneInput {
    name: String!
    state: String
    pinPrefixes: [String!]!
    isServiceable: Boolean = true
    codAllowed: Boolean = true
    baseFee: Float = 49
    freeShippingThreshold: Float = 499
    handlingFee: Float = 0
    perKgFee: Float = 0
    estimatedDays: String = "3-5 business days"
    isActive: Boolean = true
  }

  extend type Query {
    indianStates: [String!]!
    taxCategories: [TaxCategoryDTO!]!
    shippingZones: [ShippingZoneDTO!]!
    previewPinShipping(postalCode: String!, method: ShippingMethod = STANDARD, netSubtotal: Float = 300, totalWeightGrams: Int = 500): ShippingQuotePreviewDTO!
    myInvoice(orderId: ID!): InvoiceDTO!
    myPrivacySummary: PrivacySummaryDTO!
    adminDeletionRequests: [AccountDeletionRequestDTO!]!
    compliancePolicies: [CompliancePolicyDTO!]!
  }

  extend type Mutation {
    createTaxCategory(input: CreateTaxCategoryInput!): TaxCategoryDTO!
    updateTaxCategory(id: ID!, input: UpdateTaxCategoryInput!): TaxCategoryDTO!
    createTaxRuleVersion(input: CreateTaxRuleInput!): TaxRuleDTO!
    upsertShippingZone(input: UpsertShippingZoneInput!): ShippingZoneDTO!
    issueCreditNote(orderId: ID!): InvoiceDTO!
    recordPrivacyConsent(purpose: String!, granted: Boolean!, policyVersion: String!, source: String = "WEB"): PrivacyConsentDTO!
    requestDataExport: DataExportRequestDTO!
    requestAccountDeletion(reason: String): AccountDeletionRequestDTO!
    adminReviewDeletionRequest(requestId: ID!, status: String!, reviewNote: String): AccountDeletionRequestDTO!
    adminPublishCompliancePolicy(policyKey: String!, version: String!, title: String!, summary: String!): CompliancePolicyDTO!
  }
`;

export const indiaBusinessResolvers = {
  Query: {
    indianStates: () => [...INDIAN_STATES_AND_UTS],
    taxCategories: async () => {
      const rows = await gstTaxService.listTaxCategories();
      return rows.map((c) => ({
        ...c,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
        rules: c.rules.map((r) => ({
          ...r,
          cgstPercent: Number(r.cgstPercent),
          sgstPercent: Number(r.sgstPercent),
          igstPercent: Number(r.igstPercent),
          effectiveFrom: r.effectiveFrom.toISOString(),
          effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        })),
      }));
    },
    previewPinShipping: async (
      _p: unknown,
      args: { postalCode: string; method?: ShippingMethod; netSubtotal?: number; totalWeightGrams?: number },
      ctx: GraphQLContext,
    ) => {
      requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      return shippingService.quoteShippingForPin({
        postalCode: args.postalCode,
        method: args.method ?? 'STANDARD',
        netSubtotal: args.netSubtotal ?? 300,
        totalWeightGrams: args.totalWeightGrams ?? 500,
      });
    },
    shippingZones: async () => {
      const zones = await shippingService.listShippingZones();
      return zones.map((z) => ({
        ...z,
        baseFee: Number(z.baseFee),
        freeShippingThreshold: Number(z.freeShippingThreshold),
        handlingFee: Number(z.handlingFee),
        perKgFee: Number(z.perKgFee),
      }));
    },
    myInvoice: async (_p: unknown, args: { orderId: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      const inv = await invoiceService.getInvoiceForUser(user, args.orderId);
      return {
        ...inv,
        subtotal: Number(inv.subtotal),
        discountTotal: Number(inv.discountTotal),
        taxableTotal: Number(inv.taxableTotal),
        cgstTotal: Number(inv.cgstTotal),
        sgstTotal: Number(inv.sgstTotal),
        igstTotal: Number(inv.igstTotal),
        shippingTotal: Number(inv.shippingTotal),
        grandTotal: Number(inv.grandTotal),
        issuedAt: inv.issuedAt.toISOString(),
      };
    },
    myPrivacySummary: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      const s = await privacyService.getMyPrivacySummary(user.id);
      return {
        consents: s.consents.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
        exports: s.exports.map((e) => ({
          ...e,
          createdAt: e.createdAt.toISOString(),
          completedAt: e.completedAt ? e.completedAt.toISOString() : null,
        })),
        deletions: s.deletions.map((d) => ({
          ...d,
          createdAt: d.createdAt.toISOString(),
          reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
        })),
      };
    },
    adminDeletionRequests: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.USER_MANAGE);
      const rows = await privacyService.adminListDeletionRequests(actor);
      return rows.map((d) => ({
        ...d,
        createdAt: d.createdAt.toISOString(),
        reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
      }));
    },
    compliancePolicies: async () => {
      const rows = await privacyService.listCompliancePolicies();
      return rows.map((p) => ({ ...p, publishedAt: p.publishedAt.toISOString() }));
    },
  },
  Mutation: {
    createTaxCategory: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const cat = await gstTaxService.createTaxCategory(actor, args.input);
      return {
        ...cat,
        createdAt: cat.createdAt.toISOString(),
        updatedAt: cat.updatedAt.toISOString(),
        rules: [],
      };
    },
    updateTaxCategory: async (
      _p: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const cat = await gstTaxService.updateTaxCategory(actor, args.id, args.input);
      return {
        ...cat,
        createdAt: cat.createdAt.toISOString(),
        updatedAt: cat.updatedAt.toISOString(),
        rules: cat.rules.map((r) => ({
          ...r,
          cgstPercent: Number(r.cgstPercent),
          sgstPercent: Number(r.sgstPercent),
          igstPercent: Number(r.igstPercent),
          effectiveFrom: r.effectiveFrom.toISOString(),
          effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
    createTaxRuleVersion: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const r = await gstTaxService.createTaxRuleVersion(actor, args.input);
      return {
        ...r,
        cgstPercent: Number(r.cgstPercent),
        sgstPercent: Number(r.sgstPercent),
        igstPercent: Number(r.igstPercent),
        effectiveFrom: r.effectiveFrom.toISOString(),
        effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      };
    },
    upsertShippingZone: async (_p: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const z = await shippingService.upsertShippingZone(actor, args.input);
      return {
        ...z,
        baseFee: Number(z.baseFee),
        freeShippingThreshold: Number(z.freeShippingThreshold),
        handlingFee: Number(z.handlingFee),
        perKgFee: Number(z.perKgFee),
      };
    },
    issueCreditNote: async (_p: unknown, args: { orderId: string }, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.ORDER_MANAGE);
      const inv = await invoiceService.issueCreditNote(actor, args.orderId);
      return {
        ...inv,
        subtotal: Number(inv.subtotal),
        discountTotal: Number(inv.discountTotal),
        taxableTotal: Number(inv.taxableTotal),
        cgstTotal: Number(inv.cgstTotal),
        sgstTotal: Number(inv.sgstTotal),
        igstTotal: Number(inv.igstTotal),
        shippingTotal: Number(inv.shippingTotal),
        grandTotal: Number(inv.grandTotal),
        issuedAt: inv.issuedAt.toISOString(),
      };
    },
    recordPrivacyConsent: async (
      _p: unknown,
      args: { purpose: string; granted: boolean; policyVersion: string; source?: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      const c = await privacyService.recordConsent({
        userId: user.id,
        purpose: args.purpose,
        granted: args.granted,
        policyVersion: args.policyVersion,
        source: args.source ?? 'WEB',
      });
      return { ...c, createdAt: c.createdAt.toISOString() };
    },
    requestDataExport: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      const e = await privacyService.requestDataExport(user.id);
      return {
        ...e,
        createdAt: e.createdAt.toISOString(),
        completedAt: e.completedAt ? e.completedAt.toISOString() : null,
      };
    },
    requestAccountDeletion: async (
      _p: unknown,
      args: { reason?: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      const d = await privacyService.requestAccountDeletion(user.id, args.reason);
      return {
        ...d,
        createdAt: d.createdAt.toISOString(),
        reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
      };
    },
    adminReviewDeletionRequest: async (
      _p: unknown,
      args: { requestId: string; status: 'APPROVED' | 'REJECTED'; reviewNote?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requirePermission(ctx.user, PermissionKey.USER_MANAGE);
      const d = await privacyService.adminReviewDeletionRequest(
        actor,
        args.requestId,
        args.status,
        args.reviewNote,
      );
      return {
        ...d,
        createdAt: d.createdAt.toISOString(),
        reviewedAt: d.reviewedAt ? d.reviewedAt.toISOString() : null,
      };
    },
    adminPublishCompliancePolicy: async (
      _p: unknown,
      args: { policyKey: string; version: string; title: string; summary: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const p = await privacyService.adminPublishCompliancePolicy(actor, args);
      return { ...p, publishedAt: p.publishedAt.toISOString() };
    },
  },
};
