import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_MY_ORDER } from '../../graphql/checkout';

interface OrderDTO {
  id: string;
  orderNumber: string;
  status: string;
  grandTotal: number;
  paymentMethod: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantNameSnapshot: string;
    quantity: number;
    lineTotal: number;
  }>;
}

export function OrderConfirmationPage() {
  const { orderId } = useParams<{ orderId: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ['order-confirmation', orderId],
    queryFn: () => graphqlRequest<{ myOrder: OrderDTO }>(GET_MY_ORDER, { id: orderId }),
    enabled: Boolean(orderId),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="h-48 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  const order = data?.myOrder;
  if (!order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-primary">Order Not Found</h1>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-16">
      <div className="rounded-2xl border border-secondary-dark bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-14 w-14 text-primary" />
        <h1 className="mt-4 text-3xl font-bold text-primary">Thank You! Order Confirmed</h1>
        <p className="mt-2 text-sm text-charcoal/70">
          Order <span className="font-bold text-charcoal">#{order.orderNumber}</span> has been
          placed via {order.paymentMethod}.
        </p>

        <div className="mt-6 rounded-xl bg-surface p-4 text-left space-y-2 text-sm">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between">
              <span>
                {item.productNameSnapshot} ({item.variantNameSnapshot}) × {item.quantity}
              </span>
              <span className="font-semibold">${item.lineTotal.toFixed(2)}</span>
            </div>
          ))}
          <div className="flex justify-between border-t border-secondary-dark pt-2 font-bold text-primary">
            <span>Total</span>
            <span>${order.grandTotal.toFixed(2)}</span>
          </div>
        </div>

        <div className="mt-6 flex justify-center gap-4">
          <Link
            to={`/orders/${order.id}`}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Track Order
          </Link>
          <Link
            to="/products"
            className="rounded-xl border border-primary px-5 py-2.5 text-sm font-semibold text-primary"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
export default OrderConfirmationPage;
