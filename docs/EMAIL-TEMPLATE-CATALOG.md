# PetShop 2.0 — Email Template Catalog

All templates in [email.service.ts](file:///d:/petshop/apps/api/src/modules/notifications/email.service.ts) render both **accessible HTML** (with HTML-escaped variables) and a **plain-text alternative**, never logging tokens or sensitive documents.

| Category | Template Keys |
| :--- | :--- |
| **Customer** | `WELCOME`, `EMAIL_VERIFICATION`, `PASSWORD_RESET`, `ORDER_CONFIRMATION`, `ORDER_STATUS`, `PAYMENT_SUCCESS`, `PAYMENT_FAILURE`, `REFUND_CONFIRMATION`, `RETURN_STATUS`, `SUPPORT_TICKET_CONFIRMATION`, `SUPPORT_TICKET_RESPONSE` |
| **Seller** | `SELLER_REGISTRATION`, `SELLER_VERIFICATION`, `SELLER_APPROVED`, `SELLER_REJECTED`, `NEW_PRODUCT_ORDER`, `PET_ENQUIRY`, `SELLER_SUSPENSION`, `PAYOUT_UPDATE` |
| **Administration** | `ADMIN_SECURITY_ALERT`, `ADMIN_SELLER_REVIEW`, `ADMIN_WELFARE_REPORT`, `ADMIN_HIGH_PRIORITY_TICKET` |
