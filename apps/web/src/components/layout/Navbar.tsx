import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  PawPrint,
  Search,
  ShoppingBag,
  Heart,
  User,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { SEARCH_PRODUCTS } from '../../graphql/catalog';
import { LOGOUT_MUTATION } from '../../graphql/auth';
import { useAuthStore } from '../../stores/authStore';
import { useCartStore } from '../../stores/cartStore';
import { useWishlistStore } from '../../stores/wishlistStore';
import { NotificationBell } from '../notifications/NotificationBell';

interface SearchResponse {
  searchProducts: {
    products: Array<{ id: string; name: string; slug: string; basePrice: number }>;
    categories: Array<{ id: string; name: string; slug: string }>;
    brands: Array<{ id: string; name: string; slug: string }>;
  };
}

export function Navbar() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = Boolean(useAuthStore((s) => s.accessToken));
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const clearSession = useAuthStore((s) => s.clearSession);

  const cartCount = useCartStore((s) => s.totalCount());
  const openDrawer = useCartStore((s) => s.openDrawer);
  const wishlistCount = useWishlistStore((s) => s.count(isAuthenticated));

  const { data: suggestions } = useQuery({
    queryKey: ['search-suggestions', searchTerm],
    queryFn: () => graphqlRequest<SearchResponse>(SEARCH_PRODUCTS, { query: searchTerm, limit: 5 }),
    enabled: searchTerm.trim().length >= 2,
  });

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    const trimmed = searchTerm.trim();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  const handleLogout = async () => {
    try {
      await graphqlRequest(LOGOUT_MUTATION);
    } finally {
      clearSession();
      navigate('/');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-secondary-dark bg-white/95 backdrop-blur">
      <div className="bg-primary px-4 py-1.5 text-center text-xs font-medium text-secondary">
        Free shipping on orders over $49 • Vet-approved nutrition &amp; everyday pet essentials
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2 text-primary font-bold text-xl shrink-0">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white">
            <PawPrint className="h-5 w-5" />
          </span>
          <span>PetShop 2.0</span>
        </Link>

        <div className="relative hidden flex-1 max-w-md md:block">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal/50" />
            <input
              type="search"
              value={searchTerm}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Search food, toys, brands..."
              aria-label="Search products"
              className="w-full rounded-xl border border-secondary-dark bg-surface py-2 pl-9 pr-4 text-sm focus:border-primary focus:outline-none"
            />
          </form>

          {showSuggestions && suggestions && searchTerm.trim().length >= 2 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 rounded-2xl border border-secondary-dark bg-white p-3 shadow-lg z-50">
              {suggestions.searchProducts.products.length === 0 &&
              suggestions.searchProducts.categories.length === 0 ? (
                <p className="text-xs text-charcoal/60 p-2">No matching products found.</p>
              ) : (
                <div className="space-y-2">
                  {suggestions.searchProducts.products.map((p) => (
                    <Link
                      key={p.id}
                      to={`/products/${p.slug}`}
                      className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm hover:bg-secondary"
                    >
                      <span className="font-medium text-charcoal">{p.name}</span>
                      <span className="text-xs font-semibold text-primary">
                        ${p.basePrice.toFixed(2)}
                      </span>
                    </Link>
                  ))}
                  {suggestions.searchProducts.categories.map((c) => (
                    <Link
                      key={c.id}
                      to={`/categories/${c.slug}`}
                      className="block rounded-lg px-2.5 py-1 text-xs font-medium text-accent hover:bg-secondary"
                    >
                      Category: {c.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <nav className="hidden items-center gap-4 text-sm font-medium md:flex">
          <Link to="/products" className="text-charcoal hover:text-primary">
            Shop All
          </Link>
          <Link to="/pets" className="font-semibold text-accent hover:text-accent-hover">
            Live Pets
          </Link>
          <Link to="/seller" className="text-charcoal hover:text-primary">
            Sell
          </Link>

          <Link to="/support" className="text-charcoal hover:text-primary">
            Support
          </Link>

          <NotificationBell />

          <Link
            to="/wishlist"
            aria-label="Wishlist"
            className="relative inline-flex items-center gap-1 rounded-xl border border-secondary-dark px-2.5 py-1.5 text-xs font-semibold text-charcoal hover:bg-secondary"
          >
            <Heart className="h-4 w-4 text-accent" />
            <span>{wishlistCount}</span>
          </Link>

          <button
            type="button"
            onClick={openDrawer}
            aria-label="Open shopping cart"
            className="inline-flex items-center gap-1.5 rounded-xl border border-secondary-dark px-3 py-1.5 text-xs font-semibold text-primary hover:bg-secondary"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>{cartCount}</span>
          </button>

          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-secondary-dark"
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Console
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-3">
              <Link
                to="/account"
                className="inline-flex items-center gap-1 text-charcoal hover:text-primary"
              >
                <User className="h-4 w-4" />
                <span>{user.firstName}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Logout"
                className="text-charcoal/70 hover:text-primary"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-light"
            >
              Sign In
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={openDrawer}
            aria-label="Open cart"
            className="inline-flex items-center gap-1 rounded-lg border border-secondary-dark px-2.5 py-1.5 text-xs font-semibold text-primary"
          >
            <ShoppingBag className="h-4 w-4" />
            {cartCount}
          </button>
          <button
            type="button"
            className="rounded-lg p-2 text-charcoal hover:bg-secondary"
            aria-label="Toggle navigation"
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-secondary-dark bg-white px-4 py-3 space-y-3 md:hidden">
          <form onSubmit={handleSearchSubmit}>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </form>
          <div className="flex flex-col gap-2 text-sm font-medium">
            <Link to="/products" onClick={() => setMobileOpen(false)}>Shop All Products</Link>
            <Link to="/wishlist" onClick={() => setMobileOpen(false)}>Wishlist ({wishlistCount})</Link>
            <Link to="/cart" onClick={() => setMobileOpen(false)}>Full Cart</Link>
            {user ? (
              <Link to="/account" onClick={() => setMobileOpen(false)}>My Account</Link>
            ) : (
              <Link to="/login" onClick={() => setMobileOpen(false)} className="text-primary font-semibold">
                Sign In
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
