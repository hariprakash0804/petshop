# PetShop 2.0 — India-First Business Configuration

## 1. Regional Defaults (`packages/shared/src/constants/india.ts` & `admin-settings.service.ts`)
- **Country:** India (`IN`)
- **Currency:** `INR` (`₹`, 2 decimal precision, integer paise arithmetic via `inrToPaise` / `paiseToInr`)
- **Formatting:** `en-IN` (`formatINR` using `Intl.NumberFormat('en-IN')`, e.g., `₹1,23,456.50`)
- **Timezone:** `Asia/Kolkata` (IST)
- **States & Union Territories:** 28 States + 8 Union Territories (`INDIAN_STATES_AND_UTS`)

## 2. Indian Customer Address Validation
- Extended `Address` model and `addressSchema` in `packages/shared` with `landmark`, `locality`, `isDefaultBilling`, 6-digit Indian PIN code validation (`indianPinRegex`), and 10-digit Indian mobile validation (`indianMobileRegex` with optional `+91`).
- Order checkout snapshots `shippingAddressSnapshot` immutably on `Order` so subsequent edits to saved addresses never mutate historical orders.
