import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  ADMIN_ORDERS,
  APPROVE_RETURN,
  AVAILABLE_COUPONS,
  CREATE_COUPON,
  DEACTIVATE_COUPON,
  GET_INVENTORY_TRANSACTIONS,
  REJECT_RETURN,
  UPDATE_ORDER_STATUS,
} from '../../graphql/checkout';

type AdminOrderTab = 'orders' | 'coupons' | 'inventory';

interface AdminOrderDTO {
  id: string;
  orderNumber: string;
  status: string;
  grandTotal: number;
  createdAt: string;
  user: { email: string; firstName: string; lastName: string };
  returnRequests: Array<{ id: string; reason: string; status: string }>;
}

interface CouponDTO {
  id: string;
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  isActive: boolean;
}

interface InventoryTxDTO {
  id: string;
  type: string;
  quantityDelta: number;
  note?: string | null;
  createdAt: string;
  productName: string;
  variantName: string;
  sku: string;
}

export function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminOrderTab>('orders');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [couponVal, setCouponVal] = useState('10');

  const { data: ordersData } = useQuery({
    queryKey: ['admin-orders', statusFilter, search],
    queryFn: () =>
      graphqlRequest<{ adminOrders: AdminOrderDTO[] }>(ADMIN_ORDERS, {
        filter: {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
        },
      }),
  });

  const { data: couponsData } = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: () => graphqlRequest<{ availableCoupons: CouponDTO[] }>(AVAILABLE_COUPONS),
    enabled: tab === 'coupons',
  });

  const { data: invData } = useQuery({
    queryKey: ['admin-inv-tx'],
    queryFn: () =>
      graphqlRequest<{ inventoryTransactions: InventoryTxDTO[] }>(GET_INVENTORY_TRANSACTIONS, {
        limit: 50,
      }),
    enabled: tab === 'inventory',
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: string }) =>
      graphqlRequest(UPDATE_ORDER_STATUS, { orderId, status }),
    onSuccess: () => {
      setFeedback('Order status updated.');
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const approveReturnMutation = useMutation({
    mutationFn: (returnRequestId: string) =>
      graphqlRequest(APPROVE_RETURN, { returnRequestId, restoreInventory: true }),
    onSuccess: () => {
      setFeedback('Return approved and inventory restored.');
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const rejectReturnMutation = useMutation({
    mutationFn: (returnRequestId: string) =>
      graphqlRequest(REJECT_RETURN, { returnRequestId, note: 'Does not meet return policy' }),
    onSuccess: () => {
      setFeedback('Return rejected.');
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });

  const createCouponMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_COUPON, {
        input: {
          code: couponCode.trim().toUpperCase(),
          discountType: couponType,
          discountValue: Number(couponVal),
        },
      }),
    onSuccess: () => {
      setCouponCode('');
      setFeedback('Coupon created.');
      void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const deactivateCouponMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(DEACTIVATE_COUPON, { id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-coupons'] }),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-primary">Admin Orders, Coupons &amp; Inventory</h1>
        <div className="flex gap-2">
          {(['orders', 'coupons', 'inventory'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize ${
                tab === t
                  ? 'bg-primary text-white'
                  : 'border border-secondary-dark bg-white text-charcoal'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="mt-4 rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap gap-3">
            <input
              placeholder="Search order # or customer email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1 min-w-[220px] rounded-xl border border-secondary-dark bg-white px-4 py-2 text-sm"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              {['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED'].map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className="space-y-3">
            {ordersData?.adminOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-secondary-dark bg-white p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="font-bold text-primary">
                    #{order.orderNumber} — ${order.grandTotal.toFixed(2)}
                  </div>
                  <div className="text-xs text-charcoal/70">
                    {order.user.firstName} {order.user.lastName} ({order.user.email}) •{' '}
                    {order.status}
                  </div>
                  {order.returnRequests
                    .filter((r) => r.status === 'PENDING')
                    .map((r) => (
                      <div key={r.id} className="mt-2 flex items-center gap-2 text-xs">
                        <span className="font-semibold text-accent">Return: {r.reason}</span>
                        <button
                          type="button"
                          onClick={() => approveReturnMutation.mutate(r.id)}
                          className="rounded-lg bg-primary px-2.5 py-1 text-white"
                        >
                          Approve &amp; Restock
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectReturnMutation.mutate(r.id)}
                          className="rounded-lg border px-2.5 py-1"
                        >
                          Reject
                        </button>
                      </div>
                    ))}
                </div>

                <select
                  value={order.status}
                  onChange={(e) =>
                    updateStatusMutation.mutate({ orderId: order.id, status: e.target.value })
                  }
                  className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-xs font-semibold"
                >
                  {['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map(
                    (s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ),
                  )}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'coupons' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-secondary-dark bg-white divide-y">
            {couponsData?.availableCoupons.map((c) => (
              <div key={c.id} className="flex items-center justify-between p-4 text-sm">
                <div>
                  <span className="font-bold text-primary">{c.code}</span>
                  <span className="ml-2 text-xs text-charcoal/70">
                    {c.discountType === 'PERCENTAGE'
                      ? `${c.discountValue}% off`
                      : `$${c.discountValue} off`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deactivateCouponMutation.mutate(c.id)}
                  className="text-xs text-red-600 hover:underline"
                >
                  Deactivate
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-3 h-fit">
            <h2 className="font-bold text-primary">Create Coupon</h2>
            <input
              placeholder="Code (e.g. PAWS10)"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm uppercase"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={couponType}
                onChange={(e) => setCouponType(e.target.value as 'PERCENTAGE' | 'FIXED')}
                className="rounded-xl border border-secondary-dark px-3 py-2 text-sm"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FIXED">Fixed ($)</option>
              </select>
              <input
                type="number"
                value={couponVal}
                onChange={(e) => setCouponVal(e.target.value)}
                className="rounded-xl border border-secondary-dark px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => createCouponMutation.mutate()}
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
            >
              Create Coupon
            </button>
          </div>
        </div>
      )}

      {tab === 'inventory' && (
        <div className="mt-6 rounded-2xl border border-secondary-dark bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-secondary/50 text-xs uppercase text-charcoal/70">
              <tr>
                <th className="px-4 py-3">Product / Variant</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Delta</th>
                <th className="px-4 py-3">Note</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {invData?.inventoryTransactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold">{tx.productName}</div>
                    <div className="text-xs text-charcoal/60">
                      {tx.variantName} ({tx.sku})
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold">{tx.type}</td>
                  <td
                    className={`px-4 py-3 font-bold ${
                      tx.quantityDelta < 0 ? 'text-red-600' : 'text-primary'
                    }`}
                  >
                    {tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}
                  </td>
                  <td className="px-4 py-3 text-xs text-charcoal/70">{tx.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
export default AdminOrdersPage;
