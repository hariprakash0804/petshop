import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck, Truck, HeartHandshake, Sparkles, Star } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  GET_BRANDS,
  GET_CATEGORIES,
  GET_FEATURED_PRODUCTS,
  GET_PRODUCTS,
} from '../../graphql/catalog';
import { BrandDTO, CategoryDTO, PaginatedProductsDTO, ProductDTO } from '../../types/catalog';
import { ProductCard } from '../../components/products/ProductCard';
import { ProductQuickViewModal } from '../../components/products/ProductQuickViewModal';

const TESTIMONIALS = [
  {
    name: 'Ananya R.',
    pet: 'Golden Retriever parent',
    quote: 'The grain-free kibble arrived the next day and our dog’s coat has never looked healthier.',
  },
  {
    name: 'Vikram S.',
    pet: 'Two indoor cats',
    quote: 'Love the variant sizing and real-time stock info. No surprises at checkout.',
  },
  {
    name: 'Meera K.',
    pet: 'Aquarium & budgie keeper',
    quote: 'Finally a pet store that stocks quality filters and organic seed mixes in one place.',
  },
];

export function HomePage() {
  const [quickViewProduct, setQuickViewProduct] = useState<ProductDTO | null>(null);

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => graphqlRequest<{ categories: CategoryDTO[] }>(GET_CATEGORIES),
  });

  const { data: brandData } = useQuery({
    queryKey: ['brands'],
    queryFn: () => graphqlRequest<{ brands: BrandDTO[] }>(GET_BRANDS),
  });

  const { data: featuredData, isLoading: featuredLoading } = useQuery({
    queryKey: ['featured-products'],
    queryFn: () => graphqlRequest<{ featuredProducts: ProductDTO[] }>(GET_FEATURED_PRODUCTS, { limit: 4 }),
  });

  const { data: bestSellersData, isLoading: bestLoading } = useQuery({
    queryKey: ['best-sellers'],
    queryFn: () =>
      graphqlRequest<{ products: PaginatedProductsDTO }>(GET_PRODUCTS, {
        sort: 'POPULARITY',
        page: 1,
        pageSize: 4,
      }),
  });

  const { data: newArrivalsData, isLoading: newLoading } = useQuery({
    queryKey: ['new-arrivals'],
    queryFn: () =>
      graphqlRequest<{ products: PaginatedProductsDTO }>(GET_PRODUCTS, {
        sort: 'NEWEST',
        page: 1,
        pageSize: 4,
      }),
  });

  return (
    <div>
      {/* 3. Hero Banner */}
      <section className="bg-secondary py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid items-center gap-10 lg:grid-cols-2">
          <div>
            <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              Trusted by Pet Parents
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-primary sm:text-5xl">
              Wholesome Nutrition &amp; Gear for Every Companion.
            </h1>
            <p className="mt-4 text-lg text-charcoal/80">
              Explore vet-reviewed food, durable outdoor accessories, and cozy habitats curated for
              dogs, cats, birds, fish, and small pets.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/products"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white transition hover:bg-primary-light"
              >
                Shop All Products
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/categories/dog-food"
                className="inline-flex items-center gap-2 rounded-xl border border-primary px-6 py-3 text-sm font-semibold text-primary hover:bg-white"
              >
                Explore Dog Food
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-secondary-dark">
              <Truck className="h-8 w-8 text-accent" />
              <h2 className="mt-3 font-bold text-primary">Fast Dispatch</h2>
              <p className="mt-1 text-sm text-charcoal/70">Same-day packing on all in-stock orders.</p>
            </div>
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-secondary-dark">
              <ShieldCheck className="h-8 w-8 text-primary" />
              <h2 className="mt-3 font-bold text-primary">Quality Assured</h2>
              <p className="mt-1 text-sm text-charcoal/70">Verified ingredients and safe materials.</p>
            </div>
            <div className="col-span-2 rounded-2xl bg-primary p-6 text-white shadow-sm">
              <div className="flex items-center gap-3">
                <HeartHandshake className="h-8 w-8 text-accent" />
                <div>
                  <h2 className="font-bold">10+ Pet Categories, 20+ Curated Essentials</h2>
                  <p className="text-sm text-secondary/80">
                    Backed by real-time inventory and transparent pricing.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Shop by Pet Category */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-primary">Shop by Pet Category</h2>
          <Link to="/products" className="text-sm font-semibold text-accent hover:underline">
            View all
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {catData?.categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/categories/${cat.slug}`}
              className="rounded-2xl border border-secondary-dark bg-white p-4 transition hover:border-primary hover:shadow-sm"
            >
              <h3 className="font-semibold text-charcoal">{cat.name}</h3>
              <p className="mt-1 text-xs text-charcoal/60">{cat.productCount} products</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Featured Products */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-primary">Featured Products</h2>
          <Link to="/products" className="text-sm font-semibold text-accent hover:underline">
            Browse catalog
          </Link>
        </div>
        {featuredLoading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl bg-secondary" />
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featuredData?.featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        )}
      </section>

      {/* 6. Best-Selling Products */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-primary">Best-Selling Essentials</h2>
          <Link to="/products" className="text-sm font-semibold text-accent hover:underline">
            Shop best sellers
          </Link>
        </div>
        {bestLoading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl bg-secondary" />
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {bestSellersData?.products.items.map((product) => (
              <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        )}
      </section>

      {/* 7. New Arrivals */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-primary">New Arrivals</h2>
          <Link to="/products" className="text-sm font-semibold text-accent hover:underline">
            See what&apos;s new
          </Link>
        </div>
        {newLoading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-2xl bg-secondary" />
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {newArrivalsData?.products.items.map((product) => (
              <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        )}
      </section>

      {/* 8. Promotional Banners */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl bg-primary p-8 text-white">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              Bundle &amp; Save
            </span>
            <h3 className="mt-3 text-2xl font-bold">Up to 15% Off Natural Dog &amp; Cat Food</h3>
            <p className="mt-2 text-sm text-secondary/80">
              Stock up on multi-kilogram bags and keep every bowl wholesome.
            </p>
            <Link
              to="/categories/dog-food"
              className="mt-5 inline-block rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover"
            >
              Shop Nutrition Deals
            </Link>
          </div>
          <div className="rounded-2xl border border-secondary-dark bg-secondary p-8 text-primary">
            <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold">
              Outdoor Ready
            </span>
            <h3 className="mt-3 text-2xl font-bold">Trail-Tested Harnesses &amp; Beds</h3>
            <p className="mt-2 text-sm text-charcoal/80">
              Reflective gear and orthopedic loungers designed for active companions.
            </p>
            <Link
              to="/categories/dog-accessories"
              className="mt-5 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-light"
            >
              Explore Gear
            </Link>
          </div>
        </div>
      </section>

      {/* 9. Shop by Popular Brands */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h2 className="text-2xl font-bold text-primary">Shop by Popular Brands</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {brandData?.brands.map((brand) => (
            <Link
              key={brand.id}
              to={`/brands/${brand.slug}`}
              className="rounded-2xl border border-secondary-dark bg-white p-5 text-center transition hover:border-primary"
            >
              <h3 className="font-bold text-primary">{brand.name}</h3>
              <p className="mt-1 text-xs text-charcoal/60">{brand.productCount} products</p>
            </Link>
          ))}
        </div>
      </section>

      {/* 10. Why Shop With Us */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-secondary-dark bg-white p-8">
          <h2 className="text-center text-2xl font-bold text-primary">Why Pet Parents Choose PetShop 2.0</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            <div className="text-center">
              <ShieldCheck className="mx-auto h-9 w-9 text-primary" />
              <h3 className="mt-3 font-bold text-charcoal">Vet-Reviewed Quality</h3>
              <p className="mt-1 text-sm text-charcoal/70">Every product is screened for safety and nutrition.</p>
            </div>
            <div className="text-center">
              <Truck className="mx-auto h-9 w-9 text-accent" />
              <h3 className="mt-3 font-bold text-charcoal">Free Shipping Over $49</h3>
              <p className="mt-1 text-sm text-charcoal/70">Transparent flat-rate delivery with live tracking.</p>
            </div>
            <div className="text-center">
              <HeartHandshake className="mx-auto h-9 w-9 text-primary" />
              <h3 className="mt-3 font-bold text-charcoal">30-Day Happiness Guarantee</h3>
              <p className="mt-1 text-sm text-charcoal/70">Easy returns and responsive pet-care support.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 11. Customer Testimonials */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h2 className="text-2xl font-bold text-primary">Happy Pet Parents</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <blockquote
              key={t.name}
              className="rounded-2xl border border-secondary-dark bg-white p-6"
            >
              <div className="flex gap-1 text-accent">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-current" />
                ))}
              </div>
              <p className="mt-3 text-sm text-charcoal/85">&ldquo;{t.quote}&rdquo;</p>
              <footer className="mt-4 text-xs font-semibold text-primary">
                {t.name} — <span className="font-normal text-charcoal/60">{t.pet}</span>
              </footer>
            </blockquote>
          ))}
        </div>
      </section>

      <ProductQuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
export default HomePage;
