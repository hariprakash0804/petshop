# PetShop 2.0 — Seller Business & Tax Verification

## 1. Schema Extensions (`SellerProfile`)
- Added `entityType`, `legalBusinessName`, `tradeName`, `gstin`, `panRef`, `panVerificationStatus`, `bankVerificationStatus`, and `taxVerificationStatus`.
- Verification documents remain isolated in private R2 storage (`private://seller-docs/...`), never exposed publicly, and document upload is strictly separated from admin verification status approval.

## 2. External Integration & Legal Dependencies
- GSTIN/PAN/bank verification statuses are admin-reviewed until an authorized KYC/verification API is integrated. Confirm seller GST registration thresholds and marketplace TCS compliance with tax counsel.
