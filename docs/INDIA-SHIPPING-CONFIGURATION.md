# PetShop 2.0 — India Shipping & PIN-Code Serviceability

## 1. Shipping Zones ([shipping.service.ts](file:///d:/petshop/apps/api/src/modules/shipping/shipping.service.ts))
- `ShippingZone` supports PIN-code prefix matching (`pinPrefixes`), `isServiceable`, `codAllowed`, `baseFee`, `freeShippingThreshold`, `handlingFee`, weight-based `perKgFee`, and `estimatedDays`.
- Non-serviceable PIN codes are rejected with `BAD_USER_INPUT` prior to checkout confirmation.
- **Note:** PIN-code validation confirms format/zone configuration only and does not guarantee live courier pickup/delivery without an integrated courier API.
