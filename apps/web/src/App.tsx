import { lazy, Suspense, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ShopLayout } from './components/layout/ShopLayout';
import { AdminLayout } from './components/layout/AdminLayout';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthUserState, useAuthStore } from './stores/authStore';
import { graphqlRequest } from './services/graphqlClient';

const HomePage = lazy(() => import('./pages/shop/HomePage'));
const ProductListPage = lazy(() => import('./pages/products/ProductListPage'));
const ProductDetailPage = lazy(() => import('./pages/products/ProductDetailPage'));
const CartPage = lazy(() => import('./pages/cart/CartPage'));
const CheckoutPage = lazy(() => import('./pages/checkout/CheckoutPage'));
const OrderConfirmationPage = lazy(() => import('./pages/checkout/OrderConfirmationPage'));
const OrderDetailPage = lazy(() => import('./pages/account/OrderDetailPage'));
const WishlistPage = lazy(() => import('./pages/account/WishlistPage'));
const AccountPage = lazy(() => import('./pages/account/AccountPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminCustomersPage = lazy(() => import('./pages/admin/AdminCustomersPage'));
const AdminInventoryPage = lazy(() => import('./pages/admin/AdminInventoryPage'));
const AdminFinancialPage = lazy(() => import('./pages/admin/AdminFinancialPage'));
const AdminCatalogPage = lazy(() => import('./pages/admin/AdminCatalogPage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminMarketplacePage = lazy(() => import('./pages/admin/AdminMarketplacePage'));
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminReportsPage })),
);
const AdminAuditLogsPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminAuditLogsPage })),
);
const AdminReviewsPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminReviewsPage })),
);
const AdminSettingsPage = lazy(() =>
  import('./pages/admin/AdminOperationsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const AdminTaxPage = lazy(() =>
  import('./pages/admin/AdminTaxAndShippingPage').then((m) => ({ default: m.AdminTaxPage })),
);
const AdminShippingZonesPage = lazy(() =>
  import('./pages/admin/AdminTaxAndShippingPage').then((m) => ({
    default: m.AdminShippingZonesPage,
  })),
);
const AdminOperationsMonitorPage = lazy(() =>
  import('./pages/admin/AdminOperationsMonitorPage').then((m) => ({
    default: m.AdminOperationsMonitorPage,
  })),
);
const AdminPromotionsPage = lazy(() =>
  import('./pages/admin/AdminPromotionsAndSupportPage').then((m) => ({
    default: m.AdminPromotionsPage,
  })),
);
const AdminSupportPage = lazy(() =>
  import('./pages/admin/AdminPromotionsAndSupportPage').then((m) => ({
    default: m.AdminSupportPage,
  })),
);
const MessagingPage = lazy(() =>
  import('./pages/engagement/EngagementPages').then((m) => ({ default: m.MessagingPage })),
);
const SupportPage = lazy(() =>
  import('./pages/engagement/EngagementPages').then((m) => ({ default: m.SupportPage })),
);
const NotificationSettingsPage = lazy(() =>
  import('./pages/engagement/EngagementPages').then((m) => ({
    default: m.NotificationSettingsPage,
  })),
);
const PetMarketplacePage = lazy(() => import('./pages/pets/PetMarketplacePage'));
const PetDetailPage = lazy(() => import('./pages/pets/PetDetailPage'));
const SellerRegisterPage = lazy(() => import('./pages/seller/SellerRegisterPage'));
const SellerDashboardPage = lazy(() => import('./pages/seller/SellerDashboardPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
    },
  },
});

function AuthGuard({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.accessToken);
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  if (isBootstrapping) {
    return <PageLoader />;
  }
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AdminGuard({ children }: { children: React.ReactNode }) {
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const isBootstrapping = useAuthStore((s) => s.isBootstrapping);
  if (isBootstrapping) {
    return <PageLoader />;
  }
  if (!isAdmin) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PageLoader() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="h-64 animate-pulse rounded-2xl bg-secondary" />
    </div>
  );
}

let bootstrapPromise: Promise<void> | null = null;

export function App() {
  useEffect(() => {
    const state = useAuthStore.getState();
    if (state.accessToken) {
      state.setBootstrapped();
      return;
    }

    if (!bootstrapPromise) {
      bootstrapPromise = graphqlRequest<{
        refreshToken: { accessToken: string; user: AuthUserState };
      }>(
        `mutation BootstrapRefresh {
          refreshToken {
            accessToken
            user {
              id
              email
              firstName
              lastName
              roles
              permissions
            }
          }
        }`,
      )
        .then((res) => {
          if (res.refreshToken?.accessToken) {
            useAuthStore.getState().setSession(res.refreshToken.accessToken, res.refreshToken.user);
          }
        })
        .catch(() => {
          // No active refresh session cookie; proceed as guest
        })
        .finally(() => {
          useAuthStore.getState().setBootstrapped();
        });
    }
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route element={<ShopLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/products" element={<ProductListPage />} />
              <Route path="/categories/:categorySlug" element={<ProductListPage />} />
              <Route path="/brands/:brandSlug" element={<ProductListPage />} />
              <Route path="/search" element={<ProductListPage />} />
              <Route path="/products/:slug" element={<ProductDetailPage />} />
              <Route path="/pets" element={<PetMarketplacePage />} />
              <Route path="/pets/dogs" element={<PetMarketplacePage defaultSpecies="DOG" />} />
              <Route path="/pets/cats" element={<PetMarketplacePage defaultSpecies="CAT" />} />
              <Route path="/pets/birds" element={<PetMarketplacePage defaultSpecies="BIRD" />} />
              <Route path="/pets/fish" element={<PetMarketplacePage defaultSpecies="FISH" />} />
              <Route path="/pets/:slug" element={<PetDetailPage />} />
              <Route
                path="/seller"
                element={
                  <AuthGuard>
                    <SellerDashboardPage />
                  </AuthGuard>
                }
              />
              <Route
                path="/seller/register"
                element={
                  <AuthGuard>
                    <SellerRegisterPage />
                  </AuthGuard>
                }
              />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route
                path="/checkout"
                element={
                  <AuthGuard>
                    <CheckoutPage />
                  </AuthGuard>
                }
              />
              <Route
                path="/orders/:orderId/confirmation"
                element={
                  <AuthGuard>
                    <OrderConfirmationPage />
                  </AuthGuard>
                }
              />
              <Route
                path="/orders/:orderId"
                element={
                  <AuthGuard>
                    <OrderDetailPage />
                  </AuthGuard>
                }
              />
              <Route
                path="/account"
                element={
                  <AuthGuard>
                    <AccountPage />
                  </AuthGuard>
                }
              />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/support" element={<AuthGuard><SupportPage /></AuthGuard>} />
              <Route path="/messages" element={<AuthGuard><MessagingPage /></AuthGuard>} />
              <Route path="/notifications/settings" element={<AuthGuard><NotificationSettingsPage /></AuthGuard>} />
            </Route>

            <Route
              path="/admin"
              element={
                <AdminGuard>
                  <AdminLayout />
                </AdminGuard>
              }
            >
              <Route index element={<AdminDashboardPage />} />
              <Route path="customers" element={<AdminCustomersPage />} />
              <Route path="products" element={<AdminCatalogPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="marketplace" element={<AdminMarketplacePage />} />
              <Route path="inventory" element={<AdminInventoryPage />} />
              <Route path="financial" element={<AdminFinancialPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="audit-logs" element={<AdminAuditLogsPage />} />
              <Route path="reviews" element={<AdminReviewsPage />} />
              <Route path="promotions" element={<AdminPromotionsPage />} />
              <Route path="support" element={<AdminSupportPage />} />
              <Route path="tax" element={<AdminTaxPage />} />
              <Route path="shipping-zones" element={<AdminShippingZonesPage />} />
              <Route path="operations" element={<AdminOperationsMonitorPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
    </ErrorBoundary>
  );
}
export default App;
