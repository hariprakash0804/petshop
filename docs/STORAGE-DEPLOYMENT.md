# PetShop 2.0 — Cloudflare R2 Deployment Guide

## 1. Bucket Creation (Manual Provisioning)

1. In Cloudflare Dashboard -> **R2 Object Storage**, create two buckets:
   - `petshop-public-media` (public catalog/pet/banner assets)
   - `petshop-private-docs` (private seller KYC & veterinary certificates)
2. Attach custom domain `https://media.petshop.in` (or `https://media-staging.petshop.in`) **only** to `petshop-public-media`.
3. Leave **Public Access disabled** on `petshop-private-docs` (all downloads must use backend-issued signed URLs).

## 2. API Token Permissions

Create an R2 API token scoped strictly to `petshop-public-media` and `petshop-private-docs` with **Object Read & Write** permissions (no account-wide admin rights). Store `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY` in Render secrets only.

## 3. CORS Configuration (If Direct Browser Access Is Used)

On `petshop-public-media`, allow `GET` and `HEAD` from `https://petshop.in` and `https://staging.petshop.in`. Keep `petshop-private-docs` restricted to backend S3 API calls and signed `GET` URLs.
