import { X, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_CART, REMOVE_CART_ITEM, UPDATE_CART_ITEM } from '../../graphql/shopping';
import { ServerCart, useCartStore } from '../../stores/cartStore';

export function CartDrawer() {
  const queryClient = useQueryClient();
  const drawerOpen = useCartStore((s) => s.drawerOpen);
  const closeDrawer = useCartStore((s) => s.closeDrawer);
  const setCart = useCartStore((s) => s.setCart);
  const showToast = useCartStore((s) => s.showToast);

  const { data } = useQuery({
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
      setCart(res.removeCartItem);
      void queryClient.setQueryData(['cart'], res.removeCartItem);
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!drawerOpen) return null;

  const cart = data ?? useCartStore.getState().cart;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45" role="dialog" aria-modal="true" aria-label="Shopping Cart">
      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-secondary-dark px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-primary">
            <ShoppingBag className="h-5 w-5" />
            Your Cart ({cart.itemCount})
          </h2>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart drawer"
            className="rounded-lg p-1.5 text-charcoal/60 hover:bg-secondary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-semibold text-charcoal">Your cart is empty</p>
              <p className="mt-1 text-sm text-charcoal/60">
                Add nutritious food or toys for your pet!
              </p>
              <Link
                to="/products"
                onClick={closeDrawer}
                className="mt-5 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
              >
                Browse Products
              </Link>
            </div>
          ) : (
            cart.items.map((item) => (
              <div
                key={item.id}
                className="flex gap-3 rounded-xl border border-secondary-dark bg-surface p-3"
              >
                <div className="h-16 w-16 shrink-0 rounded-lg bg-secondary flex items-center justify-center text-xs text-primary/60 overflow-hidden">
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
                <div className="flex-1 min-w-0">
                  <Link
                    to={`/products/${item.product.slug}`}
                    onClick={closeDrawer}
                    className="block truncate text-sm font-semibold text-charcoal hover:text-primary"
                  >
                    {item.product.name}
                  </Link>
                  <p className="text-xs text-charcoal/60">{item.variantName}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-lg border border-secondary-dark bg-white">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.product.name}`}
                        onClick={() =>
                          updateMutation.mutate({ itemId: item.id, quantity: item.quantity - 1 })
                        }
                        className="px-2 py-0.5 text-xs font-bold"
                      >
                        -
                      </button>
                      <span className="px-2 text-xs font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.product.name}`}
                        onClick={() =>
                          updateMutation.mutate({ itemId: item.id, quantity: item.quantity + 1 })
                        }
                        className="px-2 py-0.5 text-xs font-bold"
                      >
                        +
                      </button>
                    </div>
                    <span className="text-sm font-bold text-primary">
                      ${item.lineTotal.toFixed(2)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeMutation.mutate(item.id)}
                  aria-label={`Remove ${item.product.name}`}
                  className="self-start rounded-lg p-1 text-charcoal/50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-secondary-dark p-5 space-y-3 bg-surface">
            <div className="flex justify-between text-sm">
              <span className="text-charcoal/70">Subtotal</span>
              <span className="font-semibold">${cart.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-charcoal/70">Shipping</span>
              <span className="font-semibold">
                {cart.shippingTotal === 0 ? 'FREE' : `$${cart.shippingTotal.toFixed(2)}`}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-primary border-t border-secondary-dark pt-2">
              <span>Total</span>
              <span>${cart.grandTotal.toFixed(2)}</span>
            </div>
            <div className="flex gap-2">
              <Link
                to="/cart"
                onClick={closeDrawer}
                className="flex-1 inline-flex items-center justify-center rounded-xl border border-primary py-3 text-sm font-semibold text-primary hover:bg-white"
              >
                View Cart
              </Link>
              <Link
                to="/checkout"
                onClick={closeDrawer}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-light"
              >
                Checkout
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
