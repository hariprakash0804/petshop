# PetShop 2.0 — API & GraphQL Reference

All GraphQL operations are served at `POST /graphql`. Protected operations require `Authorization: Bearer <accessToken>` and backend RBAC checks.

## 1. REST Endpoints & Webhooks

| Method & Path | Auth / Permission | Purpose |
| :--- | :--- | :--- |
| `GET /health` | Public | Process liveness (`status`, `version`, `environment`) |
| `GET /ready` | Public | PostgreSQL readiness (`SELECT 1`, returns `200` or `503`) |
| `POST /api/uploads/products` | `PRODUCT_MANAGE` | Multipart JPEG/PNG/WebP upload to public storage |
| `POST /api/uploads/seller-documents` | Authenticated | Multipart private KYC/vet document upload (`private://`) |
| `GET /api/uploads/private-url?key=...` | Owner or `SELLER_MANAGE` | Generates `300s` signed download URL + writes `AuditLog` |
| `DELETE /api/uploads/objects` | `PRODUCT_MANAGE` | Deletes unreferenced storage objects safely |
| `GET /api/invoices/:orderId/pdf` | Owner or `ORDER_MANAGE` | Downloads immutable GST Tax Invoice PDF (`application/pdf`) |
| `GET /api/admin/reports/:reportType/export` | Admin (`ANALYTICS_READ`) | Formula-safe CSV report download |
| `GET /api/notifications/stream` | Authenticated | Server-Sent Events (SSE) real-time notifications |
| `POST /api/webhooks/razorpay` | `X-Razorpay-Signature` | Raw-body HMAC-SHA256 verified Razorpay webhooks |
| `POST /api/webhooks/resend` | Svix headers | Raw-body Svix verified Resend delivery webhooks |

## 2. GraphQL Operations by Module

- **Auth (`auth.graphql.ts`):** Queries: `me`, `mySessions`, `verifyEmail`, `adminAuditCheck`. Mutations: `register`, `login`, `refreshToken` (cookie + CSRF origin check), `logout`, `requestPasswordReset`, `resetPassword`, `changePassword`, `verifyEmail`, `assignRole` (`SUPER_ADMIN`).
- **Catalog (`product.graphql.ts`, `category.graphql.ts`, `brand.graphql.ts`):** Queries: `products`, `product`, `productBySlug`, `featuredProducts`, `searchProducts`, `categories`, `category`, `brands`, `brand`. Mutations (`PRODUCT_MANAGE`/`CATEGORY_MANAGE`/`BRAND_MANAGE`): `create*`, `update*`, `archive*`, `createProductVariant`, `updateProductVariant`, `archiveProductVariant`, `addProductImage`, `deleteProductImage`.
- **Cart & Wishlist (`cart.graphql.ts`, `wishlist.graphql.ts`):** Queries: `cart`, `wishlist`. Mutations: `addToCart`, `updateCartItem`, `removeCartItem`, `clearCart`, `mergeGuestCart`, `addToWishlist`, `removeFromWishlist`, `clearWishlist`, `moveWishlistItemToCart`, `mergeGuestWishlist`.
- **Account (`account.graphql.ts`):** Queries: `myProfile`, `myAddresses`. Mutations: `updateProfile`, `createAddress`, `updateAddress`, `deleteAddress`, `setDefaultAddress`, `subscribeNewsletter`.
- **Checkout, Orders & Payments (`order.graphql.ts`, `coupon.graphql.ts`):** Queries: `previewCheckout`, `myOrders`, `myOrder`, `trackOrder`, `adminOrders`, `adminOrder`, `inventoryTransactions`, `adminPaymentReconciliation` (`ANALYTICS_READ`), `availableCoupons`, `validateCoupon`. Mutations: `placeOrder`, `createRazorpayOrder`, `verifyRazorpayPayment`, `adminRefundPayment` (`ORDER_MANAGE`), `cancelOrder`, `requestReturn`, `updateOrderStatus`, `cancelOrderByAdmin`, `approveReturn`, `rejectReturn`, `updatePaymentStatus`, `createCoupon`, `updateCoupon`, `deactivateCoupon`.
- **Seller & Live Pets (`seller.graphql.ts`, `pet.graphql.ts`):** Queries: `sellerProfile`, `mySellerOrders`, `mySellerEarnings`, `adminSellers`, `petListings`, `petListing`, `mySellerListings`, `mySellerPurchaseRequests`, `adminPetListings`. Mutations: `registerSeller`, `updateSellerProfile`, `verifySeller`, `rejectSeller`, `suspendSeller`, `enforceExpiredSellerCredentials`, `releaseSellerPayout`, `createPetListing`, `updatePetListing`, `submitPetListing`, `withdrawPetListing`, `submitPetEnquiry`, `createPetPurchaseRequest`, `updatePetPurchaseRequest`, `confirmPetHandover`, `reportPetListing`, `approvePetListing`, `rejectPetListing`, `suspendPetListing`, `reviewPetWelfareReport`.
- **Engagement (`engagement.graphql.ts`):** Queries: `productReviews`, `myReviews`, `myNotifications`, `unreadNotificationCount`, `myNotificationPreferences`, `myConversations`, `conversation`, `mySupportTickets`, `supportTicket`, `adminSupportTickets`, `activePromotionalBanners`, `adminPromotionalBanners`, `bannerStats`. Mutations: `createReview`, `updateReview`, `deleteReview`, `reportReview`, `markNotificationRead`, `markAllNotificationsRead`, `deleteNotification`, `updateNotificationPreferences`, `sendMessage`, `markConversationRead`, `reportConversation`, `createSupportTicket`, `replyToSupportTicket`, `closeSupportTicket`, `assignSupportTicket`, `createPromotionalBanner`, `updatePromotionalBanner`, `archivePromotionalBanner`, `recordBannerImpression`, `recordBannerClick`.
- **India Business & Monitoring (`india-business.graphql.ts`, `monitoring.graphql.ts`):** Queries: `indianStates`, `taxCategories`, `shippingZones`, `previewPinShipping`, `myInvoice`, `myPrivacySummary`, `adminDeletionRequests`, `compliancePolicies`, `adminOperationsOverview`, `adminOperationalAlerts`. Mutations: `createTaxCategory`, `updateTaxCategory`, `createTaxRuleVersion`, `upsertShippingZone`, `issueCreditNote`, `recordPrivacyConsent`, `requestDataExport`, `requestAccountDeletion`, `adminReviewDeletionRequest`, `adminPublishCompliancePolicy`, `acknowledgeOperationalAlert`, `resolveOperationalAlert`, `triggerEmailRecoverySweep`.
- **Admin (`admin.graphql.ts`):** `adminDashboardOverview`, `adminRevenueAnalytics`, `adminStatusDistributions`, `adminCatalogPerformance`, `adminCustomers`, `adminCustomer`, `adminInventory`, `adminLowStockAlerts`, `adminFinancialSummary`, `adminPayments`, `adminCommissions`, `adminPayouts`, `adminAuditLogs`, `adminPlatformSettings`, `adminReviews`, `adminExportCsv`, `suspendCustomer`, `reactivateCustomer`, `adjustInventory`, `acknowledgeLowStockAlert`, `updateSellerCommissionRate`, `updatePlatformSettings`, `moderateReview`, `moderateProductApproval`.
