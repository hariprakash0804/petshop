# PetShop 2.0 — Local-to-R2 Storage Migration Guide

## 1. Safe Migration Procedure

1. Keep existing local files in `apps/api/uploads/` intact until R2 upload verification succeeds.
2. Once `R2_*` credentials are configured, upload existing files from `apps/api/uploads/<folder>/<file>` to `R2_PUBLIC_BUCKET` preserving `<folder>/<file>` keys.
3. Update `ProductImage.url`, `PetListing` image URLs, and `PromotionalBanner` URLs from `/uploads/<folder>/<file>` to `https://media.petshop.in/<folder>/<file>` inside a database transaction.
4. Verify HTTP `200` on representative migrated URLs before retiring local disk files.

## 2. Orphaned-Object Cleanup & Retention

- Periodically compare `R2_PUBLIC_BUCKET` object keys against `ProductImage.url`, `PetImage.url`, `Brand.logoUrl`, `Category.imageUrl`, and `PromotionalBanner.imageUrl` before pruning unreferenced objects older than 7 days.
- Retain `R2_PRIVATE_BUCKET` seller/veterinary compliance records according to regulatory audit retention requirements.
