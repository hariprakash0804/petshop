# PetShop 2.0 — Database Schema

The database is modeled in PostgreSQL using Prisma ORM (`apps/api/prisma/schema.prisma`).

## Design Principles
- **UUID Primary Keys** (`@db.Uuid`) across all entities.
- **Monetary Precision**: All prices, totals, and discounts use `Decimal(10, 2)`.
- **Soft Deletion**: `deletedAt` on `User`, `Category`, `Brand`, `Product`, and `Coupon`.
- **Auditability**: `createdAt` / `updatedAt` timestamps on entities, `InventoryTransaction` for stock ledger, `OrderStatusHistory` for order transitions, and `AuditLog` for security/admin events.

## Entity Groups
1. **Identity & RBAC**: `User`, `Role`, `Permission`, `UserRole`, `RolePermission`, `RefreshToken`, `PasswordResetToken`, `EmailVerificationToken`, `AuditLog`
2. **Customer**: `Address`, `Notification`
3. **Catalog & Inventory**: `Category`, `Brand`, `Product`, `ProductImage`, `ProductVariant`, `Inventory`, `InventoryTransaction`
4. **Shopping**: `Cart`, `CartItem`, `Wishlist`, `WishlistItem`
5. **Orders & Payments**: `Order`, `OrderItem`, `OrderStatusHistory`, `Payment`, `Coupon`, `CouponUsage`, `ReturnRequest`
6. **Engagement**: `Review`, `PromotionalBanner`

## Migration & Seed Commands
```bash
npm run db:generate --workspace=@petshop/api
npm run db:migrate --workspace=@petshop/api
npm run db:seed --workspace=@petshop/api
```
