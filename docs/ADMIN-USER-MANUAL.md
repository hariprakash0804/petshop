# PetShop 2.0 — Admin User Manual

Access `/admin` with an account holding `ADMIN` or `SUPER_ADMIN` role and the required granular permissions (`AdminLayout.tsx`).

| Route | Permission | Capabilities |
| :--- | :--- | :--- |
| `/admin` | `ANALYTICS_READ` | Revenue, orders, customers, sellers, low-stock & welfare KPIs, Recharts trends |
| `/admin/customers` | `USER_MANAGE` | Search/filter customers, view orders/addresses, suspend/reactivate accounts |
| `/admin/marketplace` | `SELLER_MANAGE` | Review seller applications/documents, approve/reject/suspend sellers, moderate live pets |
| `/admin/products` | `PRODUCT_MANAGE` | Manage products, variants, images, categories, brands, and seller product approvals |
| `/admin/orders` | `ORDER_MANAGE` | Manage product orders, status transitions, returns, refunds, and coupons |
| `/admin/inventory` | `INVENTORY_MANAGE` | Stock levels, low-stock alerts, manual stock adjustments (logged) |
| `/admin/financial` | `PAYOUT_MANAGE` | Commissions, payout eligibility, payout release, financial summary |
| `/admin/promotions` | `COUPON_MANAGE` | Promotional banners, scheduling, impressions & click stats |
| `/admin/support` | `USER_MANAGE` | Assign support tickets, reply, add internal notes, resolve/close |
| `/admin/reviews` | `REVIEW_MANAGE` | Approve/reject customer reviews and handle reports |
| `/admin/reports` | `ANALYTICS_READ` | Download formula-safe CSV exports |
| `/admin/audit-logs` | `AUDIT_LOG_READ` | Inspect append-only security & administrative audit trail |
| `/admin/operations` | `AUDIT_LOG_READ` (`ROLE_MANAGE` for resolve/sweep) | Live API/DB health, `p50`/`p95`/`p99` metrics, operational alerts, email recovery sweep |
| `/admin/tax` | `ROLE_MANAGE` | GST tax categories, HSN/SAC codes, immutable versioned GST rules (CA review required) |
| `/admin/shipping-zones` | `ROLE_MANAGE` | Indian PIN-code zones, fees, weight/handling charges, COD rules, PIN conflict detector |
| `/admin/settings` | `ROLE_MANAGE` | Platform regional, currency (`INR`), GSTIN, and invoice prefix settings |
