# PetShop 2.0 — Business Operations

## 1. Customer Operations
- **Shopping & Checkout:** Browse/search catalog, add to cart (guest cart merges on login), apply coupons, select Indian address, choose `COD` or `RAZORPAY`, and place order (`placeOrder`).
- **Orders, Invoices & Support:** Track order timeline (`PENDING` → `CONFIRMED` → `PROCESSING` → `SHIPPED` → `DELIVERED`), cancel eligible orders, request returns, download INR GST Tax Invoice PDFs (`/api/invoices/:orderId/pdf`), and submit support tickets (`/support`) or seller messages (`/messages`).

## 2. Seller Operations
- **Onboarding (`/seller/register`):** Submit business details, state credentials, and private verification documents (`POST /api/uploads/seller-documents`).
- **Dashboard (`/seller`):** Manage seller products, fulfill seller orders, monitor earnings/payouts, and handle live-pet enquiries/purchase requests/in-person handovers (when approved).

## 3. Admin Operations
- Manage customers, sellers, products, live-pet welfare moderation, orders, returns/refunds, inventory alerts, commissions/payouts, promotions, support tickets, GST tax categories (`/admin/tax`), shipping zones (`/admin/shipping-zones`), operational alerts (`/admin/operations`), and audit logs (`/admin/audit-logs`).

*(Note: Live Razorpay payments, live Resend emails, live R2 uploads, and public live-pet sales require external credentials and legal/CA sign-off before activation.)*
