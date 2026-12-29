import { RoleName } from '@petshop/shared';
import { requireAuth, requirePermission } from '../../common/rbac';
import { PermissionKey } from '@petshop/shared';
import { assertCsrfOrigin } from '../../middleware/auth.middleware';
import { env } from '../../config/env';
import { authService } from './auth.service';
import { roleService } from './role.service';
import type { GraphQLContext } from '../../app';

const REFRESH_COOKIE_NAME = 'petshop_refresh_token';

function setRefreshCookie(ctx: GraphQLContext, token: string): void {
  ctx.res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.EFFECTIVE_SAME_SITE,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    path: '/',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(ctx: GraphQLContext): void {
  ctx.res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.EFFECTIVE_SAME_SITE,
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
    path: '/',
  });
}

export const authTypeDefs = /* GraphQL */ `
  enum RoleName {
    CUSTOMER
    ADMIN
    SUPER_ADMIN
  }

  type AuthUser {
    id: ID!
    email: String!
    firstName: String!
    lastName: String!
    isActive: Boolean!
    emailVerified: Boolean!
    roles: [RoleName!]!
    permissions: [String!]!
    createdAt: String!
  }

  type AuthPayload {
    accessToken: String!
    user: AuthUser!
  }

  type UserSession {
    id: ID!
    familyId: String!
    userAgent: String
    ipAddress: String
    createdAt: String!
    expiresAt: String!
  }

  input RegisterInput {
    firstName: String!
    lastName: String!
    email: String!
    password: String!
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input ResetPasswordInput {
    token: String!
    newPassword: String!
  }

  input ChangePasswordInput {
    currentPassword: String!
    newPassword: String!
  }

  extend type Query {
    me: AuthUser!
    mySessions: [UserSession!]!
    verifyEmail(token: String!): Boolean!
    adminAuditCheck: Boolean!
  }

  extend type Mutation {
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    refreshToken: AuthPayload!
    logout: Boolean!
    requestPasswordReset(email: String!): String!
    resetPassword(input: ResetPasswordInput!): Boolean!
    changePassword(input: ChangePasswordInput!): Boolean!
    verifyEmail(token: String!): Boolean!
    assignRole(userId: ID!, role: RoleName!): Boolean!
  }
`;

export const authResolvers = {
  Query: {
    me: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      const profile = await authService.getMe(user.id);
      return { ...profile, createdAt: profile.createdAt.toISOString() };
    },

    mySessions: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      const sessions = await authService.getMySessions(user.id);
      return sessions.map((s) => ({
        ...s,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
      }));
    },

    verifyEmail: async (_parent: unknown, args: { token: string }, ctx: GraphQLContext) => {
      return authService.verifyEmail(args.token, ctx.requestMeta);
    },

    adminAuditCheck: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      requirePermission(ctx.user, PermissionKey.ANALYTICS_READ);
      return true;
    },
  },

  Mutation: {
    register: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const result = await authService.register(args.input, ctx.requestMeta);
      setRefreshCookie(ctx, result.refreshToken);
      return {
        accessToken: result.accessToken,
        user: { ...result.user, createdAt: result.user.createdAt.toISOString() },
      };
    },

    login: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const result = await authService.login(args.input, ctx.requestMeta);
      setRefreshCookie(ctx, result.refreshToken);
      return {
        accessToken: result.accessToken,
        user: { ...result.user, createdAt: result.user.createdAt.toISOString() },
      };
    },

    refreshToken: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      assertCsrfOrigin(ctx.req as unknown as import('express').Request);
      const rawToken = (ctx.req.cookies as Record<string, string | undefined>)?.[
        REFRESH_COOKIE_NAME
      ];
      try {
        const result = await authService.refreshToken(rawToken, ctx.requestMeta);
        setRefreshCookie(ctx, result.refreshToken);
        return {
          accessToken: result.accessToken,
          user: { ...result.user, createdAt: result.user.createdAt.toISOString() },
        };
      } catch (err) {
        clearRefreshCookie(ctx);
        throw err;
      }
    },

    logout: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      assertCsrfOrigin(ctx.req as unknown as import('express').Request);
      const rawToken = (ctx.req.cookies as Record<string, string | undefined>)?.[
        REFRESH_COOKIE_NAME
      ];
      await authService.logout(rawToken, ctx.requestMeta);
      clearRefreshCookie(ctx);
      return true;
    },

    requestPasswordReset: async (
      _parent: unknown,
      args: { email: string },
      ctx: GraphQLContext,
    ) => {
      return authService.requestPasswordReset({ email: args.email }, ctx.requestMeta);
    },

    resetPassword: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      return authService.resetPassword(args.input, ctx.requestMeta);
    },

    changePassword: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return authService.changePassword(user.id, args.input, ctx.requestMeta);
    },

    verifyEmail: async (_parent: unknown, args: { token: string }, ctx: GraphQLContext) => {
      return authService.verifyEmail(args.token, ctx.requestMeta);
    },

    assignRole: async (
      _parent: unknown,
      args: { userId: string; role: RoleName },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return roleService.assignRole(actor, args.userId, args.role);
    },
  },
};
