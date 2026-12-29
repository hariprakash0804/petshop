import { BrandDTO, CategoryDTO } from '../../types/catalog';

export interface CatalogFilterState {
  categorySlug?: string;
  brandSlug?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStockOnly?: boolean;
  onSaleOnly?: boolean;
}

interface ProductFiltersSidebarProps {
  categories: CategoryDTO[];
  brands: BrandDTO[];
  filters: CatalogFilterState;
  onChange: (next: CatalogFilterState) => void;
  onReset: () => void;
}

export function ProductFiltersSidebar({
  categories,
  brands,
  filters,
  onChange,
  onReset,
}: ProductFiltersSidebarProps) {
  return (
    <aside className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-primary">Filters</h2>
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-semibold text-accent hover:underline"
        >
          Reset all
        </button>
      </div>

      <div>
        <label htmlFor="filter-category" className="block text-xs font-semibold uppercase text-charcoal/70">
          Category
        </label>
        <select
          id="filter-category"
          value={filters.categorySlug ?? ''}
          onChange={(e) => onChange({ ...filters, categorySlug: e.target.value || undefined })}
          className="mt-2 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name} ({c.productCount})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="filter-brand" className="block text-xs font-semibold uppercase text-charcoal/70">
          Brand
        </label>
        <select
          id="filter-brand"
          value={filters.brandSlug ?? ''}
          onChange={(e) => onChange({ ...filters, brandSlug: e.target.value || undefined })}
          className="mt-2 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name} ({b.productCount})
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className="block text-xs font-semibold uppercase text-charcoal/70">Price Range ($)</span>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            aria-label="Minimum price"
            placeholder="Min"
            value={filters.minPrice ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                minPrice: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={0}
            aria-label="Maximum price"
            placeholder="Max"
            value={filters.maxPrice ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                maxPrice: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label htmlFor="filter-rating" className="block text-xs font-semibold uppercase text-charcoal/70">
          Minimum Rating
        </label>
        <select
          id="filter-rating"
          value={filters.minRating ?? ''}
          onChange={(e) =>
            onChange({
              ...filters,
              minRating: e.target.value ? Number(e.target.value) : undefined,
            })
          }
          className="mt-2 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
        >
          <option value="">Any Rating</option>
          <option value="4">4★ &amp; up</option>
          <option value="3">3★ &amp; up</option>
        </select>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-secondary-dark">
        <label className="flex items-center gap-2 text-sm text-charcoal cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.inStockOnly)}
            onChange={(e) => onChange({ ...filters, inStockOnly: e.target.checked || undefined })}
            className="h-4 w-4 rounded border-secondary-dark text-primary"
          />
          In stock only
        </label>

        <label className="flex items-center gap-2 text-sm text-charcoal cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.onSaleOnly)}
            onChange={(e) => onChange({ ...filters, onSaleOnly: e.target.checked || undefined })}
            className="h-4 w-4 rounded border-secondary-dark text-primary"
          />
          On sale / discounted
        </label>
      </div>
    </aside>
  );
}
