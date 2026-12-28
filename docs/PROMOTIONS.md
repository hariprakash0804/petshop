# PetShop 2.0 — Promotional Banners & Analytics

- `BannerService` manages `PromotionalBanner` with desktop/mobile image URLs, destination validation (relative path or `https://`), scheduling (`startsAt` / `endsAt`), and priority ordering (`sortOrder`).
- `BannerAnalyticsEvent` tracks `IMPRESSION` (deduplicated via `dedupeKey`) and `CLICK` events to compute `ctr`.
