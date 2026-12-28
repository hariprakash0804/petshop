import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreateBrandInput,
  CreateCategoryInput,
  CreateProductInput,
  createBrandSchema,
  createCategorySchema,
  createProductSchema,
} from '@petshop/shared';
import { Plus, Archive, CheckCircle, XCircle } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  ARCHIVE_BRAND,
  ARCHIVE_CATEGORY,
  ARCHIVE_PRODUCT,
  CREATE_BRAND,
  CREATE_CATEGORY,
  CREATE_PRODUCT,
  CREATE_VARIANT,
  GET_BRANDS,
  GET_CATEGORIES,
  GET_PRODUCTS,
  UPDATE_PRODUCT,
} from '../../graphql/catalog';
import { BrandDTO, CategoryDTO, PaginatedProductsDTO } from '../../types/catalog';

type AdminTab = 'products' | 'categories' | 'brands';

export function AdminCatalogPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('products');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedProductForVariant, setSelectedProductForVariant] = useState<string | null>(null);
  const [variantName, setVariantName] = useState('');
  const [variantSku, setVariantSku] = useState('');
  const [variantPrice, setVariantPrice] = useState('');
  const [variantStock, setVariantStock] = useState('10');

  const { data: catData } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => graphqlRequest<{ categories: CategoryDTO[] }>(GET_CATEGORIES, { includeInactive: true }),
  });

  const { data: brandData } = useQuery({
    queryKey: ['admin-brands'],
    queryFn: () => graphqlRequest<{ brands: BrandDTO[] }>(GET_BRANDS, { includeInactive: true }),
  });

  const { data: prodData } = useQuery({
    queryKey: ['admin-products', search],
    queryFn: () =>
      graphqlRequest<{ products: PaginatedProductsDTO }>(GET_PRODUCTS, {
        filter: search.trim() ? { search: search.trim() } : {},
        page: 1,
        pageSize: 30,
      }),
  });

  const productForm = useForm<CreateProductInput>({
    resolver: zodResolver(createProductSchema),
    defaultValues: { isActive: true, isFeatured: false },
  });

  const categoryForm = useForm<CreateCategoryInput>({
    resolver: zodResolver(createCategorySchema),
    defaultValues: { isActive: true, sortOrder: 0 },
  });

  const brandForm = useForm<CreateBrandInput>({
    resolver: zodResolver(createBrandSchema),
    defaultValues: { isActive: true },
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-brands'] });
  };

  const createProductMutation = useMutation({
    mutationFn: (input: CreateProductInput) => graphqlRequest(CREATE_PRODUCT, { input }),
    onSuccess: () => {
      productForm.reset({ isActive: true, isFeatured: false });
      setFeedback('Product created successfully.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const toggleProductMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      graphqlRequest(UPDATE_PRODUCT, { id, input: { isActive } }),
    onSuccess: refreshAll,
    onError: (err: Error) => setFeedback(err.message),
  });

  const archiveProductMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(ARCHIVE_PRODUCT, { id }),
    onSuccess: () => {
      setFeedback('Product archived.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createCategoryMutation = useMutation({
    mutationFn: (input: CreateCategoryInput) => graphqlRequest(CREATE_CATEGORY, { input }),
    onSuccess: () => {
      categoryForm.reset({ isActive: true, sortOrder: 0 });
      setFeedback('Category created.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const archiveCategoryMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(ARCHIVE_CATEGORY, { id }),
    onSuccess: () => {
      setFeedback('Category archived.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createBrandMutation = useMutation({
    mutationFn: (input: CreateBrandInput) => graphqlRequest(CREATE_BRAND, { input }),
    onSuccess: () => {
      brandForm.reset({ isActive: true });
      setFeedback('Brand created.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const archiveBrandMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(ARCHIVE_BRAND, { id }),
    onSuccess: () => {
      setFeedback('Brand archived.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createVariantMutation = useMutation({
    mutationFn: (input: Record<string, unknown>) => graphqlRequest(CREATE_VARIANT, { input }),
    onSuccess: () => {
      setSelectedProductForVariant(null);
      setVariantName('');
      setVariantSku('');
      setVariantPrice('');
      setFeedback('Variant added.');
      refreshAll();
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-primary">Admin Catalog Management</h1>
          <p className="text-sm text-charcoal/70">
            Manage products, variants, categories, and brands.
          </p>
        </div>

        <div className="flex gap-2">
          {(['products', 'categories', 'brands'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize ${
                tab === t
                  ? 'bg-primary text-white'
                  : 'border border-secondary-dark bg-white text-charcoal hover:bg-secondary'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="mt-4 rounded-xl border border-secondary-dark bg-secondary px-4 py-3 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      {tab === 'products' && (
        <div className="mt-6 grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter products by name or SKU..."
              className="w-full rounded-xl border border-secondary-dark bg-white px-4 py-2.5 text-sm"
            />

            <div className="overflow-x-auto rounded-2xl border border-secondary-dark bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-secondary-dark bg-secondary/50 text-xs uppercase text-charcoal/70">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-secondary-dark">
                  {prodData?.products.items.map((p) => (
                    <tr key={p.id} className="hover:bg-surface">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-charcoal">{p.name}</div>
                        <div className="text-xs text-charcoal/60">
                          {p.sku} • {p.variants.length} variant(s)
                        </div>
                      </td>
                      <td className="px-4 py-3 text-charcoal/80">{p.category.name}</td>
                      <td className="px-4 py-3 font-semibold text-primary">
                        ${p.basePrice.toFixed(2)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            toggleProductMutation.mutate({ id: p.id, isActive: !p.isActive })
                          }
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            p.isActive
                              ? 'bg-primary/10 text-primary'
                              : 'bg-charcoal/10 text-charcoal/60'
                          }`}
                        >
                          {p.isActive ? (
                            <CheckCircle className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {p.isActive ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedProductForVariant(p.id)}
                          className="rounded-lg border border-secondary-dark px-2.5 py-1 text-xs font-medium hover:bg-secondary"
                        >
                          + Variant
                        </button>
                        <button
                          type="button"
                          onClick={() => archiveProductMutation.mutate(p.id)}
                          aria-label={`Archive ${p.name}`}
                          className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Archive className="inline h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedProductForVariant && (
              <div className="rounded-2xl border border-primary bg-white p-5 space-y-3">
                <h3 className="font-bold text-primary">Add Product Variant</h3>
                <div className="grid gap-3 sm:grid-cols-4">
                  <input
                    placeholder="Name (e.g. 5kg Bag)"
                    value={variantName}
                    onChange={(e) => setVariantName(e.target.value)}
                    className="rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Variant SKU"
                    value={variantSku}
                    onChange={(e) => setVariantSku(e.target.value)}
                    className="rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Price"
                    value={variantPrice}
                    onChange={(e) => setVariantPrice(e.target.value)}
                    className="rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Stock"
                    value={variantStock}
                    onChange={(e) => setVariantStock(e.target.value)}
                    className="rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      createVariantMutation.mutate({
                        productId: selectedProductForVariant,
                        name: variantName,
                        sku: variantSku,
                        price: Number(variantPrice),
                        stock: Number(variantStock),
                      })
                    }
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save Variant
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProductForVariant(null)}
                    className="rounded-xl border border-secondary-dark px-4 py-2 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={productForm.handleSubmit((vals) => createProductMutation.mutate(vals))}
            className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-4 h-fit"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold text-primary">
              <Plus className="h-5 w-5" />
              Create Product
            </h2>

            <div>
              <input
                placeholder="Product Name"
                {...productForm.register('name')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              {productForm.formState.errors.name && (
                <p className="mt-1 text-xs text-red-600">
                  {productForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <input
                placeholder="SKU (e.g. PET-DF-101)"
                {...productForm.register('sku')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              {productForm.formState.errors.sku && (
                <p className="mt-1 text-xs text-red-600">
                  {productForm.formState.errors.sku.message}
                </p>
              )}
            </div>

            <div>
              <select
                {...productForm.register('categoryId')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              >
                <option value="">Select Category</option>
                {catData?.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {productForm.formState.errors.categoryId && (
                <p className="mt-1 text-xs text-red-600">
                  {productForm.formState.errors.categoryId.message}
                </p>
              )}
            </div>

            <div>
              <select
                {...productForm.register('brandId')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              >
                <option value="">Select Brand</option>
                {brandData?.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              {productForm.formState.errors.brandId && (
                <p className="mt-1 text-xs text-red-600">
                  {productForm.formState.errors.brandId.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                placeholder="Price ($)"
                {...productForm.register('basePrice')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Discount ($)"
                {...productForm.register('discountPrice', {
                  setValueAs: (v) => (v === '' ? null : Number(v)),
                })}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>

            <div>
              <textarea
                rows={3}
                placeholder="Product description..."
                {...productForm.register('description')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              {productForm.formState.errors.description && (
                <p className="mt-1 text-xs text-red-600">
                  {productForm.formState.errors.description.message}
                </p>
              )}
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...productForm.register('isFeatured')} />
              Featured Product
            </label>

            <button
              type="submit"
              disabled={createProductMutation.isPending}
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white hover:bg-primary-light"
            >
              {createProductMutation.isPending ? 'Saving...' : 'Create Product'}
            </button>
          </form>
        </div>
      )}

      {tab === 'categories' && (
        <div className="mt-6 grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-secondary-dark bg-white divide-y divide-secondary-dark">
            {catData?.categories.map((c) => (
              <div key={c.id} className="flex items-center justify-between p-4">
                <div>
                  <h3 className="font-semibold text-charcoal">{c.name}</h3>
                  <p className="text-xs text-charcoal/60">
                    /{c.slug} • {c.productCount} active products
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => archiveCategoryMutation.mutate(c.id)}
                  className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  Archive
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={categoryForm.handleSubmit((vals) => createCategoryMutation.mutate(vals))}
            className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-4 h-fit"
          >
            <h2 className="font-bold text-primary">Create Category</h2>
            <input
              placeholder="Category Name"
              {...categoryForm.register('name')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Description"
              {...categoryForm.register('description')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
            >
              Create Category
            </button>
          </form>
        </div>
      )}

      {tab === 'brands' && (
        <div className="mt-6 grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-secondary-dark bg-white divide-y divide-secondary-dark">
            {brandData?.brands.map((b) => (
              <div key={b.id} className="flex items-center justify-between p-4">
                <div>
                  <h3 className="font-semibold text-charcoal">{b.name}</h3>
                  <p className="text-xs text-charcoal/60">
                    /{b.slug} • {b.productCount} active products
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => archiveBrandMutation.mutate(b.id)}
                  className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  Archive
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={brandForm.handleSubmit((vals) => createBrandMutation.mutate(vals))}
            className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-4 h-fit"
          >
            <h2 className="font-bold text-primary">Create Brand</h2>
            <input
              placeholder="Brand Name"
              {...brandForm.register('name')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Description"
              {...brandForm.register('description')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
            >
              Create Brand
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
export default AdminCatalogPage;
