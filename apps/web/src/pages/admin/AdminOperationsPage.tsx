import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  EXPORT_CSV,
  GET_ADMIN_REVIEWS,
  GET_AUDIT_LOGS,
  GET_PLATFORM_SETTINGS,
  MODERATE_REVIEW,
  UPDATE_PLATFORM_SETTINGS,
} from '../../graphql/admin';

const REPORT_TYPES = [
  'CUSTOMERS',
  'SELLERS',
  'PRODUCTS',
  'ORDERS',
  'PAYMENTS',
  'INVENTORY',
  'COMMISSIONS',
  'PAYOUTS',
  'PET_LISTINGS',
  'WELFARE_REPORTS',
] as const;

export function AdminReportsPage() {
  const [status, setStatus] = useState<string | null>(null);

  const handleDownload = async (reportType: string) => {
    setStatus(null);
    try {
      const res = await graphqlRequest<{ adminExportCsv: string }>(EXPORT_CSV, { reportType });
      const blob = new Blob([res.adminExportCsv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `petshop-${reportType.toLowerCase()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(`Exported ${reportType} CSV.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Export failed');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-primary">Reports &amp; CSV Export</h1>
      {status && <div className="rounded-xl bg-secondary px-4 py-2 text-sm text-primary">{status}</div>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {REPORT_TYPES.map((type) => (
          <div key={type} className="flex items-center justify-between rounded-2xl border bg-white p-4">
            <span className="text-sm font-semibold text-charcoal">{type.replace(/_/g, ' ')}</span>
            <button
              type="button"
              onClick={() => void handleDownload(type)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { data } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () =>
      graphqlRequest<{
        adminAuditLogs: {
          items: Array<{
            id: string;
            action: string;
            entityType: string;
            actorEmail: string;
            createdAt: string;
          }>;
        };
      }>(GET_AUDIT_LOGS),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-primary">System Audit Logs</h1>
      <div className="rounded-2xl border bg-white overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-secondary/50 text-xs uppercase text-charcoal/70">
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data?.adminAuditLogs.items.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 font-semibold text-primary">{l.action}</td>
                <td className="px-4 py-3 text-xs">{l.entityType}</td>
                <td className="px-4 py-3 text-xs">{l.actorEmail}</td>
                <td className="px-4 py-3 text-xs text-charcoal/60">
                  {new Date(l.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminReviewsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: () =>
      graphqlRequest<{
        adminReviews: Array<{
          id: string;
          productName: string;
          userEmail: string;
          rating: number;
          comment: string;
          status: string;
        }>;
      }>(GET_ADMIN_REVIEWS),
  });

  const modMutation = useMutation({
    mutationFn: ({ reviewId, status }: { reviewId: string; status: string }) =>
      graphqlRequest(MODERATE_REVIEW, { reviewId, status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-reviews'] }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-primary">Review Moderation</h1>
      <div className="space-y-3">
        {data?.adminReviews.length === 0 ? (
          <p className="text-sm text-charcoal/60">No reviews to moderate.</p>
        ) : (
          data?.adminReviews.map((r) => (
            <div key={r.id} className="flex items-center justify-between rounded-2xl border bg-white p-4 text-sm">
              <div>
                <div className="font-semibold">
                  {r.productName} ({r.rating}★) — {r.status}
                </div>
                <div className="text-xs text-charcoal/70">{r.comment}</div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => modMutation.mutate({ reviewId: r.id, status: 'APPROVED' })}
                  className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => modMutation.mutate({ reviewId: r.id, status: 'REJECTED' })}
                  className="rounded-lg border border-red-200 px-3 py-1 text-xs text-red-700"
                >
                  Reject
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminSettingsPage() {
  const [feedback, setFeedback] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      graphqlRequest<{
        adminPlatformSettings: {
          platformName: string;
          currency: string;
          taxRatePercent: number;
          freeShippingThreshold: number;
          standardShippingFee: number;
          expressShippingFee: number;
          defaultCommissionPercent: number;
          defaultLowStockThreshold: number;
        };
      }>(GET_PLATFORM_SETTINGS),
  });

  const [tax, setTax] = useState('');
  const [comm, setComm] = useState('');

  const saveMutation = useMutation({
    mutationFn: () => {
      const s = data!.adminPlatformSettings;
      return graphqlRequest(UPDATE_PLATFORM_SETTINGS, {
        input: {
          ...s,
          taxRatePercent: tax ? Number(tax) : s.taxRatePercent,
          defaultCommissionPercent: comm ? Number(comm) : s.defaultCommissionPercent,
        },
      });
    },
    onSuccess: () => setFeedback('Platform settings saved and audited.'),
    onError: (err: Error) => setFeedback(err.message),
  });

  return (
    <div className="max-w-lg space-y-5">
      <h1 className="text-2xl font-bold text-primary">Platform Settings</h1>
      {feedback && <div className="rounded-xl bg-secondary px-4 py-2 text-sm text-primary">{feedback}</div>}
      {data && (
        <div className="rounded-2xl border bg-white p-6 space-y-4 text-sm">
          <div>Platform: {data.adminPlatformSettings.platformName}</div>
          <div>
            <label className="block text-xs font-medium">Tax Rate (%)</label>
            <input
              type="number"
              defaultValue={data.adminPlatformSettings.taxRatePercent}
              onChange={(e) => setTax(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium">Default Commission (%)</label>
            <input
              type="number"
              defaultValue={data.adminPlatformSettings.defaultCommissionPercent}
              onChange={(e) => setComm(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2"
            />
          </div>
          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            className="rounded-xl bg-primary px-5 py-2.5 font-semibold text-white"
          >
            Save Settings
          </button>
        </div>
      )}
    </div>
  );
}
