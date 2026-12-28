# PetShop 2.0 — Admin Dashboard & RBAC

## Role & Permission Separation
- **Super Admin**: Full platform access including `role:manage` and `PlatformSetting` updates.
- **Admin / Marketplace Admin**: Sidebar navigation and backend GraphQL resolvers are gated by granular permissions (`analytics:read`, `user:manage`, `seller:manage`, `product:manage`, `pet_listing:moderate`, `welfare_report:review`, `order:manage`, `inventory:manage`, `payout:manage`, `review:manage`, `audit_log:read`).

## Admin Console Routes (`/admin`)
- `/admin` — Analytics Overview (11 KPI cards + Recharts Area/Bar/Pie charts, 60s polling)
- `/admin/customers` — Customer search, status filter, suspend (revokes refresh tokens) & reactivate
- `/admin/marketplace` — Seller verification (`canSellProducts` / `canSellLivePets`), pet listing moderation
- `/admin/products` — Catalog CRUD, variants, categories, brands
- `/admin/orders` — Order management, returns, coupons, inventory transactions
- `/admin/inventory` — Stock adjustments + `LowStockAlert` acknowledgement
- `/admin/financial` — Financial summary, commissions, and payout releases
- `/admin/reviews` — Review moderation
- `/admin/reports` — 10 CSV report exports
- `/admin/audit-logs` — Append-only audit log viewer
- `/admin/settings` — Platform configuration
