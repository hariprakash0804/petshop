# PetShop 2.0 — Customer User Manual

- **Browse & Search (`/`, `/products`, `/categories/:categorySlug`, `/brands/:brandSlug`, `/search`):** Filter by category, brand, price, rating, stock, and discounts; sort by price, newest, popularity, or rating.
- **Live-Pet Marketplace (`/pets`, `/pets/dogs`, `/pets/cats`, `/pets/birds`, `/pets/fish`, `/pets/:slug`):** Separate regulated marketplace for verified breeders/shops using enquiries and in-person handovers (never mixed into the parcel cart; public live-pet sales await regulatory approval).
- **Cart & Wishlist (`/cart`, `/wishlist`):** Guest carts and wishlists persist locally and merge automatically into your PostgreSQL account upon login.
- **Checkout & Orders (`/checkout`, `/orders/:orderId`, `/orders/:orderId/confirmation`):** Select or add an Indian address (6-digit PIN + 10-digit mobile), choose shipping & coupon, pay via `COD` (or `Razorpay` when enabled), track order timeline, request returns, and download GST Tax Invoice PDFs.
- **Account & Support (`/account`, `/support`, `/messages`, `/notifications/settings`):** Manage profile, addresses, active sessions, support tickets, seller messages, and notification preferences.
