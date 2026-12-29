import { validateEnv } from '../src/config/env';

describe('Phase 9.2 Environment Validation (development, test, staging, production)', () => {
  const strongAccess = 'a'.repeat(48);
  const strongRefresh = 'b'.repeat(48);

  it('accepts valid staging configuration with Neon TLS, HTTPS origin, and .petshop.in cookie', () => {
    const res = validateEnv({
      NODE_ENV: 'staging',
      CLIENT_URL: 'https://staging.petshop.in',
      DATABASE_URL: 'postgresql://user:pass@ep-staging-pooler.neon.tech/petshop?sslmode=require&pgbouncer=true',
      DIRECT_URL: 'postgresql://user:pass@ep-staging.neon.tech/petshop?sslmode=require',
      JWT_ACCESS_SECRET: strongAccess,
      JWT_REFRESH_SECRET: strongRefresh,
      COOKIE_SECURE: 'true',
      COOKIE_DOMAIN: '.petshop.in',
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.EFFECTIVE_SAME_SITE).toBe('strict');
      expect(res.data.ALLOWED_ORIGINS).toEqual(['https://staging.petshop.in']);
    }
  });

  it('accepts valid production configuration with HTTPS origin and TLS database URLs', () => {
    const res = validateEnv({
      NODE_ENV: 'production',
      CLIENT_URL: 'https://petshop.in',
      DATABASE_URL: 'postgresql://user:pass@ep-prod-pooler.neon.tech/petshop?sslmode=require&pgbouncer=true',
      DIRECT_URL: 'postgresql://user:pass@ep-prod.neon.tech/petshop?sslmode=require',
      JWT_ACCESS_SECRET: strongAccess,
      JWT_REFRESH_SECRET: strongRefresh,
      COOKIE_SECURE: 'true',
      COOKIE_DOMAIN: '.petshop.in',
    });
    expect(res.success).toBe(true);
  });

  it('rejects insecure defaults, HTTP CLIENT_URL, COOKIE_SECURE=false, and localhost DB in production', () => {
    const res = validateEnv({
      NODE_ENV: 'production',
      CLIENT_URL: 'http://petshop.in',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/petshop_dev',
      JWT_ACCESS_SECRET: 'dev-access-secret-change-in-production',
      JWT_REFRESH_SECRET: 'dev-access-secret-change-in-production',
      COOKIE_SECURE: 'false',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors.CLIENT_URL).toBeDefined();
      expect(res.errors.DATABASE_URL).toBeDefined();
      expect(res.errors.DIRECT_URL).toBeDefined();
      expect(res.errors.JWT_ACCESS_SECRET).toBeDefined();
      expect(res.errors.COOKIE_SECURE).toBeDefined();
    }
  });

  it('rejects identical access and refresh secrets in staging', () => {
    const res = validateEnv({
      NODE_ENV: 'staging',
      CLIENT_URL: 'https://staging.petshop.in',
      DATABASE_URL: 'postgresql://user:pass@ep-staging-pooler.neon.tech/petshop?sslmode=require',
      DIRECT_URL: 'postgresql://user:pass@ep-staging.neon.tech/petshop?sslmode=require',
      JWT_ACCESS_SECRET: strongAccess,
      JWT_REFRESH_SECRET: strongAccess,
      COOKIE_SECURE: 'true',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.errors.JWT_REFRESH_SECRET).toBeDefined();
    }
  });
});
