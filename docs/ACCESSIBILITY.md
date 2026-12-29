# PetShop 2.0 — Accessibility (WCAG 2.2 AA) Audit

## 1. Automated Baseline Audit (`e2e/a11y.spec.ts`)

Executed with Playwright Chromium across `/`, `/products`, `/pets`, `/cart`, `/login`, and `/register`:

- **Document Language:** `<html lang="en">` present on all routes.
- **Landmark Regions:** `<header>` (`banner`), `<nav>` (`navigation`), `<main>`, and `<footer>` (`contentinfo`) verified on all audited routes.
- **Heading Hierarchy:** At least one `<h1>` verified per route.
- **Images & Buttons:** `0` images missing `alt` attributes; `0` buttons missing accessible text or `aria-label`.

## 2. Issues Found & Fixed

- **`/products` (`ProductFiltersSidebar.tsx`):** Added `aria-label="Minimum price"` and `aria-label="Maximum price"` to the Min/Max price filter `<input>` fields.
- **`/pets` (`PetMarketplacePage.tsx`):** Added `aria-label="Filter by breed"`, `aria-label="Filter by city"`, `aria-label="Filter by gender"`, and `aria-label="Maximum price in dollars"` to the filter controls.

## 3. Remaining Recommendations

- Add downloadable/tabular data summaries alongside Recharts SVG visualizations in `AdminDashboardPage.tsx` for screen-reader parity.
- Perform periodic manual keyboard-only tab-order and color-contrast spot checks on newly added admin/seller modals.
