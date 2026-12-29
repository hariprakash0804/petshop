# PetShop 2.0 — India Compliance Operations

## 1. Implemented Technical Controls
- **INR & Paise Arithmetic:** `INR` (`₹`), `en-IN` formatting, `Asia/Kolkata` timezone, and integer paise (`inrToPaise`, `toIntegerPaise`).
- **Indian Addresses & PIN Zones:** 36 States/UTs, 6-digit PIN + 10-digit Indian mobile validation, `ShippingZone` serviceability & COD rules.
- **GST & Invoices:** Versioned `TaxCategory`/`TaxRule` (`CGST`/`SGST`/`IGST`, HSN/SAC, inclusive/exclusive), concurrency-safe `InvoiceSequence` (`PS-INV-YYYY-XXXXXX`), immutable `Invoice` snapshots, `PS-CN-YYYY-XXXXXX` credit notes, and server-side PDFs.
- **Privacy Readiness:** `PrivacyConsentRecord`, sanitized `DataExportRequest`, `AccountDeletionRequest` review workflow (retaining statutory tax records).
- **Live-Pet Safeguards:** Strict separation from product cart/parcel shipping, prohibited wildlife checks, minimum age rules, vet documentation, and `CompliancePolicyVersion`.

## 2. Pending External & Professional Reviews (Not Legal Certification)
- **Not Certified:** Implementation of these technical controls does **not** constitute DPDP Act, GST, Consumer Protection, or Animal Welfare legal certification.
- **Required Reviews Before Public Launch:**
  1. Chartered Accountant validation of HSN codes, GST slabs, Place of Supply rules, and e-Invoicing/TCS compliance.
  2. Privacy counsel review of DPDP Act consent notices, retention periods, and Grievance Officer disclosures.
  3. Legal review of Indian Wildlife Protection Act, PCA Pet Shop/Dog Breeding Rules, and Tamil Nadu Animal Welfare Board rules prior to enabling public live-pet sales.
