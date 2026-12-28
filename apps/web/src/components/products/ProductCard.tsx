import { Eye, Heart, ShoppingBag, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ProductDTO } from '../../types/catalog';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  ADD_TO_CART,
  ADD_TO_WISHLIST,
  REMOVE_FROM_WISHLIST,
} from '../../graphql/shopping';
import { ServerCart, useCartStore } from '../../stores/cartStore';
import { useWishlistStore } from '../../stores/wishlistStore';
import { useAuthStore } from '../../stores/authStore';

interface ProductCardProps {
  product: ProductDTO;
  onQuickView?: (product: ProductDTO) => void;
}

export function ProductCard({ product, onQuickView }: ProductCardProps) {
  const queryClient = useQueryClient();
  const isAuthenticated = Boolean(useAuthStore((s) => s.accessToken));
  const setCart = useCartStore((s) => s.setCart);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const showToast = useCartStore((s) => s.showToast);

  const isWishlisted = useWishlistStore((s) => s.isWishlisted(product.id, isAuthenticated));
  const toggleGuestId = useWishlistStore((s) => s.toggleGuestId);
  const setServerIds = useWishlistStore((s) => s.setServerIds);

  const primaryImage = product.images.find((i) => i.isPrimary) ?? product.images[0];
  const defaultVariant = product.variants.find((v) => v.isActive) ?? product.variants[0];
  const effectivePrice = product.discountPrice ?? product.basePrice;
  const hasDiscount =
    product.discountPrice !== null &&
    product.discountPrice !== undefined &&
    product.discountPrice < product.basePrice;

  const addToCartMutation = useMutation({
    mutationFn: (variantId: string) =>
      graphqlRequest<{ addToCart: ServerCart }>(ADD_TO_CART, { variantId, quantity: 1 }),
    onSuccess: (res) => {
      setCart(res.addToCart);
      void queryClient.setQueryData(['cart'], res.addToCart);
      openDrawer();
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleToggleWishlist = async () => {
    if (!isAuthenticated) {
      toggleGuestId(product.id);
      showToast(isWishlisted ? 'Removed from wishlist' : 'Saved to wishlist');
      return;
    }

    try {
      if (isWishlisted) {
        const res = await graphqlRequest<{
          removeFromWishlist: Array<{ productId: string }>;
        }>(REMOVE_FROM_WISHLIST, { productId: product.id });
        setServerIds(res.removeFromWishlist.map((i) => i.productId));
      } else {
        const res = await graphqlRequest<{
          addToWishlist: Array<{ productId: string }>;
        }>(ADD_TO_WISHLIST, { productId: product.id });
        setServerIds(res.addToWishlist.map((i) => i.productId));
      }
      void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Wishlist update failed');
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-secondary-dark bg-white transition hover:shadow-md">
      <div className="relative aspect-square overflow-hidden bg-secondary">
        <Link to={`/products/${product.slug}`} className="block h-full w-full">
          {primaryImage ? (
            <img
              src={primaryImage.url}
              alt={primaryImage.altText ?? product.name}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : null}
          <div className="flex h-full w-full items-center justify-center bg-secondary text-sm font-medium text-primary/60">
            {product.category.name}
          </div>
        </Link>

        {hasDiscount && (
          <span className="absolute left-3 top-3 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-white">
            Sale
          </span>
        )}

        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`}
          className={`absolute right-3 top-3 rounded-full p-2 shadow-sm transition ${
            isWishlisted
              ? 'bg-accent text-white'
              : 'bg-white/95 text-charcoal/70 hover:text-accent'
          }`}
        >
          <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {!product.inStock && (
          <span className="absolute left-3 bottom-3 rounded-full bg-charcoal/85 px-2.5 py-1 text-xs font-medium text-white">
            Out of Stock
          </span>
        )}

        {onQuickView && (
          <button
            type="button"
            onClick={() => onQuickView(product)}
            aria-label={`Quick view ${product.name}`}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-charcoal shadow-sm transition hover:bg-primary hover:text-white"
          >
            <Eye className="h-3.5 w-3.5" />
            Quick View
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between text-xs text-charcoal/60">
          <span>{product.brand.name}</span>
          <span className="inline-flex items-center gap-1 font-medium text-charcoal">
            <Star className="h-3.5 w-3.5 fill-accent text-accent" />
            {product.ratingAvg.toFixed(1)}
          </span>
        </div>

        <Link
          to={`/products/${product.slug}`}
          className="mt-1 line-clamp-2 font-semibold text-charcoal hover:text-primary"
        >
          {product.name}
        </Link>

        <div className="mt-auto pt-4 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-primary">${effectivePrice.toFixed(2)}</span>
            {hasDiscount && (
              <span className="text-xs text-charcoal/50 line-through">
                ${product.basePrice.toFixed(2)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!product.inStock || !defaultVariant || addToCartMutation.isPending}
            onClick={() => defaultVariant && addToCartMutation.mutate(defaultVariant.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:bg-charcoal/20"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </div>
    </article>
  );
}
