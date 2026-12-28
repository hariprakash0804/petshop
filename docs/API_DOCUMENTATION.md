# PetShop 2.0 — GraphQL API Documentation

Endpoint: `POST /graphql`  
Health Check: `GET /health`

## Authentication & User Operations (Phase 2)

### Queries
- `health: HealthStatus!` — Service health check.
- `me: AuthUser!` — Returns the authenticated user profile, roles, and permissions.
- `mySessions: [UserSession!]!` — Lists active refresh token sessions for the authenticated user.
- `verifyEmail(token: String!): Boolean!` — Validates an email verification token.
- `adminAuditCheck: Boolean!` — Requires `analytics:read` permission.

### Mutations
- `register(input: RegisterInput!): AuthPayload!` — Registers a `CUSTOMER` account and sets `HttpOnly` refresh cookie.
- `login(input: LoginInput!): AuthPayload!` — Authenticates credentials and sets `HttpOnly` refresh cookie.
- `refreshToken: AuthPayload!` — Rotates the `HttpOnly` refresh cookie and returns a fresh access token.
- `logout: Boolean!` — Revokes the current refresh token and clears the cookie.
- `requestPasswordReset(email: String!): String!` — Sends a reset link via `EmailProvider` without enumerating accounts.
- `resetPassword(input: ResetPasswordInput!): Boolean!` — Resets password and revokes all active sessions.
- `changePassword(input: ChangePasswordInput!): Boolean!` — Requires authentication; updates password and revokes active sessions.
- `assignRole(userId: ID!, role: RoleName!): Boolean!` — Assigns a role (enforces `SUPER_ADMIN` escalation protection).


## Product Catalog Operations (Phase 3)

### Queries
- `categories(includeInactive: Boolean = false): [Category!]!`
- `category(id: ID, slug: String): Category!`
- `brands(includeInactive: Boolean = false): [Brand!]!`
- `brand(id: ID, slug: String): Brand!`
- `products(filter: ProductFilterInput, sort: ProductSort = NEWEST, page: Int = 1, pageSize: Int = 12): PaginatedProducts!`
- `product(id: ID!): Product!`
- `productBySlug(slug: String!): Product!`
- `featuredProducts(limit: Int = 8): [Product!]!`
- `searchProducts(query: String!, limit: Int = 8): SearchSuggestions!`

### Mutations (Requires Admin Permissions)
- `createCategory`, `updateCategory`, `archiveCategory` (`category:manage`)
- `createBrand`, `updateBrand`, `archiveBrand` (`brand:manage`)
- `createProduct`, `updateProduct`, `archiveProduct` (`product:manage`)
- `createProductVariant`, `updateProductVariant`, `archiveProductVariant` (`product:manage`)
- `addProductImage`, `deleteProductImage` (`product:manage`)

### Image Upload Endpoint
- `POST /api/uploads/products` (multipart `image` field, requires `Authorization: Bearer <token>` with `product:manage`, max 5 MB, JPEG/PNG/WebP).


## Customer Shopping Operations (Phase 4)

### Cart
- `cart: Cart!`
- `addToCart(variantId: ID!, quantity: Int = 1): Cart!`
- `updateCartItem(itemId: ID!, quantity: Int!): Cart!`
- `removeCartItem(itemId: ID!): Cart!`
- `clearCart: Cart!`
- `mergeGuestCart(items: [GuestCartItemInput!]): Cart!`

### Wishlist
- `wishlist: [WishlistItem!]!`
- `addToWishlist(productId: ID!): [WishlistItem!]!`
- `removeFromWishlist(productId: ID!): [WishlistItem!]!`
- `clearWishlist: [WishlistItem!]!`
- `moveWishlistItemToCart(productId: ID!, variantId: ID): [WishlistItem!]!`
- `mergeGuestWishlist(productIds: [ID!]!): [WishlistItem!]!`

### Customer Account & Newsletter
- `myProfile: CustomerProfile!` / `updateProfile(input: UpdateProfileInput!): CustomerProfile!`
- `myAddresses: [Address!]!` / `createAddress`, `updateAddress`, `deleteAddress`, `setDefaultAddress`
- `myOrders: [OrderSummary!]!`
- `subscribeNewsletter(email: String!): Boolean!`


## Checkout, Coupons, Orders & Inventory (Phase 5)

### Queries
- `availableCoupons: [Coupon!]!`
- `validateCoupon(code: String!, subtotal: Float!): CouponValidationResult!`
- `previewCheckout(shippingMethod: ShippingMethod = STANDARD, couponCode: String): CheckoutPricing!`
- `myOrders: [Order!]!`, `myOrder(id: ID!): Order!`, `trackOrder(orderNumber: String!): Order!`
- `adminOrders(filter: AdminOrderFilterInput): [Order!]!`, `adminOrder(id: ID!): Order!` (`order:manage`)
- `inventoryTransactions(limit: Int = 50): [InventoryTransactionLog!]!` (`inventory:manage`)

### Mutations
- `placeOrder(input: PlaceOrderInput!): Order!`
- `cancelOrder(orderId: ID!, reason: String!): Order!`
- `requestReturn(input: RequestReturnInput!): ReturnRequest!`
- `createCoupon`, `updateCoupon`, `deactivateCoupon` (`coupon:manage`)
- `updateOrderStatus`, `cancelOrderByAdmin`, `approveReturn`, `rejectReturn`, `updatePaymentStatus` (`order:manage`)


## Multi-Vendor Marketplace & Live Pet Sales

### Seller Operations
- `registerSeller(input: RegisterSellerInput!): SellerProfile!`
- `sellerProfile: SellerProfile!` / `updateSellerProfile(input: UpdateSellerProfileInput!): SellerProfile!`
- `mySellerListings: [LivePetListing!]!`, `mySellerOrders: [SellerOrder!]!`, `mySellerEarnings: SellerEarnings!`
- `mySellerPurchaseRequests: [PetPurchaseRequest!]!`

### Live Pet Marketplace & Handover Operations
- `petListings(filter: PetListingFilterInput, page: Int, pageSize: Int): PaginatedPetListings!`
- `petListing(slug: String!): LivePetListing!`
- `createPetListing`, `updatePetListing`, `submitPetListing`, `withdrawPetListing`
- `submitPetEnquiry`, `createPetPurchaseRequest`, `updatePetPurchaseRequest`, `confirmPetHandover`, `reportPetListing`

### Admin Moderation & Payouts
- `adminSellers`, `verifySeller`, `rejectSeller`, `suspendSeller`, `enforceExpiredSellerCredentials`
- `adminPetListings`, `approvePetListing`, `rejectPetListing`, `suspendPetListing`, `reviewPetWelfareReport`
- `releaseSellerPayout(sellerId: ID!, reference: String): SellerPayout!`


## Centralized Admin Operations (Phase 6)

### Queries
- `adminDashboardOverview`, `adminRevenueAnalytics`, `adminStatusDistributions`, `adminCatalogPerformance`
- `adminCustomers`, `adminCustomer`
- `adminInventory`, `adminLowStockAlerts`
- `adminFinancialSummary`, `adminPayments`, `adminCommissions`, `adminPayouts`
- `adminAuditLogs`, `adminPlatformSettings`, `adminReviews`, `adminExportCsv`
- REST CSV Download: `GET /api/admin/reports/:reportType/export`

### Mutations
- `suspendCustomer`, `reactivateCustomer`
- `adjustInventory`, `acknowledgeLowStockAlert`
- `updateSellerCommissionRate`, `updatePlatformSettings`
- `moderateReview`, `moderateProductApproval`


## Engagement, Notifications, Messaging, Support & Promotions (Phase 7)
- **Reviews**: `productReviews`, `myReviews`, `createReview`, `updateReview`, `deleteReview`, `reportReview`
- **Notifications**: `myNotifications`, `unreadNotificationCount`, `myNotificationPreferences`, `markNotificationRead`, `markAllNotificationsRead`, `deleteNotification`, `updateNotificationPreferences`, plus SSE stream `GET /api/notifications/stream`
- **Messaging**: `myConversations`, `conversation`, `sendMessage`, `markConversationRead`, `reportConversation`
- **Support**: `mySupportTickets`, `supportTicket`, `adminSupportTickets`, `createSupportTicket`, `replyToSupportTicket`, `closeSupportTicket`, `assignSupportTicket`, `updateSupportTicketStatus`
- **Promotions**: `activePromotionalBanners`, `adminPromotionalBanners`, `bannerStats`, `createPromotionalBanner`, `updatePromotionalBanner`, `archivePromotionalBanner`, `recordBannerImpression`, `recordBannerClick`
