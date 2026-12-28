# PetShop 2.0 — Analytics & Performance

## PostgreSQL Aggregations
All dashboard KPIs and time-series charts (`AnalyticsService`) are computed directly in PostgreSQL using Prisma `aggregate` / `groupBy` and `DATE_TRUNC` SQL queries (`DAY`, `WEEK`, `MONTH`, `YEAR`), avoiding full-table memory loads.

## Caching & Freshness
- `AnalyticsService` caches overview aggregations for 15 seconds (`SimpleTtlCache`) and invalidates immediately on customer, product, or inventory mutations.
- The frontend `AdminDashboardPage` uses TanStack Query with `refetchInterval: 60_000` (60-second polling) plus a manual Refresh button.
- Product revenue, platform commissions, and seller net earnings are tracked in distinct fields so seller and platform revenue are never double-counted.
