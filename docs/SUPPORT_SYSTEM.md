# PetShop 2.0 — Customer Support System

- Customers create tickets (`ORDERS`, `PAYMENTS`, `RETURNS`, `PRODUCTS`, `SELLER_DISPUTES`, `PET_WELFARE`, `ACCOUNT_ISSUES`, `OTHER`) and view replies.
- `PET_WELFARE` tickets automatically default to `HIGH` priority.
- Administrators can assign tickets (`SupportTicketAssignment`), update status/priority, and add `isInternalNote: true` messages which are strictly filtered out of customer responses.
