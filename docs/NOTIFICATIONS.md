# PetShop 2.0 — Notifications & Real-Time Delivery

## Architecture
- **Persistence**: `Notification`, `NotificationPreference`, and `NotificationDelivery` in PostgreSQL.
- **Real-Time Delivery**: Authenticated Server-Sent Events (SSE) endpoint at `GET /api/notifications/stream` backed by `notificationBus`, strictly scoped to the authenticated `userId`.
- **Fallback**: `NotificationBell` falls back gracefully to 60-second TanStack Query polling if SSE is unavailable.
- **Email Abstraction**: `DevLogEmailProvider` supports 3-attempt retries, idempotency keys, and 9 transactional templates (`WELCOME`, `ORDER_CONFIRMATION`, `SELLER_VERIFICATION`, `PAYOUT_UPDATE`, etc.).
- **Preferences**: Users can toggle `orderUpdates`, `promotional`, `emailEnabled`, and `inAppEnabled`; `securityAlerts` remain mandatory (`true`).
