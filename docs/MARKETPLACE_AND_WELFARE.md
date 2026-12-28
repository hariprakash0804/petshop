# PetShop 2.0 — Multi-Vendor Marketplace & Live Pet Compliance

## Dual Commerce Separation
PetShop 2.0 strictly separates:
1. **Pet Supplies (`Product` → `Cart` → `Order`)**: Standard e-commerce with shipping, coupons, and multi-vendor `SellerOrder` / `SellerCommission` attribution.
2. **Regulated Live Pets (`LivePetListing` → `PetEnquiry` / `PetPurchaseRequest` → `PetHandover` → `PetOwnershipRecord`)**: Never added to the product cart and never shipped via ordinary parcel delivery.

## Seller Onboarding & Credential Expiry
- Sellers register via `registerSeller` with business & registration certificates (including Tamil Nadu Animal Welfare Board / TNAWB credentials where applicable) and accept a mandatory welfare declaration.
- Admin verification (`verifySeller`) grants `SELLER` role and separates `canSellProducts` from `canSellLivePets`.
- `WelfareComplianceService.enforceExpiredCredentials()` automatically suspends `canSellLivePets` and active listings when a seller's certificate expires.

## Animal Welfare & Compliance Rules
Configured in `WelfareComplianceService` (`DEFAULT_WELFARE_CONFIG`):
- Prohibited wildlife species (tortoises, turtles, wild birds/parrots, big cats, primates, snakes, etc.) are blocked.
- Minimum age thresholds enforced per species (e.g., Dogs & Cats ≥ 8 weeks, Birds ≥ 6 weeks).
- Pregnant or diseased animals are blocked from listing.
- Mandatory veterinary certificate reference and administrator moderation (`PENDING_REVIEW → AVAILABLE`) are required before public visibility.

## Marketplace Commissions & Payouts
- `CommissionService` attributes seller product order items into `SellerOrder` and `SellerCommission`.
- Commissions remain `isEligible = false` until the order reaches `DELIVERED` and payment is settled.
- `releaseSellerPayout` only releases funds for eligible, unpaid commissions.
