import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

const rawEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    TRUST_PROXY: z.coerce.number().int().min(0).default(1),
    CLIENT_URL: z.string().url().default('http://localhost:5173'),
    CORS_ORIGINS: z.string().optional(),
    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://postgres:postgres@localhost:5432/petshop_dev?schema=public'),
    DIRECT_URL: z.string().optional(),
    JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production'),
    JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
    COOKIE_SECURE: z
      .string()
      .transform((val) => val === 'true')
      .default('false'),
    COOKIE_DOMAIN: z.string().optional(),
    COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).optional(),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(300),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    APP_VERSION: z.string().default('2.0.0'),
    SENTRY_DSN: z.string().optional(),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.1),
    EMAIL_RECOVERY_INTERVAL_MS: z.coerce.number().int().min(5000).default(60000),
    STORAGE_PROVIDER: z.enum(['local', 'r2']).default('local'),
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_PUBLIC_BUCKET: z.string().optional(),
    R2_PRIVATE_BUCKET: z.string().optional(),
    R2_PUBLIC_BASE_URL: z.string().optional(),
    PAYMENT_PROVIDER: z.enum(['cod', 'razorpay', 'mock']).default('cod'),
    RAZORPAY_ENVIRONMENT: z.enum(['sandbox', 'live']).default('sandbox'),
    RAZORPAY_KEY_ID: z.string().optional(),
    RAZORPAY_KEY_SECRET: z.string().optional(),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
    EMAIL_PROVIDER: z.enum(['devlog', 'resend']).default('devlog'),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM_ADDRESS: z.string().email().default('noreply@petshop.in'),
    EMAIL_FROM_NAME: z.string().min(1).default('PetShop 2.0'),
    RESEND_WEBHOOK_SECRET: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.EMAIL_PROVIDER === 'resend') {
      for (const field of ['RESEND_API_KEY', 'RESEND_WEBHOOK_SECRET'] as const) {
        if (!data[field] || data[field]!.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when EMAIL_PROVIDER is resend.`,
          });
        }
      }
    }
    if (data.PAYMENT_PROVIDER === 'razorpay') {
      for (const field of [
        'RAZORPAY_KEY_ID',
        'RAZORPAY_KEY_SECRET',
        'RAZORPAY_WEBHOOK_SECRET',
      ] as const) {
        if (!data[field] || data[field]!.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when PAYMENT_PROVIDER is razorpay.`,
          });
        }
      }
      if (
        data.RAZORPAY_ENVIRONMENT === 'live' &&
        data.RAZORPAY_KEY_ID?.startsWith('rzp_test_')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RAZORPAY_KEY_ID'],
          message: 'Sandbox key cannot be used when RAZORPAY_ENVIRONMENT is live.',
        });
      }
      if (
        data.RAZORPAY_ENVIRONMENT === 'sandbox' &&
        data.RAZORPAY_KEY_ID?.startsWith('rzp_live_')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RAZORPAY_KEY_ID'],
          message: 'Live key cannot be used when RAZORPAY_ENVIRONMENT is sandbox.',
        });
      }
    }
    if (data.STORAGE_PROVIDER === 'r2') {
      for (const field of [
        'R2_ACCOUNT_ID',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'R2_PUBLIC_BUCKET',
        'R2_PRIVATE_BUCKET',
        'R2_PUBLIC_BASE_URL',
      ] as const) {
        if (!data[field] || data[field]!.trim().length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required when STORAGE_PROVIDER is r2.`,
          });
        }
      }
      if (data.R2_PUBLIC_BASE_URL && !data.R2_PUBLIC_BASE_URL.startsWith('https://')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['R2_PUBLIC_BASE_URL'],
          message: 'R2_PUBLIC_BASE_URL must use https://.',
        });
      }
    }
    const isDeployed = data.NODE_ENV === 'staging' || data.NODE_ENV === 'production';

    if (data.COOKIE_SAME_SITE === 'none' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.',
      });
    }

    if (!isDeployed) {
      return;
    }

    if (
      data.JWT_ACCESS_SECRET.length < 32 ||
      data.JWT_ACCESS_SECRET.includes('dev-access-secret') ||
      data.JWT_ACCESS_SECRET.includes('replace-with')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET must be a strong secret (>=32 chars) in staging/production.',
      });
    }

    if (
      data.JWT_REFRESH_SECRET.length < 32 ||
      data.JWT_REFRESH_SECRET.includes('dev-refresh-secret') ||
      data.JWT_REFRESH_SECRET.includes('replace-with')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must be a strong secret (>=32 chars) in staging/production.',
      });
    }

    if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET.',
      });
    }

    if (!data.CLIENT_URL.startsWith('https://')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CLIENT_URL'],
        message: 'CLIENT_URL must use https:// in staging and production.',
      });
    }

    if (!data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in staging and production.',
      });
    }

    if (
      data.DATABASE_URL.includes('localhost') ||
      data.DATABASE_URL.includes('127.0.0.1') ||
      data.DATABASE_URL.includes('postgres:postgres@')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL cannot use localhost or default credentials in staging/production.',
      });
    }

    if (!data.DATABASE_URL.includes('sslmode=require') && !data.DATABASE_URL.includes('ssl=true')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL must enforce TLS (sslmode=require) in staging/production.',
      });
    }

    if (!data.DIRECT_URL || data.DIRECT_URL.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DIRECT_URL'],
        message: 'DIRECT_URL is required for Prisma migrations in staging/production.',
      });
    } else if (
      !data.DIRECT_URL.includes('sslmode=require') &&
      !data.DIRECT_URL.includes('ssl=true')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DIRECT_URL'],
        message: 'DIRECT_URL must enforce TLS (sslmode=require) in staging/production.',
      });
    }
  });

export function validateEnv(raw: NodeJS.ProcessEnv) {
  const parsed = rawEnvSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false as const, errors: parsed.error.flatten().fieldErrors };
  }

  const data = parsed.data;
  const extraOrigins = (data.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ALLOWED_ORIGINS = Array.from(new Set([data.CLIENT_URL, ...extraOrigins]));

  return {
    success: true as const,
    data: {
      ...data,
      ALLOWED_ORIGINS,
      EFFECTIVE_SAME_SITE:
        data.COOKIE_SAME_SITE ??
        (data.NODE_ENV === 'production' || data.NODE_ENV === 'staging' ? 'strict' : 'lax'),
    },
  };
}

const initial = validateEnv(process.env);
if (!initial.success) {
  console.error('Invalid environment configuration:', initial.errors);
  process.exit(1);
}

export const env = initial.data;
