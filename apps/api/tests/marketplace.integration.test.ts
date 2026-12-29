import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';
import { commissionService } from '../src/modules/marketplace/commission.service';

jest.setTimeout(30000);

describe('Multi-Vendor Marketplace & Live Pet Compliance Integration Tests', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const sellerAUserId = '44444444-4444-4444-8444-444444444441';
  const sellerBUserId = '44444444-4444-4444-8444-444444444442';
  const buyerUserId = '44444444-4444-4444-8444-444444444443';
  const adminUserId = '44444444-4444-4444-8444-444444444444';

  const sellerAToken = signAccessToken({
    sub: sellerAUserId,
    email: 'seller-a@petshop.local',
    roles: [RoleName.CUSTOMER, RoleName.SELLER],
    permissions: [],
  });
  const sellerBToken = signAccessToken({
    sub: sellerBUserId,
    email: 'seller-b@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });
  const buyerToken = signAccessToken({
    sub: buyerUserId,
    email: 'buyer-pet@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });
  const adminToken = signAccessToken({
    sub: adminUserId,
    email: 'mkt-admin@petshop.local',
    roles: [RoleName.ADMIN],
    permissions: [
      PermissionKey.SELLER_MANAGE,
      PermissionKey.PET_LISTING_MODERATE,
      PermissionKey.WELFARE_REPORT_REVIEW,
      PermissionKey.PAYOUT_MANAGE,
    ],
  });

  beforeAll(async () => {
    for (const u of [
      { id: sellerAUserId, email: 'seller-a@petshop.local', firstName: 'Seller', lastName: 'A' },
      { id: sellerBUserId, email: 'seller-b@petshop.local', firstName: 'Seller', lastName: 'B' },
      { id: buyerUserId, email: 'buyer-pet@petshop.local', firstName: 'Pet', lastName: 'Buyer' },
      { id: adminUserId, email: 'mkt-admin@petshop.local', firstName: 'Mkt', lastName: 'Admin' },
    ]) {
      await prisma.user.upsert({
        where: { id: u.id },
        update: {},
        create: { ...u, passwordHash: 'test-hash' },
      });
    }

    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    await prisma.petOwnershipRecord.deleteMany({ where: { buyerId: buyerUserId } });
    await prisma.petPurchaseRequest.deleteMany({ where: { buyerId: buyerUserId } });
    await prisma.petEnquiry.deleteMany({ where: { userId: buyerUserId } });
    await prisma.livePetListing.deleteMany({
      where: { seller: { userId: { in: [sellerAUserId, sellerBUserId] } } },
    });
    await prisma.sellerCommission.deleteMany({
      where: { seller: { userId: { in: [sellerAUserId, sellerBUserId] } } },
    });
    await prisma.payout.deleteMany({
      where: { seller: { userId: { in: [sellerAUserId, sellerBUserId] } } },
    });
    await prisma.sellerOrder.deleteMany({
      where: { seller: { userId: { in: [sellerAUserId, sellerBUserId] } } },
    });
    await prisma.sellerProfile.deleteMany({
      where: { userId: { in: [sellerAUserId, sellerBUserId] } },
    });
    await prisma.notification.deleteMany({
      where: { userId: { in: [sellerAUserId, sellerBUserId, buyerUserId] } },
    });
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: [sellerAUserId, sellerBUserId, buyerUserId, adminUserId] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [sellerAUserId, sellerBUserId, buyerUserId, adminUserId] } },
    });
    if (apolloServer) {
      await apolloServer.stop();
    }
    await prisma.$disconnect();
  });

  it('enforces seller verification, welfare rules, moderation, purchase handover, and credential expiry', async () => {
    // 1. Expired certificate rejected at registration
    const expiredReg = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation {
          registerSeller(input: {
            sellerName: "Seller A"
            businessName: "Chennai Paws Kennel"
            sellerType: REGISTERED_BREEDER
            email: "seller-a@petshop.local"
            phone: "9876543210"
            businessAddress: "10 Anna Salai"
            city: "Chennai"
            state: "Tamil Nadu"
            postalCode: "600001"
            certificateNumber: "TNAWB-2026-001"
            certificateAuthority: "TNAWB"
            certificateIssueDate: "2024-01-01"
            certificateExpiryDate: "2025-01-01"
            welfareDeclarationAccepted: true
          }) { id }
        }`,
      });
    expect(expiredReg.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');

    // 2. Valid seller registration (future expiry)
    const futureExpiry = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);
    const validReg = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation {
          registerSeller(input: {
            sellerName: "Seller A"
            businessName: "Chennai Paws Kennel"
            sellerType: REGISTERED_BREEDER
            email: "seller-a@petshop.local"
            phone: "9876543210"
            businessAddress: "10 Anna Salai"
            city: "Chennai"
            state: "Tamil Nadu"
            postalCode: "600001"
            certificateNumber: "TNAWB-2026-001"
            certificateAuthority: "TNAWB"
            certificateIssueDate: "2025-01-01"
            certificateExpiryDate: "${futureExpiry}"
            welfareDeclarationAccepted: true
          }) { id status }
        }`,
      });
    expect(validReg.body.errors).toBeUndefined();
    const sellerAId = validReg.body.data.registerSeller.id as string;
    expect(validReg.body.data.registerSeller.status).toBe('PENDING');

    // 3. Unverified seller cannot create pet listing
    const unverifiedCreate = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation {
          createPetListing(input: {
            petName: "Bruno"
            species: "DOG"
            breed: "Golden Retriever"
            ageWeeks: 10
            description: "Healthy playful puppy raised in home environment."
            imageUrls: ["/images/pets/bruno.jpg"]
            healthStatus: "Vaccinated & Dewormed"
            veterinaryCertificateRef: "VET-TN-991"
            locationCity: "Chennai"
            locationState: "Tamil Nadu"
            askingPrice: 500
            welfareDeclarationAccepted: true
          }) { id }
        }`,
      });
    expect(unverifiedCreate.body.errors[0].extensions.code).toBe('FORBIDDEN');

    // 4. Admin verifies seller A
    const verifyRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { verifySeller(sellerId: "${sellerAId}", productsApproved: true, livePetsApproved: true) { status canSellLivePets } }`,
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.errors).toBeUndefined();
    expect(verifyRes.body.data.verifySeller.canSellLivePets).toBe(true);

    // 5. Illegal wildlife species rejected
    const wildlifeRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation {
          createPetListing(input: {
            petName: "Shell"
            species: "INDIAN_STAR_TORTOISE"
            breed: "Star Tortoise"
            ageWeeks: 20
            description: "Protected wildlife test case that must fail."
            imageUrls: ["/images/pets/t.jpg"]
            healthStatus: "Healthy"
            veterinaryCertificateRef: "VET-123"
            locationCity: "Chennai"
            locationState: "Tamil Nadu"
            askingPrice: 100
            welfareDeclarationAccepted: true
          }) { id }
        }`,
      });
    expect(wildlifeRes.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');

    // 6. Underage puppy (< 8 weeks) rejected
    const underageRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation {
          createPetListing(input: {
            petName: "Tiny"
            species: "DOG"
            breed: "Beagle"
            ageWeeks: 4
            description: "Underage puppy test case that must be blocked."
            imageUrls: ["/images/pets/b.jpg"]
            healthStatus: "Healthy"
            veterinaryCertificateRef: "VET-124"
            locationCity: "Chennai"
            locationState: "Tamil Nadu"
            askingPrice: 300
            welfareDeclarationAccepted: true
          }) { id }
        }`,
      });
    expect(underageRes.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');

    // 7. Create compliant listing (DRAFT) -> submit (PENDING_REVIEW) -> Admin approves (AVAILABLE)
    const createPet = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation {
          createPetListing(input: {
            petName: "Bruno"
            species: "DOG"
            breed: "Golden Retriever"
            ageWeeks: 10
            description: "Healthy playful puppy raised in a loving home."
            imageUrls: ["/images/pets/bruno.jpg"]
            healthStatus: "Vaccinated & Dewormed"
            veterinaryCertificateRef: "VET-TN-991"
            microchipId: "MC-990011"
            locationCity: "Chennai"
            locationState: "Tamil Nadu"
            askingPrice: 500
            welfareDeclarationAccepted: true
          }) { id slug status }
        }`,
      });
    expect(createPet.body.errors).toBeUndefined();
    const listingId = createPet.body.data.createPetListing.id as string;
    const slug = createPet.body.data.createPetListing.slug as string;
    expect(createPet.body.data.createPetListing.status).toBe('DRAFT');

    // Seller B cannot submit Seller A's listing
    const idorSubmit = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ query: `mutation { submitPetListing(id: "${listingId}") { id } }` });
    expect(idorSubmit.body.errors).toBeDefined();

    // Seller A submits -> Admin approves
    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ query: `mutation { submitPetListing(id: "${listingId}") { status } }` });

    const approveRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ query: `mutation { approvePetListing(id: "${listingId}") { status } }` });
    expect(approveRes.body.data.approvePetListing.status).toBe('AVAILABLE');

    // Public listing now visible
    const pubRes = await request(app)
      .post('/graphql')
      .send({ query: `{ petListing(slug: "${slug}") { id petName status } }` });
    expect(pubRes.body.data.petListing.status).toBe('AVAILABLE');

    // 8. Buyer submits enquiry & purchase request -> Seller confirms & completes handover
    const enqRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        query: `mutation { submitPetEnquiry(input: { listingId: "${listingId}", message: "Is Bruno friendly with kids?" }) { id } }`,
      });
    expect(enqRes.body.errors).toBeUndefined();

    const reqRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        query: `mutation { createPetPurchaseRequest(input: { listingId: "${listingId}", suitabilityNotes: "Fenced garden and experienced dog owner.", proposedHandoverCity: "Chennai" }) { id status } }`,
      });
    const reqId = reqRes.body.data.createPetPurchaseRequest.id as string;

    await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation { updatePetPurchaseRequest(id: "${reqId}", input: { status: CONFIRMED }) { status } }`,
      });

    const handoverRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({
        query: `mutation { confirmPetHandover(purchaseRequestId: "${reqId}") { status listing { status } } }`,
      });
    expect(handoverRes.body.data.confirmPetHandover.status).toBe('COMPLETED');
    expect(handoverRes.body.data.confirmPetHandover.listing.status).toBe('SOLD');

    const ownership = await prisma.petOwnershipRecord.findUnique({ where: { listingId } });
    expect(ownership?.buyerId).toBe(buyerUserId);

    // 9. Payout restriction test: cannot release payout when no eligible commissions exist
    await expect(
      commissionService.releaseSellerPayout(
        { id: adminUserId, email: 'mkt-admin@petshop.local', roles: [RoleName.ADMIN], permissions: [PermissionKey.PAYOUT_MANAGE] },
        sellerAId,
      ),
    ).rejects.toThrow('No eligible fulfilled commissions available');

    // 10. Expired credential auto-suspension
    await prisma.sellerProfile.update({
      where: { id: sellerAId },
      data: { certificateExpiryDate: new Date(Date.now() - 1000) },
    });
    const expCheck = await request(app)
      .post('/graphql')
      .send({ query: `mutation { enforceExpiredSellerCredentials }` });
    expect(expCheck.body.data.enforceExpiredSellerCredentials).toBeGreaterThanOrEqual(1);
  });
});
