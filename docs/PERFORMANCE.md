# PetShop 2.0 — Performance & Load Test Report

## 1. Local Load Test Results

Executed against the live Express + Apollo GraphQL server (`createApp()`) connected to local PostgreSQL 16 (`petshop_dev`).

### Observed Rate-Limiting Behavior (Default Configuration)
With the default `RATE_LIMIT_MAX_REQUESTS = 300` per window from a single IP (`127.0.0.1`), requests beyond 300 were cleanly throttled with HTTP `429 Too Many Requests` (`statusCode: 429, durationMs: 0–1ms`), confirming brute-force and burst protection is active.

### Unthrottled Throughput & Latency (`RATE_LIMIT_MAX_REQUESTS=100000`, `LOG_LEVEL=silent`)

| Scenario | VUs | Duration (s) | Requests | RPS | Avg (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Error Rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Product Listing & Search | 10 | 2.98 | 585 | 196.22 | 50.99 | 42.42 | 66.26 | 159.87 | 0.00% |
| Product Detail (`bySlug`) | 10 | 3.01 | 852 | 282.63 | 35.31 | 32.99 | 50.25 | 98.01 | 0.00% |
| Auth (`me` token verify) | 10 | 3.01 | 730 | 242.85 | 41.18 | 38.84 | 58.18 | 74.90 | 0.00% |
| Cart Query | 10 | 3.03 | 656 | 216.58 | 46.06 | 42.02 | 72.52 | 118.15 | 0.00% |
| Admin Analytics Overview | 5 | 3.01 | 1003 | 333.71 | 14.97 | 13.74 | 21.37 | 25.16 | 0.00% |
| Notifications Query | 10 | 3.01 | 902 | 299.39 | 33.33 | 30.87 | 47.49 | 53.27 | 0.00% |

- **Process Memory:** RSS `222.4 MB`, Heap Used `66.7 MB`.
- **PostgreSQL Active Connections:** `9` (within Prisma default pool limits).
- **Note on Checkout Load Scenario:** The synthetic `createOrder` COD loop returned errors on the 10-iteration script due to synthetic fixture validation; transactional COD checkout correctness and concurrency are verified in `tests/checkout.integration.test.ts`. Local single-node results must not be extrapolated directly to production multi-node capacity without staging load tests.

## 2. PostgreSQL `EXPLAIN ANALYZE` Findings

Executed on `petshop_dev`:
- **Product Listing (`deletedAt IS NULL AND isActive = true ORDER BY createdAt DESC LIMIT 12`):** Execution time `0.139 ms`, Planning `0.271 ms` (1 shared buffer hit).
- **Order Analytics (`DATE_TRUNC('day', createdAt)`):** Execution time `0.103 ms`, Planning `2.661 ms` (1 shared buffer hit).
- **Low-Stock Inventory (`quantity <= lowStockThreshold LIMIT 50`):** Execution time `0.043 ms`, Planning `0.120 ms` (1 shared buffer hit).
- **Notifications (`WHERE userId = ... ORDER BY createdAt DESC LIMIT 20`):** Execution time `0.072 ms`, Planning `0.171 ms` (1 shared buffer hit).

## 3. Identified Bottlenecks & Recommendations
- **Rate Limiter Store:** Currently uses in-memory store (`express-rate-limit`). For horizontal scaling (>1 API instance), configure a shared Redis store.
- **Full-Text Search:** Current product search uses PostgreSQL `ILIKE` / `contains` with `mode: 'insensitive'`; for >50k products, add a `GIN` trigram (`pg_trgm`) or `tsvector` index.
- **Query Complexity Guard:** Enforced via `createQueryComplexityRule` (`MAX_QUERY_DEPTH = 8`, `MAX_FIELD_COUNT = 150`) and bounded pagination (`pageSize <= 48`).

### Resolved Synthetic COD Checkout Benchmark
- Investigating the earlier synthetic script failure revealed a client-script GraphQL schema mismatch (`createOrder` / `UUID` / quoted enums instead of `placeOrder`, `ID`, and `STANDARD`/`COD` enums).
- Re-running the corrected `addToCart` + `placeOrder` (COD) loop (10 iterations) achieved **`0` errors (`0.00%`)**, **`12.49` RPS**, **`p50` `59.82 ms`**, and **`p95` `247.85 ms`**.
- **Phase 9 Carry-Over:** Execute longer-duration staging load tests (`k6`/`artillery`) against the target hosting environment to establish production capacity limits.
