import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Store,
  Package,
  HeartHandshake,
  ShoppingCart,
  Boxes,
  DollarSign,
  FileSpreadsheet,
  ScrollText,
  Settings,
  Star,
  Menu,
  ArrowLeft,
  Percent,
  Truck,
  Activity,
} from 'lucide-react';
import { PermissionKey, RoleName } from '@petshop/shared';
import { useAuthStore } from '../../stores/authStore';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionKey;
}

const ADMIN_NAV: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, permission: PermissionKey.ANALYTICS_READ },
  { to: '/admin/customers', label: 'Customers', icon: Users, permission: PermissionKey.USER_MANAGE },
  { to: '/admin/marketplace', label: 'Sellers & Pets', icon: Store, permission: PermissionKey.SELLER_MANAGE },
  { to: '/admin/products', label: 'Products & Catalog', icon: Package, permission: PermissionKey.PRODUCT_MANAGE },
  { to: '/admin/orders', label: 'Orders & Coupons', icon: ShoppingCart, permission: PermissionKey.ORDER_MANAGE },
  { to: '/admin/inventory', label: 'Inventory & Alerts', icon: Boxes, permission: PermissionKey.INVENTORY_MANAGE },
  { to: '/admin/financial', label: 'Finance & Payouts', icon: DollarSign, permission: PermissionKey.PAYOUT_MANAGE },
  { to: '/admin/promotions', label: 'Promotions', icon: Star, permission: PermissionKey.COUPON_MANAGE },
  { to: '/admin/support', label: 'Support Tickets', icon: HeartHandshake, permission: PermissionKey.USER_MANAGE },
  { to: '/admin/reviews', label: 'Reviews', icon: Star, permission: PermissionKey.REVIEW_MANAGE },
  { to: '/admin/reports', label: 'Reports & CSV', icon: FileSpreadsheet, permission: PermissionKey.ANALYTICS_READ },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText, permission: PermissionKey.AUDIT_LOG_READ },
  { to: '/admin/operations', label: 'Operations', icon: Activity, permission: PermissionKey.AUDIT_LOG_READ },
  { to: '/admin/tax', label: 'GST & Tax', icon: Percent, permission: PermissionKey.ROLE_MANAGE },
  { to: '/admin/shipping-zones', label: 'Shipping Zones', icon: Truck, permission: PermissionKey.ROLE_MANAGE },
  { to: '/admin/settings', label: 'Settings', icon: Settings, permission: PermissionKey.ROLE_MANAGE },
];

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const isSuperAdmin = user?.roles.includes(RoleName.SUPER_ADMIN) ?? false;

  const visibleNav = ADMIN_NAV.filter((item) => {
    if (!item.permission || isSuperAdmin) return true;
    return user?.permissions.includes(item.permission) ?? false;
  });

  return (
    <div className="flex min-h-screen bg-surface text-charcoal">
      <aside
        className={`border-r border-secondary-dark bg-primary text-secondary transition-all ${
          collapsed ? 'w-16' : 'w-64'
        } shrink-0 flex flex-col`}
      >
        <div className="flex items-center justify-between border-b border-primary-light px-4 py-4">
          {!collapsed && (
            <span className="flex items-center gap-2 font-bold text-white">
              <HeartHandshake className="h-5 w-5 text-accent" />
              PetShop Admin
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle admin sidebar"
            className="rounded-lg p-1.5 text-secondary hover:bg-primary-light"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? 'bg-accent text-white' : 'text-secondary/90 hover:bg-primary-light'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-primary-light p-3">
          <Link
            to="/"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-secondary/80 hover:bg-primary-light"
          >
            <ArrowLeft className="h-4 w-4" />
            {!collapsed && <span>Back to Storefront</span>}
          </Link>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-secondary-dark bg-white px-6 py-3.5">
          <div className="text-xs font-medium text-charcoal/70">
            Admin Console <span className="mx-1">/</span>
            <span className="font-semibold text-primary">{location.pathname}</span>
          </div>
          <div className="text-xs font-semibold text-primary">
            {user?.firstName} {user?.lastName} ({user?.roles.join(', ')})
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
