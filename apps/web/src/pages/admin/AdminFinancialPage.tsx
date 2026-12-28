import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_ADMIN_FINANCIAL, RELEASE_PAYOUT } from '../../graphql/admin';

interface FinancialResponse {
  adminFinancialSummary: {
    grossProductSales: number;
    discounts: number;
    shippingRevenue: number;
    taxCollected: number;
    refunds: number;
    platformCommissions: number;
    sellerPayableBalance: number;
    paidSellerPayouts: number;
    pendingPayouts: number;
  };
  adminCommissions: Array<{
    id: string;
    sellerId: string;
    sellerName: string;
    commissionRate: number;
    commissionAmount: number;
    netEarnings: number;
    isEligible: boolean;
    payoutId?: string | null;
  }>;
  adminPayouts: Array<{
    id: string;
    sellerName: string;
    amount: number;
    status: string;
    reference?: string | null;
    createdAt: string;
  }>;
}

export function AdminFinancialPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-financial'],
    queryFn: () => graphqlRequest<FinancialResponse>(GET_ADMIN_FINANCIAL),
  });

  const payoutMutation = useMutation({
    mutationFn: (sellerId: string) =>
      graphqlRequest(RELEASE_PAYOUT, { sellerId, reference: `ADMIN-${Date.now()}` }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-financial'] }),
  });

  const sum = data?.adminFinancialSummary;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-primary">Financial, Commissions &amp; Payouts</h1>

      {sum && (
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Gross Sales', val: `$${sum.grossProductSales.toFixed(2)}` },
            { label: 'Platform Commissions', val: `$${sum.platformCommissions.toFixed(2)}` },
            { label: 'Seller Payable', val: `$${sum.sellerPayableBalance.toFixed(2)}` },
            { label: 'Paid Payouts', val: `$${sum.paidSellerPayouts.toFixed(2)}` },
            { label: 'Refunds', val: `$${sum.refunds.toFixed(2)}` },
          ].map((c) => (
            <div key={c.label} className="rounded-2xl border bg-white p-4">
              <div className="text-xs text-charcoal/60">{c.label}</div>
              <div className="mt-1 text-xl font-bold text-primary">{c.val}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border bg-white p-5 space-y-3">
        <h2 className="font-bold text-primary">Seller Commissions</h2>
        {data?.adminCommissions.length === 0 ? (
          <p className="text-sm text-charcoal/60">No seller commissions recorded yet.</p>
        ) : (
          <div className="divide-y text-sm">
            {data?.adminCommissions.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold">{c.sellerName}</span>
                  <span className="ml-2 text-xs text-charcoal/60">
                    Rate: {c.commissionRate}% • Eligible: {c.isEligible ? 'Yes' : 'No'}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-primary">${c.netEarnings.toFixed(2)}</span>
                  {c.isEligible && !c.payoutId && (
                    <button
                      type="button"
                      onClick={() => payoutMutation.mutate(c.sellerId)}
                      className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white"
                    >
                      Release Payout
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border bg-white p-5 space-y-3">
        <h2 className="font-bold text-primary">Payout History</h2>
        {data?.adminPayouts.map((p) => (
          <div key={p.id} className="flex justify-between text-sm border-b pb-2">
            <span>
              {p.sellerName} • {p.reference}
            </span>
            <span className="font-bold text-primary">
              ${p.amount.toFixed(2)} ({p.status})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
export default AdminFinancialPage;
