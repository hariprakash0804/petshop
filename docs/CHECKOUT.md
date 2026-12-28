# PetShop 2.0 — Checkout & Pricing Architecture

## Backend-Authoritative Pricing
All checkout totals are computed exclusively on the server (`PricingService`) using integer-cent arithmetic:
1. `subtotal` = Σ (`originalUnitPrice × quantity`)
2. `itemDiscountTotal` = Σ (`(originalUnitPrice - effectiveUnitPrice) × quantity`)
3. `netAfterItemDiscounts` = `subtotal - itemDiscountTotal`
4. `couponDiscountTotal` = validated coupon discount applied to `netAfterItemDiscounts`
5. `taxableAmount` = `max(0, netAfterItemDiscounts - couponDiscountTotal)`
6. `taxTotal` = `round(taxableAmount × 0.08)`
7. `shippingTotal` = `ShippingService.calculateShipping(shippingMethod, netAfterItemDiscounts)`
8. `grandTotal` = `taxableAmount + taxTotal + shippingTotal`

## Idempotency
Every `placeOrder` request requires a client-generated `idempotencyKey` (unique on `Order.idempotencyKey` and `Payment.idempotencyKey`). Repeated submissions return the original order without creating duplicate orders, payments, or inventory deductions.
