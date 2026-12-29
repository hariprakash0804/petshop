import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';

const GET_OPERATIONS_OVERVIEW = /* GraphQL */ `
  query GetOperationsOverview {
    adminOperationsOverview {
      apiStatus
      databaseStatus
      environment
      version
      checkedAt
      totalRequests
      errorRequests
      errorRatePercent
      p50LatencyMs
      p95LatencyMs
      p99LatencyMs
      dbP95LatencyMs
      slowGraphqlOps {
        operation
        durationMs
        timestamp
      }
      pendingPayments
      paymentFailures
      webhookFailures
      queuedEmails
      failedEmails
      deadLetteredEmails
      bouncedEmails
      complainedEmails
      storageFailures
      authAnomalies
      rateLimitHits
      openAlertsCount
    }
  }
`;

const GET_OPERATIONAL_ALERTS = /* GraphQL */ `
  query GetOperationalAlerts($status: String, $page: Int = 1) {
    adminOperationalAlerts(status: $status, page: $page, pageSize: 10) {
      items {
        id
        category
        severity
        title
        message
        status
        occurrences
        createdAt
      }
      total
      page
      totalPages
    }
  }
`;

const ACK_ALERT = /* GraphQL */ `
  mutation AckAlert($alertId: ID!) {
    acknowledgeOperationalAlert(alertId: $alertId) {
      id
      status
    }
  }
`;

const RESOLVE_ALERT = /* GraphQL */ `
  mutation ResolveAlert($alertId: ID!) {
    resolveOperationalAlert(alertId: $alertId) {
      id
      status
    }
  }
`;

const TRIGGER_SWEEP = /* GraphQL */ `
  mutation TriggerSweep {
    triggerEmailRecoverySweep
  }
`;

interface OverviewDTO {
  apiStatus: string;
  databaseStatus: string;
  environment: string;
  version: string;
  checkedAt: string;
  totalRequests: number;
  errorRequests: number;
  errorRatePercent: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  dbP95LatencyMs: number;
  slowGraphqlOps: Array<{ operation: string; durationMs: number; timestamp: string }>;
  pendingPayments: number;
  paymentFailures: number;
  webhookFailures: number;
  queuedEmails: number;
  failedEmails: number;
  deadLetteredEmails: number;
  bouncedEmails: number;
  complainedEmails: number;
  storageFailures: number;
  authAnomalies: number;
  rateLimitHits: number;
  openAlertsCount: number;
}

interface AlertListDTO {
  items: Array<{
    id: string;
    category: string;
    severity: string;
    title: string;
    message: string;
    status: string;
    occurrences: number;
    createdAt: string;
  }>;
  total: number;
  page: number;
  totalPages: number;
}

export function AdminOperationsMonitorPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['admin-ops-overview'],
    queryFn: () => graphqlRequest<{ adminOperationsOverview: OverviewDTO }>(GET_OPERATIONS_OVERVIEW),
  });

  const alertsQuery = useQuery({
    queryKey: ['admin-ops-alerts', statusFilter, page],
    queryFn: () =>
      graphqlRequest<{ adminOperationalAlerts: AlertListDTO }>(GET_OPERATIONAL_ALERTS, {
        status: statusFilter || null,
        page,
      }),
  });

  const ackMutation = useMutation({
    mutationFn: (alertId: string) => graphqlRequest(ACK_ALERT, { alertId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-ops-alerts'] }),
  });

  const resolveMutation = useMutation({
    mutationFn: (alertId: string) => graphqlRequest(RESOLVE_ALERT, { alertId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-ops-alerts'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-ops-overview'] });
    },
  });

  const sweepMutation = useMutation({
    mutationFn: () => graphqlRequest<{ triggerEmailRecoverySweep: string }>(TRIGGER_SWEEP),
    onSuccess: (res) => {
      setFeedback(res.triggerEmailRecoverySweep);
      void queryClient.invalidateQueries({ queryKey: ['admin-ops-overview'] });
    },
  });

  const o = overviewQuery.data?.adminOperationsOverview;
  const alerts = alertsQuery.data?.adminOperationalAlerts;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-primary">
            <Activity className="h-6 w-6" />
            Operations, Health &amp; Alerting
          </h1>
          <p className="text-sm text-charcoal/70">
            Real-time API health, latency percentiles, payment/email/storage metrics, and operational alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => sweepMutation.mutate()}
          disabled={sweepMutation.isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          <RefreshCw className="h-4 w-4" />
          Run Email Recovery Sweep
        </button>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl bg-secondary px-4 py-3 text-sm text-primary">
          <CheckCircle2 className="h-4 w-4" />
          {feedback}
        </div>
      )}

      {overviewQuery.isLoading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-secondary" />
      ) : overviewQuery.error ? (
        <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
          Failed to load operations overview: {(overviewQuery.error as Error).message}
        </div>
      ) : o ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-secondary-dark bg-white p-4">
              <div className="text-xs text-charcoal/60">Application &amp; Database</div>
              <div className="mt-1 text-lg font-bold text-primary">
                API: {o.apiStatus.toUpperCase()} • DB: {o.databaseStatus.toUpperCase()}
              </div>
              <div className="mt-1 text-xs text-charcoal/60">
                Env: {o.environment} • v{o.version}
              </div>
            </div>
            <div className="rounded-2xl border border-secondary-dark bg-white p-4">
              <div className="text-xs text-charcoal/60">HTTP Performance</div>
              <div className="mt-1 text-lg font-bold text-primary">
                p50 {o.p50LatencyMs}ms • p95 {o.p95LatencyMs}ms • p99 {o.p99LatencyMs}ms
              </div>
              <div className="mt-1 text-xs text-charcoal/60">
                {o.totalRequests} req • Error Rate {o.errorRatePercent}%
              </div>
            </div>
            <div className="rounded-2xl border border-secondary-dark bg-white p-4">
              <div className="text-xs text-charcoal/60">Payments &amp; Webhooks</div>
              <div className="mt-1 text-lg font-bold text-primary">
                Pending: {o.pendingPayments} • Failures: {o.paymentFailures}
              </div>
              <div className="mt-1 text-xs text-charcoal/60">
                Webhook Errors: {o.webhookFailures}
              </div>
            </div>
            <div className="rounded-2xl border border-secondary-dark bg-white p-4">
              <div className="text-xs text-charcoal/60">Email &amp; Storage</div>
              <div className="mt-1 text-lg font-bold text-primary">
                Failed: {o.failedEmails} • Dead-Letter: {o.deadLetteredEmails}
              </div>
              <div className="mt-1 text-xs text-charcoal/60">
                Bounced: {o.bouncedEmails} • Storage Errs: {o.storageFailures}
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-secondary-dark bg-white p-4 text-sm">
              <strong>Security Counters:</strong> Auth Anomalies ({o.authAnomalies}) • Rate-Limit
              Hits ({o.rateLimitHits})
            </div>
            <div className="rounded-2xl border border-secondary-dark bg-white p-4 text-sm">
              <strong>DB p95 Latency:</strong> {o.dbP95LatencyMs} ms
            </div>
            <div className="rounded-2xl border border-secondary-dark bg-white p-4 text-sm">
              <strong>Open Operational Alerts:</strong> {o.openAlertsCount}
            </div>
          </div>
        </>
      ) : null}

      {/* Alerts List */}
      <div className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-bold text-primary">
            <ShieldAlert className="h-5 w-5" />
            Operational Alerts
          </h2>
          <select
            aria-label="Filter operational alerts"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-1.5 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>

        {alertsQuery.isLoading ? (
          <div className="h-24 animate-pulse rounded-xl bg-secondary" />
        ) : (alerts?.items.length ?? 0) === 0 ? (
          <div className="py-6 text-center text-sm text-charcoal/70">
            No operational alerts recorded.
          </div>
        ) : (
          <div className="space-y-3">
            {alerts?.items.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-secondary-dark p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <span className="font-bold text-primary">{a.title}</span>
                    <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold">
                      {a.severity}
                    </span>
                    <span className="rounded-md bg-surface px-2 py-0.5 text-xs">
                      {a.status} (x{a.occurrences})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-charcoal/70">{a.message}</p>
                </div>
                <div className="flex gap-2">
                  {a.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => ackMutation.mutate(a.id)}
                      className="rounded-xl border border-secondary-dark px-3 py-1 text-xs font-semibold"
                    >
                      Acknowledge
                    </button>
                  )}
                  {a.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      onClick={() => resolveMutation.mutate(a.id)}
                      className="rounded-xl bg-primary px-3 py-1 text-xs font-semibold text-white"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
