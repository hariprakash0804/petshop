import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { HomePage } from '../pages/shop/HomePage';
import { useWishlistStore } from '../stores/wishlistStore';

describe('HomePage & Guest Wishlist', () => {
  it('renders key PetShop 2.0 storefront sections', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Wholesome Nutrition & Gear/i)).toBeInTheDocument();
    expect(screen.getByText(/Shop by Pet Category/i)).toBeInTheDocument();
    expect(screen.getByText(/Best-Selling Essentials/i)).toBeInTheDocument();
    expect(screen.getByText(/New Arrivals/i)).toBeInTheDocument();
    expect(screen.getByText(/Happy Pet Parents/i)).toBeInTheDocument();
  });

  it('persists guest wishlist toggles in store', () => {
    useWishlistStore.getState().clearGuestIds();
    useWishlistStore.getState().toggleGuestId('prod-xyz');
    expect(useWishlistStore.getState().guestIds).toEqual(['prod-xyz']);
    useWishlistStore.getState().toggleGuestId('prod-xyz');
    expect(useWishlistStore.getState().guestIds).toEqual([]);
  });
});
