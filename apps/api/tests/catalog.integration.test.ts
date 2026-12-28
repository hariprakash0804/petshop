import request from 'supertest';
import { Express } from 'express';
import { ApolloServer } from '@apollo/server';
import { PermissionKey, RoleName } from '@petshop/shared';
import { createApp, GraphQLContext } from '../src/app';
import { prisma } from '../src/database/prisma';
import { signAccessToken } from '../src/utils/crypto';

jest.setTimeout(30000);

describe('Catalog GraphQL & PostgreSQL Integration Tests', () => {
  let app: Express;
  let apolloServer: ApolloServer<GraphQLContext>;

  const createdIds = {
    productIds: [] as string[],
    categoryIds: [] as string[],
    brandIds: [] as string[],
  };

  const testAdminId = '11111111-1111-4111-8111-111111111111';

  const adminToken = signAccessToken({
    sub: testAdminId,
    email: 'admin-test@petshop.local',
    roles: [RoleName.ADMIN],
    permissions: [
      PermissionKey.PRODUCT_MANAGE,
      PermissionKey.CATEGORY_MANAGE,
      PermissionKey.BRAND_MANAGE,
    ],
  });

  const customerToken = signAccessToken({
    sub: '00000000-0000-0000-0000-000000000002',
    email: 'customer-test@petshop.local',
    roles: [RoleName.CUSTOMER],
    permissions: [],
  });

  beforeAll(async () => {
    await prisma.user.upsert({
      where: { id: testAdminId },
      update: {},
      create: {
        id: testAdminId,
        email: 'admin-test@petshop.local',
        passwordHash: 'test-hash-not-used-for-login',
        firstName: 'Test',
        lastName: 'Admin',
      },
    });
    const created = await createApp();
    app = created.app;
    apolloServer = created.apolloServer;
  });

  afterAll(async () => {
    if (createdIds.productIds.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: createdIds.productIds } } });
    }
    if (createdIds.categoryIds.length > 0) {
      await prisma.category.deleteMany({ where: { id: { in: createdIds.categoryIds } } });
    }
    if (createdIds.brandIds.length > 0) {
      await prisma.brand.deleteMany({ where: { id: { in: createdIds.brandIds } } });
    }
    await prisma.auditLog.deleteMany({ where: { actorId: testAdminId } });
    await prisma.user.deleteMany({ where: { id: testAdminId } });
    if (apolloServer) {
      await apolloServer.stop();
    }
    await prisma.$disconnect();
  });

  it('lists seeded categories, brands, and paginated products', async () => {
    const catRes = await request(app)
      .post('/graphql')
      .send({ query: '{ categories { id name slug productCount } }' });
    expect(catRes.body.errors).toBeUndefined();
    expect(catRes.body.data.categories.length).toBeGreaterThanOrEqual(10);

    const prodRes = await request(app)
      .post('/graphql')
      .send({
        query: `{
          products(page: 1, pageSize: 5, sort: PRICE_ASC) {
            total
            page
            totalPages
            items { id name basePrice category { slug } brand { slug } variants { id stock } }
          }
        }`,
      });
    expect(prodRes.body.errors).toBeUndefined();
    expect(prodRes.body.data.products.total).toBeGreaterThanOrEqual(20);
    expect(prodRes.body.data.products.items).toHaveLength(5);
  });

  it('searches and filters products accurately', async () => {
    const res = await request(app)
      .post('/graphql')
      .send({
        query: `{
          searchProducts(query: "Salmon", limit: 5) {
            products { id name slug }
          }
          products(filter: { categorySlug: "dog-food", onSaleOnly: true }) {
            items { id name discountPrice }
          }
        }`,
      });
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.searchProducts.products.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.products.items.length).toBeGreaterThanOrEqual(1);
  });

  it('blocks customers from catalog mutations and allows admin CRUD + safe archival', async () => {
    const unauthRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        query: `mutation { createBrand(input: { name: "Blocked Brand" }) { id } }`,
      });
    expect(unauthRes.body.errors[0].extensions.code).toBe('FORBIDDEN');

    const suffix = Date.now();
    const catRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { createCategory(input: { name: "Test Cat ${suffix}" }) { id slug } }`,
      });
    expect(catRes.body.errors).toBeUndefined();
    const categoryId = catRes.body.data.createCategory.id as string;
    createdIds.categoryIds.push(categoryId);

    const brandRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { createBrand(input: { name: "Test Brand ${suffix}" }) { id slug } }`,
      });
    expect(brandRes.body.errors).toBeUndefined();
    const brandId = brandRes.body.data.createBrand.id as string;
    createdIds.brandIds.push(brandId);

    const prodRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation {
          createProduct(input: {
            name: "Test Kibble ${suffix}"
            sku: "TST-${suffix}"
            description: "Nutritious test kibble for integration testing."
            categoryId: "${categoryId}"
            brandId: "${brandId}"
            basePrice: 29.99
            discountPrice: 24.99
          }) {
            id
            slug
            variants { id sku stock }
          }
        }`,
      });
    expect(prodRes.body.errors).toBeUndefined();
    const productId = prodRes.body.data.createProduct.id as string;
    createdIds.productIds.push(productId);

    // Variant creation
    const varRes = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation {
          createProductVariant(input: {
            productId: "${productId}"
            sku: "TST-${suffix}-5KG"
            name: "5kg Bag"
            price: 49.99
            stock: 15
          }) { id stock }
        }`,
      });
    expect(varRes.body.errors).toBeUndefined();
    expect(varRes.body.data.createProductVariant.stock).toBe(15);

    // Prevent archiving category while active product exists
    const blockedArchive = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { archiveCategory(id: "${categoryId}") { id } }`,
      });
    expect(blockedArchive.body.errors[0].extensions.code).toBe('CONFLICT');

    // Archive product then category succeeds
    const archProd = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { archiveProduct(id: "${productId}") { id isActive } }`,
      });
    expect(archProd.body.data.archiveProduct.isActive).toBe(false);

    const archCat = await request(app)
      .post('/graphql')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        query: `mutation { archiveCategory(id: "${categoryId}") { id isActive } }`,
      });
    expect(archCat.body.data.archiveCategory.isActive).toBe(false);
  });
});
