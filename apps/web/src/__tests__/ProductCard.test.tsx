import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProductCard } from '../components/products/ProductCard';
import { ProductDTO } from '../types/catalog';
import { useWishlistStore } from '../stores/wishlistStore';

const sampleProduct: ProductDTO = {
  id: 'prod-1',
  name: 'Meadow Lamb & Rice Dog Kibble',
  slug: 'meadow-lamb-rice-dog-kibble',
  sku: 'PF-DF-001',
  description: 'Wholesome dog nutrition.',
  categoryId: 'cat-1',
  brandId: 'brand-1',
  basePrice: 44.99,
  discountPrice: 39.99,
  isFeatured: true,
  isActive: true,
  ratingAvg: 4.8,
  reviewCount: 12,
  soldCount: 40,
  inStock: true,
  category: {
    id: 'cat-1',
    name: 'Dog Food',
    slug: 'dog-food',
    sortOrder: 1,
    isActive: true,
    productCount: 5,
  },
  brand: {
    id: 'brand-1',
    name: 'Paws & Fields',
    slug: 'paws-and-fields',
    isActive: true,
    productCount: 3,
  },
  images: [],
  variants: [
    {
      id: 'var-1',
      productId: 'prod-1',
      sku: 'PF-DF-001-V1',
      name: '5 kg Bag',
      price: 44.99,
      discountPrice: 39.99,
      stock: 20,
      lowStockThreshold: 5,
      isActive: true,
    },
  ],
};

describe('ProductCard', () => {
  it('displays product details, triggers quick view, and toggles guest wishlist', () => {
    const queryClient = new QueryClient();
    const onQuickView = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ProductCard product={sampleProduct} onQuickView={onQuickView} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Meadow Lamb & Rice Dog Kibble')).toBeInTheDocument();
    expect(screen.getByText('$39.99')).toBeInTheDocument();
    expect(screen.getByText('Sale')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Quick view/i }));
    expect(onQuickView).toHaveBeenCalledWith(sampleProduct);

    fireEvent.click(screen.getByRole('button', { name: /wishlist/i }));
    expect(useWishlistStore.getState().guestIds).toContain('prod-1');
  });
});
