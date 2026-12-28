import { X, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ProductDTO } from '../../types/catalog';
import { graphqlRequest } from '../../services/graphqlClient';
import { ADD_TO_CART } from '../../graphql/shopping';
import { ServerCart, useCartStore } from '../../stores/cartStore';

interface ProductQuickViewModalProps {
  product: ProductDTO | null;
  onClose: () => void;
}

export function ProductQuickViewModal({ product, onClose }: ProductQuickViewModalProps) {
  const queryClient = useQueryClient();
  const setCart = useCartStore((s) => s.setCart);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const showToast = useCartStore((s) => s.showToast);

  const addMutation = useMutation({
    mutationFn: (variantId: string) =>
      graphqlRequest<{ addToCart: ServerCart }>(ADD_TO_CART, { variantId, quantity: 1 }),
    onSuccess: (res) => {
      setCart(res.addToCart);
      void queryClient.setQueryData(['cart'], res.addToCart);
      onClose();
      openDrawer();
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (!product) return null;

  const defaultVariant = product.variants.find((v) => v.isActive) ?? product.variants[0];
  const price = product.discountPrice ?? product.basePrice;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="relative w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-charcoal/60 hover:bg-secondary"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="aspect-square overflow-hidden rounded-xl bg-secondary flex items-center justify-center">
            {product.images[0] ? (
              <img
                src={product.images[0].url}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-sm text-primary/60">{product.category.name}</span>
            )}
          </div>

          <div className="flex flex-col">
            <span className="text-xs font-semibold uppercase tracking-wider text-accent">
              {product.brand.name} • {product.category.name}
            </span>
            <h2 className="mt-1 text-xl font-bold text-primary">{product.name}</h2>
            <p className="mt-2 text-2xl font-bold text-charcoal">${price.toFixed(2)}</p>
            <p className="mt-3 text-sm text-charcoal/80 line-clamp-4">{product.description}</p>

            {product.variants.length > 0 && (
              <div className="mt-4">
                <span className="text-xs font-semibold text-charcoal/70">Available Options:</span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {product.variants.map((v) => (
                    <span
                      key={v.id}
                      className="rounded-lg border border-secondary-dark bg-surface px-2.5 py-1 text-xs font-medium"
                    >
                      {v.name} — ${(v.discountPrice ?? v.price).toFixed(2)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-auto pt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={!product.inStock || !defaultVariant || addMutation.isPending}
                onClick={() => defaultVariant && addMutation.mutate(defaultVariant.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-light disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                Add to Cart
              </button>
              <Link
                to={`/products/${product.slug}`}
                onClick={onClose}
                className="rounded-xl border border-primary px-4 py-2.5 text-sm font-semibold text-primary hover:bg-secondary"
              >
                Full Details
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
