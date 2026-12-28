# PetShop 2.0 — Financial Management & CSV Exports

## Financial Reconciliation
- `AdminFinancialService.getFinancialSummary` reconciles `Order` (`subtotal`, `discountTotal`, `shippingTotal`, `taxTotal`), `Payment` (`REFUNDED` / `PARTIALLY_REFUNDED`), `SellerCommission` (`commissionAmount`, `netEarnings`, `isEligible`), and `Payout` (`PAID` / `PENDING`).
- Payouts can only be released for commissions where `isEligible = true` (fulfilled & paid) and `payoutId IS NULL`.

## CSV Exports & Formula-Injection Protection
`apps/api/src/utils/csv.ts` (`exportReportCsv`) escapes quotes per RFC 4180 and prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a single quote (`'`) to prevent spreadsheet formula injection. Passwords, token hashes, and bank account details are never exported.
