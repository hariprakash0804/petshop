import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShoppingBag, Star, CheckCircle2, AlertCircle } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_PRODUCT_BY_SLUG } from '../../graphql/catalog';
import { ADD_TO_CART } from '../../graphql/shopping';
import { ProductDTO } from '../../types/catalog';
import { ServerCart, useCartStore } from '../../stores/cartStore';
import { CustomerReviewsSection } from '../../components/products/CustomerReviewsSection';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const queryClient = useQueryClient();
  const setCart = useCartStore((s) => s.setCart);
  const openDrawer = useCartStore((s) => s.openDrawer);
  const showToast = useCartStore((s) => s.showToast);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [addedBanner, setAddedBanner] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['product-detail', slug],
    queryFn: () => graphqlRequest<{ productBySlug: ProductDTO }>(GET_PRODUCT_BY_SLUG, { slug }),
    enabled: Boolean(slug),
  });

  const addMutation = useMutation({
    mutationFn: (vars: { variantId: string; quantity: number }) =>
      graphqlRequest<{ addToCart: ServerCart }>(ADD_TO_CART, vars),
    onSuccess: (res) => {
      setCart(res.addToCart);
      void queryClient.setQueryData(['cart'], res.addToCart);
      setAddedBanner(true);
      openDrawer();
      setTimeout(() => setAddedBanner(false), 2500);
    },
    onError: (err: Error) => showToast(err.message),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  if (isError || !data?.productBySlug) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-3xl font-bold text-primary">Product Not Found</h1>
        <p className="mt-3 text-charcoal/70">
          The product you are looking for may have been archived or moved.
        </p>
        <Link
          to="/products"
          className="mt-6 inline-block rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white"
        >
          Back to Catalog
        </Link>
      </div>
    );
  }

  const product = data.productBySlug;
  const activeVariants = product.variants.filter((v) => v.isActive);
  const activeVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ?? activeVariants[0] ?? null;

  const displayPrice = activeVariant
    ? (activeVariant.discountPrice ?? activeVariant.price)
    : (product.discountPrice ?? product.basePrice);
  const originalPrice = activeVariant ? activeVariant.price : product.basePrice;
  const hasDiscount = displayPrice < originalPrice;
  const currentStock = activeVariant?.stock ?? 0;

  const images = product.images;
  const mainImage = images[selectedImageIdx] ?? images[0];

  const handleAddToCart = () => {
    if (!activeVariant || currentStock <= 0) return;
    addMutation.mutate({ variantId: activeVariant.id, quantity });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <nav className="mb-6 text-xs text-charcoal/60 space-x-2">
        <Link to="/" className="hover:text-primary">Home</Link>
        <span>/</span>
        <Link to={`/categories/${product.category.slug}`} className="hover:text-primary">
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="text-charcoal font-medium">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        {/* Image Gallery */}
        <div>
          <div className="aspect-square overflow-hidden rounded-2xl border border-secondary-dark bg-secondary flex items-center justify-center">
            {mainImage ? (
              <img
                src={mainImage.url}
                alt={mainImage.altText ?? product.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-primary/60 font-medium">{product.category.name}</span>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-4 flex gap-3 overflow-x-auto">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${
                    idx === selectedImageIdx ? 'border-primary' : 'border-secondary-dark'
                  }`}
                >
                  <img src={img.url} alt={img.altText ?? product.name} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info */}
        <div className="flex flex-col">
          <Link
            to={`/brands/${product.brand.slug}`}
            className="text-xs font-bold uppercase tracking-wider text-accent hover:underline"
          >
            {product.brand.name}
          </Link>

          <h1 className="mt-2 text-3xl font-bold text-primary">{product.name}</h1>

          <div className="mt-3 flex items-center gap-4 text-sm text-charcoal/70">
            <span className="inline-flex items-center gap-1 font-semibold text-charcoal">
              <Star className="h-4 w-4 fill-accent text-accent" />
              {product.ratingAvg.toFixed(1)} ({product.reviewCount} reviews)
            </span>
            <span>SKU: {activeVariant?.sku ?? product.sku}</span>
          </div>

          <div className="mt-5 flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-primary">
              ${displayPrice.toFixed(2)}
            </span>
            {hasDiscount && (
              <span className="text-lg text-charcoal/45 line-through">
                ${originalPrice.toFixed(2)}
              </span>
            )}
          </div>

          <p className="mt-4 text-charcoal/85 leading-relaxed">{product.description}</p>

          {/* Variant Selector */}
          {activeVariants.length > 0 && (
            <div className="mt-6">
              <span className="block text-sm font-semibold text-charcoal">Select Option</span>
              <div className="mt-2 flex flex-wrap gap-2.5">
                {activeVariants.map((variant) => {
                  const selected = variant.id === activeVariant?.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={`rounded-xl border px-4 py-2 text-sm font-medium transition ${
                        selected
                          ? 'border-primary bg-primary text-white'
                          : 'border-secondary-dark bg-white text-charcoal hover:border-primary'
                      }`}
                    >
                      {variant.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stock status */}
          <div className="mt-5 flex items-center gap-2 text-sm font-medium">
            {currentStock > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-primary">
                <CheckCircle2 className="h-4 w-4" />
                In Stock ({currentStock} available)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-red-600">
                <AlertCircle className="h-4 w-4" />
                Currently Out of Stock
              </span>
            )}
          </div>

          {/* Quantity & Add to Cart */}
          <div className="mt-6 flex items-center gap-4">
            <div className="flex items-center rounded-xl border border-secondary-dark bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3.5 py-2.5 text-sm font-bold"
              >
                -
              </button>
              <span className="px-3 text-sm font-semibold">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, currentStock), q + 1))}
                className="px-3.5 py-2.5 text-sm font-bold"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={!activeVariant || currentStock <= 0}
              onClick={handleAddToCart}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:bg-charcoal/25"
            >
              <ShoppingBag className="h-4 w-4" />
              Add to Cart
            </button>
          </div>

          {addedBanner && (
            <div className="mt-3 rounded-xl bg-primary/10 px-4 py-2 text-sm font-medium text-primary">
              Added {quantity} × {product.name} ({activeVariant?.name}) to cart.
            </div>
          )}
        </div>
      </div>

      <CustomerReviewsSection productId={product.id} />
    </div>
  );
}
export default ProductDetailPage;
