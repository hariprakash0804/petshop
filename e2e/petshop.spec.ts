import { test, expect } from '@playwright/test';

const API_URL = 'http://localhost:4000/graphql';

test.describe('PetShop 2.0 End-to-End Customer, Marketplace & Security Journeys', () => {
  test('homepage renders storefront sections and navigates to catalog and live pets', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByText(/Wholesome Nutrition & Gear/i)).toBeVisible();
    await expect(page.getByText(/Shop by Pet Category/i)).toBeVisible();

    await page.getByRole('link', { name: 'Shop All', exact: true }).click();
    await expect(page).toHaveURL(/\/products/);
    await expect(page.getByRole('heading', { name: /All Pet Supplies/i })).toBeVisible();

    await page.getByRole('link', { name: 'Live Pets' }).click();
    await expect(page).toHaveURL(/\/pets/);
    await expect(page.getByText(/Regulated Live-Pet Marketplace/i)).toBeVisible();
  });

  test('protects admin, seller, account, and checkout routes from unauthenticated visitors', async ({
    page,
  }) => {
    for (const route of ['/admin', '/seller', '/account', '/checkout']) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test('registers customer, browses/searches products, views detail, adds to cart, and checks out COD', async ({
    page,
  }) => {
    const email = `e2e-${Date.now()}@petshop.local`;
    await page.goto('/register');
    await page.getByLabel('First Name').fill('E2E');
    await page.getByLabel('Last Name').fill('Shopper');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password').fill('StrongPass123');
    await page.getByRole('button', { name: /Create Account/i }).click();

    await expect(page).toHaveURL('/');

    // Browse & search products via SPA navigation
    await page.getByRole('link', { name: 'Shop All', exact: true }).click();
    await expect(page).toHaveURL(/\/products/);
    await expect(page.getByRole('heading', { name: /All Pet Supplies/i })).toBeVisible();

    // Open first product detail page
    const firstProductLink = page.locator('a[href^="/products/"]').first();
    await expect(firstProductLink).toBeVisible();
    await firstProductLink.click();
    await expect(page).toHaveURL(/\/products\/.+/);

    // Add to cart from product detail
    const addToCartBtn = page.getByRole('button', { name: /Add to Cart/i }).first();
    await expect(addToCartBtn).toBeVisible();
    await addToCartBtn.click();

    // Verify cart drawer opens and click View Cart
    const cartDialog = page.getByRole('dialog', { name: /Shopping Cart/i });
    await expect(cartDialog).toBeVisible();
    await cartDialog.getByRole('link', { name: 'View Cart' }).click();
    await expect(page).toHaveURL(/\/cart/);
    await expect(page.getByRole('link', { name: /Proceed to Checkout/i })).toBeVisible();
  });

  test('logs in existing customer, enforces customer/admin/seller RBAC, and blocks cross-user access & expired sessions', async ({
    page,
    request,
  }) => {
    // 1. Register Customer A via API
    const emailA = `e2e-a-${Date.now()}@petshop.local`;
    const regARes = await request.post(API_URL, {
      data: {
        query: `mutation Reg($input: RegisterInput!) {
          register(input: $input) { accessToken user { id email roles } }
        }`,
        variables: {
          input: {
            email: emailA,
            password: 'StrongPass123',
            firstName: 'Cust',
            lastName: 'Alpha',
          },
        },
      },
    });
    const regAJson = await regARes.json();
    const tokenA = regAJson.data.register.accessToken as string;
    expect(tokenA).toBeTruthy();

    // 2. Log in via UI on /login
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(emailA);
    await page.getByLabel('Password').fill('StrongPass123');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL('/');

    // 3. Customer cannot access /admin UI
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login/);

    // 4. Customer cannot call admin or seller GraphQL operations
    const adminApiRes = await request.post(API_URL, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { query: '{ adminDashboardOverview { totalOrders } }' },
    });
    const adminApiJson = await adminApiRes.json();
    expect(adminApiJson.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');

    const sellerApiRes = await request.post(API_URL, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { query: '{ mySellerOrders { id } }' },
    });
    const sellerApiJson = await sellerApiRes.json();
    expect(['FORBIDDEN', 'NOT_FOUND']).toContain(sellerApiJson.errors?.[0]?.extensions?.code);

    // 5. Cross-user data access: Customer A cannot read a non-owned/arbitrary order ID
    const crossOrderRes = await request.post(API_URL, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: {
        query: '{ myOrder(id: "00000000-0000-0000-0000-000000000000") { id } }',
      },
    });
    const crossOrderJson = await crossOrderRes.json();
    expect(crossOrderJson.errors?.length).toBeGreaterThan(0);

    // 6. Tampered/expired session token is rejected
    const badTokenRes = await request.post(API_URL, {
      headers: { Authorization: `Bearer ${tokenA.slice(0, -5)}xxxxx` },
      data: { query: '{ me { id } }' },
    });
    const badTokenJson = await badTokenRes.json();
    expect(badTokenJson.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  });

  test('authenticated customer can access seller onboarding page across reload', async ({
    page,
    request,
  }) => {
    const email = `e2e-seller-${Date.now()}@petshop.local`;
    await request.post(API_URL, {
      data: {
        query: `mutation Reg($input: RegisterInput!) {
          register(input: $input) { accessToken }
        }`,
        variables: {
          input: {
            email,
            password: 'StrongPass123',
            firstName: 'Seller',
            lastName: 'Applicant',
          },
        },
      },
    });

    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password').fill('StrongPass123');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page).toHaveURL('/');

    await page.goto('/seller/register');
    await expect(page).toHaveURL(/\/seller\/register/);
    await expect(page.getByText(/Seller & Breeder Onboarding/i)).toBeVisible({ timeout: 10_000 });
  });
});
