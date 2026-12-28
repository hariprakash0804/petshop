# PetShop 2.0 — Payment Architecture

## Modular Provider Interface
`PaymentService` routes payment creation through `PaymentProviderAdapter` (`CodPaymentAdapter`, `StripeStubAdapter`).

## Cash on Delivery (COD)
- Validates eligibility (`0 < amount <= $2,500`).
- Created in `PENDING` status alongside an immutable `PaymentTransaction` log entry.
- Automatically transitions to `PAID` when an admin marks the order `DELIVERED`.
- Transitions to `CANCELLED` on eligible order cancellation.
- COD returns record `refundStatus = MANUAL_REFUND_INITIATED` for offline/bank refund settlement.

## Payment State Machine
Valid transitions are strictly enforced in `PaymentService.transitionPaymentStatusTx`:
- `PENDING` → `PROCESSING | AUTHORIZED | PAID | FAILED | CANCELLED`
- `PAID` → `REFUNDED | PARTIALLY_REFUNDED`
- Repeated transitions to the same status are idempotent no-ops.
