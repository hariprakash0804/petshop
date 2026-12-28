# PetShop 2.0 — Audit Logging

Every security-relevant and administrative action writes an append-only row to `AuditLog` (`actorId`, `action`, `entityType`, `entityId`, `metadata`, `createdAt`):
- Customer suspension / reactivation (`CUSTOMER_SUSPENDED`, `CUSTOMER_REACTIVATED`)
- Seller verification & suspension (`SELLER_VERIFIED`, `SELLER_SUSPENDED`)
- Product & pet listing moderation (`PRODUCT_MODERATED`, `PET_HANDOVER_CONFIRMED`)
- Inventory adjustments (`INVENTORY_ADJUSTED`)
- Financial operations (`COMMISSION_RATE_UPDATED`, `SELLER_PAYOUT_RELEASED`)
- Platform settings changes (`PLATFORM_SETTINGS_UPDATED`)

Access to `adminAuditLogs` requires `audit_log:read`.
