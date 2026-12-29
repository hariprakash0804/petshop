# PetShop 2.0 — India Privacy & Data Readiness

## 1. Implemented Technical Controls ([privacy.service.ts](file:///d:/petshop/apps/api/src/modules/privacy/privacy.service.ts))
- **Consent Tracking:** `PrivacyConsentRecord` records `userId`, `purpose`, `granted`, `policyVersion`, `source`, and timestamp.
- **Data Export:** `requestDataExport` generates a sanitized JSON export (`DataExportRequest`) excluding `passwordHash`, tokens, and internal admin notes, logged to `AuditLog`.
- **Account Deletion Workflow:** `requestAccountDeletion` creates a `PENDING_REVIEW` request (`AccountDeletionRequest`) for admin review so legally required tax/order/invoice records are preserved.

## 2. DPDP Act Legal Review Disclaimer
- These controls establish technical readiness only and **do not** constitute DPDP Act legal certification. Retention schedules, Grievance Officer details, and consent notices must be reviewed by Indian privacy counsel.
