# PetShop 2.0 — Live-Pet Marketplace Compliance Review

## 1. Enforced Safeguards
- Live animals remain strictly separated from ordinary `Product` carts and parcel shipping (`LivePetListing` uses enquiry + purchase request + in-person handover workflows).
- Prohibited wildlife/species rules, minimum-age rules, veterinary certificate requirements, and mandatory admin moderation remain enforced.
- Added `CompliancePolicyVersion` (`adminPublishCompliancePolicy`) to track versioned compliance policies.

## 2. Activation Gate
- **Public live-pet sales remain disabled** pending formal legal review of Indian Wildlife Protection Act, Prevention of Cruelty to Animals (Pet Shop / Dog Breeding & Marketing Rules), and Tamil Nadu Animal Welfare Board requirements.
