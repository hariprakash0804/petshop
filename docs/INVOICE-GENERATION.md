# PetShop 2.0 — Indian Tax Invoice Generation

## 1. Concurrency-Safe Numbering & Immutable Snapshots ([invoice.service.ts](file:///d:/petshop/apps/api/src/modules/invoices/invoice.service.ts))
- Uses `InvoiceSequence` with atomic PostgreSQL `UPDATE ... RETURNING` inside `prisma.$transaction` to allocate unique sequential `PS-INV-YYYY-XXXXXX` numbers (and `PS-CN-YYYY-XXXXXX` credit notes).
- Stores immutable `Invoice` snapshots (`sellerIdentitySnapshot`, `billingAddressSnapshot`, `shippingAddressSnapshot`, `lineItemsSnapshot`, GST totals) — existing invoices are never regenerated from mutated catalog/settings data.

## 2. PDF Download (`GET /api/invoices/:orderId/pdf`)
- Generates downloadable A4 PDF invoices server-side using `pdfkit` (`application/pdf`), enforcing order ownership or `ORDER_MANAGE` admin authorization.

## 3. Statutory Fields Requiring CA Review
- Verify mandatory B2C/B2B GST invoice fields, QR code / e-Invoicing thresholds, and credit note formatting with a qualified Indian Chartered Accountant before commercial launch.
