# PetShop 2.0 — Configurable GST & Tax Engine

## 1. Schema & Service ([gst-tax.service.ts](file:///d:/petshop/apps/api/src/modules/tax/gst-tax.service.ts))
- **`TaxCategory` & `TaxRule`:** Supports product-level tax classification, `hsnCode`, versioned rates (`cgstPercent`, `sgstPercent`, `igstPercent`), `isInclusive` pricing, and `effectiveFrom` / `effectiveTo` dates.
- **Intra-State vs Inter-State:** Compares `sellerState` against `placeOfSupplyState` to split `CGST + SGST` (intra-state) or `IGST` (inter-state), snapping `taxCategoryCode`, `hsnCode`, `taxRuleVersion`, `cgstAmount`, `sgstAmount`, and `igstAmount` onto `OrderItem`.

## 2. Items Requiring CA / Legal Review
- Confirm exact HSN codes and GST slabs for each pet food, supplement, grooming, and accessory SKU.
- Confirm Place of Supply rules for multi-vendor marketplace sellers vs platform-billed orders and TCS/TDS applicability under Indian GST law.
