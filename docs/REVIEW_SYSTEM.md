# PetShop 2.0 — Product Reviews & Ratings

- `ReviewService` checks `OrderItem`s on `DELIVERED` orders to set `isVerifiedPurchase`.
- Enforces 1 review per `(productId, userId)` (`CONFLICT` on duplicates).
- Recalculates `Product.ratingAvg` and `Product.reviewCount` in PostgreSQL inside every create, update, delete, and moderation transaction.
- Supports `reportReview` (`ReviewReport`) and admin moderation with `moderationReason` & `AuditLog`.
