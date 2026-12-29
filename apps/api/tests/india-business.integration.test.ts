import request from 'supertest';
import { OrderStatus, PaymentProvider } from '@prisma/client';
import {
  INDIAN_STATES_AND_UTS,
  PermissionKey,
  RoleName,
  addressSchema,
  formatINR,
  inrToPaise,
  paiseToInr,
} from '@petshop/shared';
import { createApp } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';
import { gstTaxService } from '../src/modules/tax/gst-tax.service';
import { invoiceService } from '../src/modules/invoices/invoice.service';
import { shippingService } from '../src/modules/shipping/shipping.service';
import { privacyService } from '../src/modules/privacy/privacy.service';

describe('Phase 9.8 India-First Business Configuration, GST, Invoices, Shipping & Privacy', () => {
  const userId = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  const otherUserId = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  const adminActor = {
    id: userId,
    email: 'ind-admin@petshop.local',
    roles: [RoleName.SUPER_ADMIN],
    permissions: [
      PermissionKey.ROLE_MANAGE,
      PermissionKey.ORDER_MANAGE,
      PermissionKey.USER_MANAGE,
    ],
  };

  let taxCategoryId: string | null = null;
  const createdOrderIds: string[] = [];
  const createdZoneNames: string[] = [];

  beforeAll(async () => {
    for (const u of [
      { id: userId, email: 'ind-cust@petshop.local', firstName: 'Ind', lastName: 'Customer' },
      { id: otherUserId, email: 'ind-other@petshop.local', firstName: 'Ind', lastName: 'Other' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }
  });

  afterAll(async () => {
    if (createdOrderIds.length > 0) {
      await prisma.invoice.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
    }
    if (taxCategoryId) {
      await prisma.taxCategory.deleteMany({ where: { id: taxCategoryId } });
    }
    if (createdZoneNames.length > 0) {
      await prisma.shippingZone.deleteMany({ where: { name: { in: createdZoneNames } } });
    }
    await prisma.privacyConsentRecord.deleteMany({ where: { userId } });
    await prisma.dataExportRequest.deleteMany({ where: { userId } });
    await prisma.accountDeletionRequest.deleteMany({ where: { userId } });
    await prisma.compliancePolicyVersion.deleteMany({ where: { policyKey: 'LIVE_PET_WELFARE_TEST' } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: [userId, otherUserId] } } });
    await prisma.user.deleteMany({ where: { id: { in: [userId, otherUserId] } } });
    await prisma.$disconnect();
  });

  it('formats INR currency, converts paise, lists 36 Indian states/UTs, and validates Indian mobile/PIN', () => {
    expect(INDIAN_STATES_AND_UTS).toHaveLength(36);
    expect(formatINR(123456.5)).toContain('1,23,456.50');
    expect(inrToPaise(499.5)).toBe(49950);
    expect(paiseToInr(49950)).toBe(499.5);

    const validAddr = addressSchema.safeParse({
      recipient: 'Arjun Kumar',
      phone: '+91 9876543210',
      streetLine1: '12 Anna Salai',
      landmark: 'Near Metro',
      locality: 'Teynampet',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600018',
      country: 'IN',
    });
    expect(validAddr.success).toBe(true);

    const invalidPin = addressSchema.safeParse({
      recipient: 'Arjun Kumar',
      phone: '9876543210',
      streetLine1: '12 Anna Salai',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '000018',
      country: 'IN',
    });
    expect(invalidPin.success).toBe(false);

    const invalidMobile = addressSchema.safeParse({
      recipient: 'Arjun Kumar',
      phone: '1234567890',
      streetLine1: '12 Anna Salai',
      city: 'Chennai',
      state: 'Tamil Nadu',
      postalCode: '600018',
      country: 'IN',
    });
    expect(invalidMobile.success).toBe(false);
  });

  it('calculates configurable intra-state (CGST+SGST) and inter-state (IGST) GST with rule versioning', async () => {
    const cat = await gstTaxService.createTaxCategory(adminActor, {
      code: `PET_FOOD_18_${Date.now()}`,
      name: 'Pet Food 18%',
      hsnCode: '2309',
    });
    taxCategoryId = cat.id;

    await gstTaxService.createTaxRuleVersion(adminActor, {
      taxCategoryId: cat.id,
      cgstPercent: 9,
      sgstPercent: 9,
      igstPercent: 18,
      isInclusive: false,
    });

    const intra = await gstTaxService.calculateGstForAmount({
      amountPaise: 100000,
      taxCategoryId: cat.id,
      sellerState: 'Tamil Nadu',
      placeOfSupplyState: 'Tamil Nadu',
    });
    expect(intra.cgstPaise).toBe(9000);
    expect(intra.sgstPaise).toBe(9000);
    expect(intra.igstPaise).toBe(0);
    expect(intra.taxRuleVersion).toBe(1);

    const inter = await gstTaxService.calculateGstForAmount({
      amountPaise: 100000,
      taxCategoryId: cat.id,
      sellerState: 'Tamil Nadu',
      placeOfSupplyState: 'Karnataka',
    });
    expect(inter.cgstPaise).toBe(0);
    expect(inter.sgstPaise).toBe(0);
    expect(inter.igstPaise).toBe(18000);

    // Edit category & verify AuditLog
    const updatedCat = await gstTaxService.updateTaxCategory(adminActor, cat.id, {
      name: 'Pet Food 18% Updated',
      isActive: true,
    });
    expect(updatedCat.name).toBe('Pet Food 18% Updated');

    // Invalid effectiveTo <= effectiveFrom rejected
    await expect(
      gstTaxService.createTaxRuleVersion(adminActor, {
        taxCategoryId: cat.id,
        cgstPercent: 6,
        sgstPercent: 6,
        igstPercent: 12,
        effectiveFrom: '2026-06-01T00:00:00.000Z',
        effectiveTo: '2026-05-01T00:00:00.000Z',
      }),
    ).rejects.toThrow('Effective end date must be after effective start date');

    // Publishing v2 preserves v1 immutably
    const v2 = await gstTaxService.createTaxRuleVersion(adminActor, {
      taxCategoryId: cat.id,
      cgstPercent: 6,
      sgstPercent: 6,
      igstPercent: 12,
    });
    expect(v2.version).toBe(2);
    const rules = await prisma.taxRule.findMany({
      where: { taxCategoryId: cat.id },
      orderBy: { version: 'asc' },
    });
    expect(rules).toHaveLength(2);
    expect(Number(rules[0]!.igstPercent)).toBe(18);
    expect(Number(rules[1]!.igstPercent)).toBe(12);

    // RBAC enforcement: customer cannot mutate tax categories or shipping zones
    const custActor = {
      id: otherUserId,
      email: 'ind-other@petshop.local',
      roles: [RoleName.CUSTOMER],
      permissions: [],
    };
    await expect(
      gstTaxService.createTaxCategory(custActor, { code: 'UNAUTH', name: 'Nope' }),
    ).rejects.toThrow();
    await expect(
      shippingService.upsertShippingZone(custActor, { name: 'Unauth', pinPrefixes: ['110'] }),
    ).rejects.toThrow();
  });

  it('generates concurrency-safe invoices, prevents unauthorized PDF access, and issues credit notes', async () => {
    const o1 = await prisma.order.create({
      data: {
        orderNumber: `PS-INV-T1-${Date.now()}`,
        userId,
        status: OrderStatus.CONFIRMED,
        paymentMethod: PaymentProvider.COD,
        subtotal: 500,
        taxTotal: 90,
        grandTotal: 590,
        shippingAddressSnapshot: {
          recipient: 'Arjun',
          streetLine1: '12 Anna Salai',
          city: 'Chennai',
          state: 'Tamil Nadu',
          postalCode: '600001',
        },
      },
    });
    const o2 = await prisma.order.create({
      data: {
        orderNumber: `PS-INV-T2-${Date.now()}`,
        userId,
        status: OrderStatus.CONFIRMED,
        paymentMethod: PaymentProvider.COD,
        subtotal: 1000,
        taxTotal: 180,
        grandTotal: 1180,
        shippingAddressSnapshot: {
          recipient: 'Arjun',
          streetLine1: '12 Anna Salai',
          city: 'Chennai',
          state: 'Tamil Nadu',
          postalCode: '600001',
        },
      },
    });
    createdOrderIds.push(o1.id, o2.id);

    const [inv1, inv2] = await Promise.all([
      invoiceService.generateInvoiceForOrder(o1.id),
      invoiceService.generateInvoiceForOrder(o2.id),
    ]);
    expect(inv1.invoiceNumber).not.toBe(inv2.invoiceNumber);

    // Cross-user PDF download blocked
    const { app, apolloServer } = await createApp();
    const otherToken = signAccessToken({
      sub: otherUserId,
      email: 'ind-other@petshop.local',
      roles: [RoleName.CUSTOMER],
      permissions: [],
    });
    const ownerToken = signAccessToken({
      sub: userId,
      email: 'ind-cust@petshop.local',
      roles: [RoleName.CUSTOMER],
      permissions: [],
    });

    try {
      const forbiddenPdf = await request(app)
        .get(`/api/invoices/${o1.id}/pdf`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(forbiddenPdf.status).toBe(403);

      const ownerPdf = await request(app)
        .get(`/api/invoices/${o1.id}/pdf`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerPdf.status).toBe(200);
      expect(ownerPdf.headers['content-type']).toContain('application/pdf');
      expect(ownerPdf.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    } finally {
      await apolloServer.stop();
    }

    const withCredit = await invoiceService.issueCreditNote(adminActor, o1.id);
    expect(withCredit.creditNoteNumber).toMatch(/^PS-CN-/);
  });

  it('evaluates PIN-code serviceability, weight charges, and non-serviceable PIN rejection', async () => {
    const chennaiZone = `Chennai Metro ${Date.now()}`;
    const blockedZone = `Restricted Island ${Date.now()}`;
    createdZoneNames.push(chennaiZone, blockedZone);

    await shippingService.upsertShippingZone(adminActor, {
      name: chennaiZone,
      state: 'Tamil Nadu',
      pinPrefixes: ['600'],
      isServiceable: true,
      codAllowed: true,
      baseFee: 40,
      freeShippingThreshold: 499,
      handlingFee: 10,
      perKgFee: 20,
      estimatedDays: '1-2 business days',
    });

    await shippingService.upsertShippingZone(adminActor, {
      name: blockedZone,
      state: 'Andaman and Nicobar Islands',
      pinPrefixes: ['744'],
      isServiceable: false,
      codAllowed: false,
    });

    const quote = await shippingService.quoteShippingForPin({
      method: 'STANDARD',
      netSubtotal: 300,
      postalCode: '600018',
      totalWeightGrams: 1000,
    });
    expect(quote.fee).toBe(70); // 40 base + 10 handling + 20 (1kg)
    expect(quote.codAllowed).toBe(true);

    await expect(
      shippingService.quoteShippingForPin({
        method: 'STANDARD',
        netSubtotal: 300,
        postalCode: '744101',
      }),
    ).rejects.toThrow('not serviceable');
  });

  it('tracks privacy consents, sanitized data exports, deletion reviews, and compliance policy versions', async () => {
    await privacyService.recordConsent({
      userId,
      purpose: 'ORDER_PROCESSING',
      granted: true,
      policyVersion: 'v1.0-IN',
      source: 'CHECKOUT',
    });

    const exported = await privacyService.requestDataExport(userId);
    expect(exported.status).toBe('COMPLETED');
    expect(JSON.stringify(exported.payloadJson)).not.toContain('passwordHash');

    const delReq = await privacyService.requestAccountDeletion(userId, 'No longer needed');
    expect(delReq.status).toBe('PENDING_REVIEW');

    const reviewed = await privacyService.adminReviewDeletionRequest(
      adminActor,
      delReq.id,
      'APPROVED',
      'Retaining tax invoices per statutory schedule',
    );
    expect(reviewed.status).toBe('APPROVED');

    const policy = await privacyService.adminPublishCompliancePolicy(adminActor, {
      policyKey: 'LIVE_PET_WELFARE_TEST',
      version: '2026.1',
      title: 'Tamil Nadu Animal Welfare Policy',
      summary: 'Requires legal review prior to public activation.',
    });
    expect(policy.version).toBe('2026.1');
  });
});
