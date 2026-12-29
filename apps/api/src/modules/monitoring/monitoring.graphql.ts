import { PermissionKey } from '@petshop/shared';
import { prisma } from '../../database/prisma';
import { env } from '../../config/env';
import { requirePermission } from '../../common/rbac';
import { metricsService } from './metrics.service';
import { alertingService } from './alerting.service';
import { runEmailRecoverySweep } from '../notifications/email-recovery.worker';
import type { GraphQLContext } from '../../app';

export const monitoringTypeDefs = /* GraphQL */ `
  type SlowGraphqlOpDTO {
    operation: String!
    durationMs: Float!
    timestamp: String!
  }

  type OperationalAlertDTO {
    id: ID!
    dedupeKey: String!
    category: String!
    severity: String!
    title: String!
    message: String!
    status: String!
    occurrences: Int!
    cooldownUntil: String!
    acknowledgedAt: String
    resolvedAt: String
    createdAt: String!
  }

  type OperationalAlertListDTO {
    items: [OperationalAlertDTO!]!
    total: Int!
    page: Int!
    totalPages: Int!
  }

  type OperationsOverviewDTO {
    apiStatus: String!
    databaseStatus: String!
    environment: String!
    version: String!
    checkedAt: String!
    totalRequests: Int!
    errorRequests: Int!
    errorRatePercent: Float!
    p50LatencyMs: Float!
    p95LatencyMs: Float!
    p99LatencyMs: Float!
    dbP95LatencyMs: Float!
    slowGraphqlOps: [SlowGraphqlOpDTO!]!
    pendingPayments: Int!
    paymentFailures: Int!
    webhookFailures: Int!
    queuedEmails: Int!
    failedEmails: Int!
    deadLetteredEmails: Int!
    bouncedEmails: Int!
    complainedEmails: Int!
    storageFailures: Int!
    authAnomalies: Int!
    rateLimitHits: Int!
    openAlertsCount: Int!
  }

  extend type Query {
    adminOperationsOverview: OperationsOverviewDTO!
    adminOperationalAlerts(status: String, page: Int = 1, pageSize: Int = 20): OperationalAlertListDTO!
  }

  extend type Mutation {
    acknowledgeOperationalAlert(alertId: ID!): OperationalAlertDTO!
    resolveOperationalAlert(alertId: ID!): OperationalAlertDTO!
    triggerEmailRecoverySweep: String!
  }
`;

export const monitoringResolvers = {
  Query: {
    adminOperationsOverview: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requirePermission(ctx.user, PermissionKey.AUDIT_LOG_READ);
      let databaseStatus = 'connected';
      const dbStart = performance.now();
      try {
        await prisma.$queryRaw`SELECT 1`;
        metricsService.recordDbLatency(performance.now() - dbStart);
      } catch {
        databaseStatus = 'disconnected';
      }

      const [
        pendingPayments,
        queuedEmails,
        failedEmails,
        deadLetteredEmails,
        bouncedEmails,
        complainedEmails,
        openAlertsCount,
      ] = await Promise.all([
        prisma.payment.count({ where: { status: { in: ['PENDING', 'PROCESSING', 'AUTHORIZED'] } } }),
        prisma.notificationDelivery.count({ where: { channel: 'EMAIL', status: 'QUEUED' } }),
        prisma.notificationDelivery.count({ where: { channel: 'EMAIL', status: 'FAILED' } }),
        prisma.notificationDelivery.count({ where: { channel: 'EMAIL', status: 'DEAD_LETTERED' } }),
        prisma.notificationDelivery.count({ where: { channel: 'EMAIL', status: 'BOUNCED' } }),
        prisma.notificationDelivery.count({ where: { channel: 'EMAIL', status: 'COMPLAINED' } }),
        prisma.operationalAlert.count({ where: { status: 'OPEN' } }),
      ]);

      const snap = metricsService.getSnapshot();
      return {
        apiStatus: 'ok',
        databaseStatus,
        environment: env.NODE_ENV,
        version: env.APP_VERSION,
        checkedAt: new Date().toISOString(),
        ...snap,
        pendingPayments,
        queuedEmails,
        failedEmails,
        deadLetteredEmails,
        bouncedEmails,
        complainedEmails,
        openAlertsCount,
      };
    },

    adminOperationalAlerts: async (
      _p: unknown,
      args: { status?: string; page?: number; pageSize?: number },
      ctx: GraphQLContext,
    ) => {
      const actor = requirePermission(ctx.user, PermissionKey.AUDIT_LOG_READ);
      return alertingService.listAlerts(actor, args);
    },
  },

  Mutation: {
    acknowledgeOperationalAlert: async (_p: unknown, args: { alertId: string }, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.AUDIT_LOG_READ);
      const a = await alertingService.acknowledgeAlert(actor, args.alertId);
      return {
        ...a,
        cooldownUntil: a.cooldownUntil.toISOString(),
        acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
        resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
      };
    },

    resolveOperationalAlert: async (_p: unknown, args: { alertId: string }, ctx: GraphQLContext) => {
      const actor = requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const a = await alertingService.resolveAlert(actor, args.alertId);
      return {
        ...a,
        cooldownUntil: a.cooldownUntil.toISOString(),
        acknowledgedAt: a.acknowledgedAt ? a.acknowledgedAt.toISOString() : null,
        resolvedAt: a.resolvedAt ? a.resolvedAt.toISOString() : null,
        createdAt: a.createdAt.toISOString(),
      };
    },

    triggerEmailRecoverySweep: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requirePermission(ctx.user, PermissionKey.ROLE_MANAGE);
      const res = await runEmailRecoverySweep();
      return `Claimed ${res.claimed}, recovered ${res.recovered}, dead-lettered ${res.deadLettered}`;
    },
  },
};
