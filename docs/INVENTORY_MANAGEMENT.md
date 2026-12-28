# PetShop 2.0 — Inventory Concurrency & Ledger

## Preventing Overselling
`InventoryService.deductStockAtomicTx` sorts cart items by `variantId` (preventing deadlocks) and runs an atomic conditional update inside `prisma.$transaction`:
```sql
UPDATE "Inventory"
SET "quantity" = "quantity" - $qty, "updatedAt" = NOW()
WHERE "variantId" = $variantId::uuid AND "quantity" >= $qty
```
If 0 rows are updated, the transaction rolls back immediately with `BAD_USER_INPUT`. Two concurrent buyers of the last item can never produce negative inventory.

## Auditability & Idempotent Restoration
- Every deduction writes an `InventoryTransaction` (`type = SALE`, `quantityDelta = -qty`, `referenceId = orderId`).
- Cancellations and approved returns call `restoreStockTx`, which checks for an existing `RETURN` transaction for `referenceId` to prevent duplicate stock restoration.
