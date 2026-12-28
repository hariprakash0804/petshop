import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_PRODUCTS } from '../../graphql/catalog';
import {
  GET_WISHLIST,
  MOVE_WISHLIST_TO_CART,
  REMOVE_FROM_WISHLIST,
} from '../../graphql/shopping';
import { PaginatedProductsDTO, ProductDTO } from '../../types/catalog';
import { useAuthStore } from '../../stores/authStore';
import { useWishlistStore } from '../../stores/wishlistStore';
import { useCartStore } from '../../stores/cartStore';

export function WishlistPage() {
  const queryClient = useQueryClient();
  const isAuthenticated = Boolean(useAuthStore((s) => s.accessToken));
  const guestIds = useWishlistStore((s) => s.guestIds);
  const toggleGuestId = useWishlistStore((s) => s.toggleGuestId);
  const setServerIds = useWishlistStore((s) => s.setServerIds);
  const showToast = useCartStore((s) => s.showToast);

  const { data: serverWishlist, isLoading: serverLoading } = useQuery({
    queryKey: ['wishlist'],
    queryFn: async () => {
      const res = await graphqlRequest<{
        wishlist: Array<{ id: string; productId: string; product: ProductDTO }>;
      }>(GET_WISHLIST);
      setServerIds(res.wishlist.map((w) => w.productId));
      return res.wishlist;
    },
    enabled: isAuthenticated,
  });

  const { data: allProductsData, isLoading: guestLoading } = useQuery({
    queryKey: ['guest-wishlist-products', guestIds],
    queryFn: () =>
      graphqlRequest<{ products: PaginatedProductsDTO }>(GET_PRODUCTS, {
        page: 1,
        pageSize: 48,
      }),
    enabled: !isAuthenticated && guestIds.length > 0,
  });

  const removeMutation = useMutation({
    mutationFn: (productId: string) =>
      graphqlRequest(REMOVE_FROM_WISHLIST, { productId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });

  const moveMutation = useMutation({
    mutationFn: (productId: string) =>
      graphqlRequest(MOVE_WISHLIST_TO_CART, { productId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
      showToast('Moved item to cart');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const items: ProductDTO[] = isAuthenticated
    ? (serverWishlist ?? []).map((w) => w.product)
    : (allProductsData?.products.items ?? []).filter((p) => guestIds.includes(p.id));

  if ((isAuthenticated && serverLoading) || (!isAuthenticated && guestLoading)) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Heart className="mx-auto h-12 w-12 text-accent/50" />
        <h1 className="mt-4 text-2xl font-bold text-primary">Your Wishlist is Empty</h1>
        <p className="mt-2 text-sm text-charcoal/70">
          Tap the heart icon on any product to save it for later.
        </p>
        <Link
          to="/products"
          className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white"
        >
          Explore Products
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-primary">Saved Wishlist ({items.length})</h1>
      <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((product) => (
          <div
            key={product.id}
            className="flex flex-col rounded-2xl border border-secondary-dark bg-white p-4"
          >
            <Link to={`/products/${product.slug}`} className="font-semibold text-charcoal hover:text-primary">
              {product.name}
            </Link>
            <p className="mt-1 text-xs text-charcoal/60">{product.brand.name}</p>
            <p className="mt-2 text-lg font-bold text-primary">
              ${(product.discountPrice ?? product.basePrice).toFixed(2)}
            </p>
            <div className="mt-auto pt-4 flex gap-2">
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => moveMutation.mutate(product.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary py-2 text-xs font-semibold text-white"
                >
                  <ShoppingBag className="h-3.5 w-3.5" />
                  Move to Cart
                </button>
              )}
              <button
                type="button"
                aria-label={`Remove ${product.name} from wishlist`}
                onClick={() =>
                  isAuthenticated
                    ? removeMutation.mutate(product.id)
                    : toggleGuestId(product.id)
                }
                className="rounded-xl border border-red-200 px-3 py-2 text-xs text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
export default WishlistPage;
