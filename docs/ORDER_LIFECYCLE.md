# PetShop 2.0 — Order Lifecycle & Returns

## Controlled Transitions
- `PENDING` → `CONFIRMED | CANCELLED`
- `CONFIRMED` → `PROCESSING | CANCELLED`
- `PROCESSING` → `SHIPPED | CANCELLED`
- `SHIPPED` → `DELIVERED`
- `DELIVERED` → `RETURN_REQUESTED`
- `RETURN_REQUESTED` → `RETURNED | DELIVERED`

Every transition writes an immutable `OrderStatusHistory` record (`fromStatus`, `toStatus`, `changedById`, `note`, `createdAt`).

## Authorization
- Customers may only view their own orders, cancel `PENDING | CONFIRMED` orders, and request returns for `DELIVERED` orders.
- Only admins with `order:manage` can advance fulfillment statuses or approve/reject returns.
- Inventory is only restored on returns after physical inspection & admin approval (`approveReturn` with `restoreInventory: true`).
