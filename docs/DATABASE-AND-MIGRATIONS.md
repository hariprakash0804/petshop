# PetShop 2.0 — Database & Migrations Architecture

## 1. PostgreSQL & Prisma Configuration
- **Engine:** PostgreSQL 16 (`apps/api/prisma/schema.prisma`, Prisma `6.19.3`).
- **Connection Split:**
  - `url = env("DATABASE_URL")`: Neon PgBouncer pooled URL (`?sslmode=require&pgbouncer=true&connection_limit=10&pool_timeout=15&connect_timeout=10`) for runtime Express/Apollo queries.
  - `directUrl = env("DIRECT_URL")`: Neon direct TLS URL (`?sslmode=require`) for `prisma migrate deploy`.

## 2. Core Domain Models
- **Auth & RBAC:** `User`, `Role`, `Permission`, `UserRole`, `RolePermission`, `RefreshToken`, `PasswordResetToken`, `EmailVerificationToken`, `AuditLog`.
- **Catalog & Shopping:** `Category`, `Brand`, `Product`, `ProductImage`, `ProductVariant`, `Inventory`, `InventoryTransaction`, `Cart`, `CartItem`, `Wishlist`, `WishlistItem`, `Address`.
- **Orders & Payments:** `Order`, `OrderItem`, `OrderStatusHistory`, `ReturnRequest`, `Payment`, `PaymentTransaction`, `PaymentWebhookEvent`, `Coupon`, `CouponUsage`.
- **India Business:** `TaxCategory`, `TaxRule`, `InvoiceSequence`, `Invoice`, `ShippingZone`, `PrivacyConsentRecord`, `DataExportRequest`, `AccountDeletionRequest`, `CompliancePolicyVersion`.
- **Marketplace & Live Pets:** `SellerProfile`, `SellerDocument`, `SellerVerification`, `SellerPayoutAccount`, `SellerOrder`, `SellerOrderItem`, `SellerCommission`, `Payout`, `LivePetListing`, `PetHealthRecord`, `PetVaccinationRecord`, `PetEnquiry`, `PetPurchaseRequest`, `PetHandover`, `PetOwnershipRecord`, `PetListingModeration`, `PetWelfareReport`, `SellerReview`.
- **Engagement & Monitoring:** `Review`, `ReviewReport`, `Notification`, `NotificationPreference`, `NotificationDelivery`, `EmailWebhookEvent`, `Conversation`, `ConversationParticipant`, `Message`, `SupportTicket`, `SupportTicketMessage`, `SupportTicketAssignment`, `PromotionalBanner`, `BannerAnalyticsEvent`, `OperationalAlert`, `OperationalEvent`, `PlatformSetting`.

## 3. Applied Migration Sequence (12 Migrations)
1. `20261228110651_init`
2. `20261228110951_add_catalog_fields`
3. `20261228112255_add_customer_shopping_fields`
4. `20261228113400_add_phase5_checkout_order_fields`
5. `20261228114500_add_marketplace_and_live_pets`
6. `20261228121000_add_phase6_admin_dashboard`
7. `20261228122500_add_phase7_engagement`
8. `20261229103500_add_phase9_6_razorpay_payments`
9. `20261229105000_add_phase9_7_resend_email`
10. `20261229110500_add_phase9_8_india_business_config`
11. `20261229112000_add_phase9_9_monitoring_alerts`
12. `20261229112500_add_delivery_lease`

## 4. Safe Migration & Backup Rules
- **Staging/Production:** Always run `npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma` over `DIRECT_URL`, then verify with `npx prisma migrate status`.
- **Never** edit applied migrations, never run `prisma migrate reset` or `prisma db push` in staging/production, and never run `db:seed` in production.
- See [DATABASE-BACKUP-RECOVERY.md](file:///d:/petshop/docs/DATABASE-BACKUP-RECOVERY.md) for Neon PITR branch recovery and `pg_dump`/`pg_restore` commands.
