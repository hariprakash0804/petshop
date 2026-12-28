# PetShop 2.0 — Customer-Seller Messaging

- Conversations are scoped to a `contextType` (`PRODUCT`, `ORDER`, `PET_LISTING`, `PET_ENQUIRY`) and `ConversationParticipant` records.
- Only participants can read or send messages (`FORBIDDEN` for non-participants).
- Reported conversations (`status = REPORTED`) can be reviewed by admins with `user:manage` permission.
