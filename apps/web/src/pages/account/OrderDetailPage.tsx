import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import { CANCEL_ORDER, GET_MY_ORDER, REQUEST_RETURN } from '../../graphql/checkout';
import { useAuthStore } from '../../stores/authStore';

interface OrderDetailDTO {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  taxTotal: number;
  grandTotal: number;
  paymentMethod: string;
  shippingAddressJson: string;
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string;
    skuSnapshot: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus?: string | null;
    toStatus: string;
    note?: string | null;
    createdAt: string;
  }>;
  payments: Array<{ id: string; provider: string; status: string; amount: number }>;
  returnRequests: Array<{ id: string; reason: string; status: string; refundStatus: string }>;
}

export function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const queryClient = useQueryClient();
  const [cancelReason, setCancelReason] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['my-order', orderId],
    queryFn: () => graphqlRequest<{ myOrder: OrderDetailDTO }>(GET_MY_ORDER, { id: orderId }),
    enabled: Boolean(orderId),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CANCEL_ORDER, {
        orderId,
        reason: cancelReason || 'Customer requested cancellation',
      }),
    onSuccess: () => {
      setFeedback('Order cancelled and inventory restored.');
      void queryClient.invalidateQueries({ queryKey: ['my-order', orderId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const returnMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(REQUEST_RETURN, {
        input: { orderId, reason: returnReason || 'Item not as expected' },
      }),
    onSuccess: () => {
      setFeedback('Return request submitted.');
      void queryClient.invalidateQueries({ queryKey: ['my-order', orderId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  const order = data?.myOrder;
  if (!order) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-primary">Order Not Found</h1>
      </div>
    );
  }

  const canCancel = order.status === 'PENDING' || order.status === 'CONFIRMED';
  const canReturn = order.status === 'DELIVERED' && order.returnRequests.length === 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">Order #{order.orderNumber}</h1>
          <p className="text-sm text-charcoal/70">
            Placed on {new Date(order.createdAt).toLocaleString()} • Status:{' '}
            <span className="font-semibold text-accent">{order.status}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              const token = useAuthStore.getState().accessToken;
              const apiBase = import.meta.env.VITE_API_URL ?? '';
              const res = await fetch(`${apiBase}/api/invoices/${order.id}/pdf`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                credentials: 'include',
              });
              if (!res.ok) {
                setFeedback('Unable to download invoice PDF');
                return;
              }
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `invoice-${order.orderNumber}.pdf`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="rounded-xl border border-primary px-3 py-2 text-xs font-semibold text-primary hover:bg-secondary/40"
          >
            Download Invoice (PDF)
          </button>
          <span className="rounded-xl bg-secondary px-4 py-2 text-sm font-bold text-primary">
            ${order.grandTotal.toFixed(2)}
          </span>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      {/* Items */}
      <div className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-3">
        <h2 className="font-bold text-primary">Order Items</h2>
        {order.items.map((item) => (
          <div key={item.id} className="flex justify-between text-sm border-b border-secondary-dark pb-2">
            <div>
              <div className="font-semibold">{item.productNameSnapshot}</div>
              <div className="text-xs text-charcoal/60">
                {item.variantNameSnapshot} • SKU: {item.skuSnapshot} • Qty: {item.quantity}
              </div>
            </div>
            <div className="font-semibold">${item.lineTotal.toFixed(2)}</div>
          </div>
        ))}
      </div>

      {/* Order Timeline */}
      <div className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-3">
        <h2 className="font-bold text-primary">Order Timeline</h2>
        <div className="space-y-3">
          {order.statusHistory.map((h) => (
            <div key={h.id} className="flex items-start justify-between text-sm">
              <div>
                <span className="font-semibold text-primary">{h.toStatus}</span>
                {h.note && <p className="text-xs text-charcoal/70">{h.note}</p>}
              </div>
              <span className="text-xs text-charcoal/60">
                {new Date(h.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      {canCancel && (
        <div className="rounded-2xl border border-red-200 bg-white p-6 space-y-3">
          <h2 className="font-bold text-red-700">Cancel Order</h2>
          <input
            placeholder="Reason for cancellation"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => cancelMutation.mutate()}
            className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Cancel Order
          </button>
        </div>
      )}

      {canReturn && (
        <div className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-3">
          <h2 className="font-bold text-primary">Request Return</h2>
          <input
            placeholder="Reason for return"
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => returnMutation.mutate()}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
          >
            Submit Return Request
          </button>
        </div>
      )}
    </div>
  );
}
export default OrderDetailPage;
