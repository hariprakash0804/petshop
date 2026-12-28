import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_BRANDS, GET_CATEGORIES, GET_PRODUCTS } from '../../graphql/catalog';
import { BrandDTO, CategoryDTO, PaginatedProductsDTO, ProductDTO } from '../../types/catalog';
import { ProductCard } from '../../components/products/ProductCard';
import {
  CatalogFilterState,
  ProductFiltersSidebar,
} from '../../components/products/ProductFiltersSidebar';
import { Pagination } from '../../components/common/Pagination';
import { ProductQuickViewModal } from '../../components/products/ProductQuickViewModal';

type SortValue = 'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC' | 'POPULARITY' | 'HIGHEST_RATED';

export function ProductListPage() {
  const { categorySlug, brandSlug } = useParams<{ categorySlug?: string; brandSlug?: string }>();
  const [searchParams] = useSearchParams();
  const searchQuery = searchParams.get('q') ?? undefined;

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortValue>('NEWEST');
  const [filters, setFilters] = useState<CatalogFilterState>({
    categorySlug,
    brandSlug,
  });
  const [quickViewProduct, setQuickViewProduct] = useState<ProductDTO | null>(null);

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      categorySlug,
      brandSlug,
    }));
    setPage(1);
  }, [categorySlug, brandSlug, searchQuery]);

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => graphqlRequest<{ categories: CategoryDTO[] }>(GET_CATEGORIES),
  });

  const { data: brandData } = useQuery({
    queryKey: ['brands'],
    queryFn: () => graphqlRequest<{ brands: BrandDTO[] }>(GET_BRANDS),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['products', filters, sort, page, searchQuery],
    queryFn: () =>
      graphqlRequest<{ products: PaginatedProductsDTO }>(GET_PRODUCTS, {
        filter: {
          ...filters,
          ...(searchQuery ? { search: searchQuery } : {}),
        },
        sort,
        page,
        pageSize: 12,
      }),
  });

  const pageTitle = searchQuery
    ? `Search results for "${searchQuery}"`
    : categorySlug
      ? `Category: ${categorySlug.replace(/-/g, ' ')}`
      : brandSlug
        ? `Brand: ${brandSlug.replace(/-/g, ' ')}`
        : 'All Pet Supplies';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 border-b border-secondary-dark pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold capitalize text-primary">{pageTitle}</h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {data ? `${data.products.total} products available` : 'Loading catalog...'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sort-select" className="text-sm font-medium text-charcoal/70">
            Sort by:
          </label>
          <select
            id="sort-select"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as SortValue);
              setPage(1);
            }}
            className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm font-medium"
          >
            <option value="NEWEST">Newest</option>
            <option value="PRICE_ASC">Price: Low to High</option>
            <option value="PRICE_DESC">Price: High to Low</option>
            <option value="POPULARITY">Most Popular</option>
            <option value="HIGHEST_RATED">Highest Rated</option>
          </select>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <ProductFiltersSidebar
            categories={catData?.categories ?? []}
            brands={brandData?.brands ?? []}
            filters={filters}
            onChange={(next) => {
              setFilters(next);
              setPage(1);
            }}
            onReset={() => {
              setFilters({});
              setPage(1);
            }}
          />
        </div>

        <div className="lg:col-span-3">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-80 animate-pulse rounded-2xl bg-secondary" />
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-red-700">
              Unable to load products right now. Please try again.
            </div>
          ) : data && data.products.items.length === 0 ? (
            <div className="rounded-2xl border border-secondary-dark bg-white p-12 text-center">
              <h2 className="text-lg font-bold text-primary">No products match your filters</h2>
              <p className="mt-2 text-sm text-charcoal/70">
                Try clearing one or more filters or searching for another keyword.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {data?.products.items.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onQuickView={setQuickViewProduct}
                  />
                ))}
              </div>
              {data && (
                <Pagination
                  page={data.products.page}
                  totalPages={data.products.totalPages}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </div>
      </div>

      <ProductQuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
}
export default ProductListPage;
