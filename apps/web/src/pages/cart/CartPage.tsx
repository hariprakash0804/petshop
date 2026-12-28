import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CLEAR_CART,
  GET_CART,
  REMOVE_CART_ITEM,
  UPDATE_CART_ITEM,
} from '../../graphql/shopping';
import { ServerCart, useCartStore } from '../../stores/cartStore';

export function CartPage() {
  const queryClient = useQueryClient();
  const setCart = useCartStore((s) => s.setCart);
  const showToast = useCartStore((s) => s.showToast);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => {
      const res = await graphqlRequest<{ cart: ServerCart }>(GET_CART);
      setCart(res.cart);
      return res.cart;
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      graphqlRequest<{ updateCartItem: ServerCart }>(UPDATE_CART_ITEM, { itemId, quantity }),
    onSuccess: (res) => {
      setCart(res.updateCartItem);
      void queryClient.setQueryData(['cart'], res.updateCartItem);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const removeMutation = useMutation({
    mutationFn: (itemId: string) =>
      graphqlRequest<{ removeCartItem: ServerCart }>(REMOVE_CART_ITEM, { itemId }),
    onSuccess: (res) => {
      setConfirmRemoveId(null);
      setCart(res.removeCartItem);
      void queryClient.setQueryData(['cart'], res.removeCartItem);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const clearMutation = useMutation({
    mutationFn: () => graphqlRequest<{ clearCart: ServerCart }>(CLEAR_CART),
    onSuccess: (res) => {
      setCart(res.clearCart);
      void queryClient.setQueryData(['cart'], res.clearCart);
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  const cart = data;

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <ShoppingBag className="mx-auto h-12 w-12 text-primary/40" />
        <h1 className="mt-4 text-2xl font-bold text-primary">Your Shopping Cart is Empty</h1>
        <p className="mt-2 text-sm text-charcoal/70">
          Discover wholesome food, cozy beds, and playful toys for your pets.
        </p>
        <Link
          to="/products"
          className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white"
        >
          Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-primary">Shopping Cart ({cart.itemCount})</h1>
        <button
          type="button"
          onClick={() => clearMutation.mutate()}
          className="text-xs font-semibold text-red-600 hover:underline"
        >
          Clear Cart
        </button>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          {cart.items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-secondary-dark bg-white p-4"
            >
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 shrink-0 rounded-xl bg-secondary flex items-center justify-center text-xs text-primary/60 overflow-hidden">
                  {item.product.imageUrl ? (
                    <img
                      src={item.product.imageUrl}
                      alt={item.product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    item.product.categoryName
                  )}
                </div>
                <div>
                  <Link
                    to={`/products/${item.product.slug}`}
                    className="font-semibold text-charcoal hover:text-primary"
                  >
                    {item.product.name}
                  </Link>
                  <p className="text-xs text-charcoal/60">
                    {item.product.brandName} • {item.variantName}
                  </p>
                  <p className="mt-1 text-sm font-bold text-primary">
                    ${item.unitPrice.toFixed(2)} each
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="inline-flex items-center rounded-xl border border-secondary-dark bg-surface">
                  <button
                    type="button"
                    aria-label={`Decrease quantity for ${item.product.name}`}
                    onClick={() =>
                      updateMutation.mutate({ itemId: item.id, quantity: item.quantity - 1 })
                    }
                    className="px-3 py-1.5 text-sm font-bold"
                  >
                    -
                  </button>
                  <span className="px-3 text-sm font-semibold">{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Increase quantity for ${item.product.name}`}
                    onClick={() =>
                      updateMutation.mutate({ itemId: item.id, quantity: item.quantity + 1 })
                    }
                    className="px-3 py-1.5 text-sm font-bold"
                  >
                    +
                  </button>
                </div>

                <span className="w-20 text-right font-bold text-charcoal">
                  ${item.lineTotal.toFixed(2)}
                </span>

                {confirmRemoveId === item.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => removeMutation.mutate(item.id)}
                      className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(null)}
                      className="rounded-lg border px-2 py-1 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveId(item.id)}
                    aria-label={`Remove ${item.product.name}`}
                    className="rounded-lg p-1.5 text-charcoal/50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <aside className="rounded-2xl border border-secondary-dark bg-white p-6 h-fit space-y-4">
          <h2 className="text-lg font-bold text-primary">Order Summary</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-charcoal/70">Subtotal</span>
              <span className="font-medium">${cart.subtotal.toFixed(2)}</span>
            </div>
            {cart.discountTotal > 0 && (
              <div className="flex justify-between text-accent">
                <span>Product Discounts</span>
                <span>-${cart.discountTotal.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-charcoal/70">Shipping</span>
              <span className="font-medium">
                {cart.shippingTotal === 0 ? 'FREE' : `$${cart.shippingTotal.toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between border-t border-secondary-dark pt-3 text-base font-bold text-primary">
              <span>Estimated Total</span>
              <span>${cart.grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <Link
            to="/checkout"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-light"
          >
            Proceed to Checkout
            <ArrowRight className="h-4 w-4" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
export default CartPage;
