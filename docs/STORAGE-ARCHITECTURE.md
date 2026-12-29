# PetShop 2.0 — Object Storage Architecture (Cloudflare R2)

## 1. Storage Provider Abstraction

All media and document operations use `ImageStorageProvider` in [storage.service.ts](file:///d:/petshop/apps/api/src/modules/storage/storage.service.ts):
- `LocalDiskStorageProvider` (`STORAGE_PROVIDER=local`, default for development & tests)
- `CloudflareR2StorageProvider` (`STORAGE_PROVIDER=r2`, production/staging via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`)

## 2. Public vs Private Bucket Separation

| Bucket / Namespace | Contents | Access Model | Cache-Control |
| :--- | :--- | :--- | :--- |
| **`R2_PUBLIC_BUCKET`** (`petshop-public-media`) | Product images, pet listing photos, brand/category assets, banners | Public read via CDN (`R2_PUBLIC_BASE_URL`); authenticated & permission-checked backend upload | `public, max-age=31536000, immutable` |
| **`R2_PRIVATE_BUCKET`** (`petshop-private-docs`) | Seller KYC documents, breeder/shop certificates, veterinary certificates | **Private** (no public access); accessed only via time-limited signed URLs (`300s`) after RBAC/ownership check & `AuditLog` | `private, no-store` |

## 3. Validation & Security Controls

- **Public Images:** JPEG, PNG, and WebP only (`<= 5 MB`), validated by MIME type, file extension consistency, and magic-byte signature (`hasValidImageSignature`). Rejects SVG, HTML, executables, and empty/spoofed files.
- **Private Seller Documents:** JPEG, PNG, WebP, and PDF (`%PDF-` signature), stored with `private://` logical references.
- **Randomised Object Keys:** `${folder}/${Date.now()}-${randomBytes(12).toString('hex')}${ext}` — original client filenames are never used as object keys.
- **Reference-Safe Deletion:** `DELETE /api/uploads/objects` checks `ProductImage` references before deleting and handles missing objects idempotently.
