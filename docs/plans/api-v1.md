# QR menu API v1: test-driven plan

**Goal.** A multi-restaurant (SaaS) API. A restaurant signs up, builds its menu, prints one QR code per table. A customer scans the code, sees that restaurant's menu and orders to the table. Staff see incoming orders and move them along. Payment happens at the counter. API only; frontends get their own plan.

**Out of v1.** Online payment, item options and modifiers (size, extras), photos, live push of new orders (staff poll), multiple languages, branches. Each can come later without reshaping v1.

## How every PR is built (the TDD loop)

1. **Red.** Write the test for the behavior first, through the public HTTP interface: request in, status and JSON out, against a real Postgres. Run it and see it fail for the right reason.
2. **Green.** Write the least code that passes it.
3. **Refactor** with the test green.
4. Commit order inside a PR: failing test, then the code that passes it.

Test levels, and only these two:

- **HTTP tests** (`test/*.e2e-spec.ts`, supertest, real Postgres): every endpoint's behavior, auth and tenant isolation. This is most of the suite.
- **Unit tests** for pure domain logic with no framework or database: order pricing and the order status machine.

No unit tests that mock the database or assert which internal service was called. They pass when behavior breaks and fail when only the internals change.

**Smoke script** (`scripts/smoke.sh`, built in PR 1, grown by every PR): runs the real customer and staff journey against any base URL (local, staging, production) and exits non-zero on the first wrong answer. It is the "live" check for every PR.

## Core data shape

```
Restaurant (id, name, currency)                 ← the tenant
User (id, email, passwordHash)
Membership (userId, restaurantId, role: OWNER | STAFF)
MenuCategory (id, restaurantId, name, position)
MenuItem (id, restaurantId, categoryId, name, description, priceMinor: int, available: bool, position)
DiningTable (id, restaurantId, label, qrToken: unique random, rotatable)
Order (id, restaurantId, tableId, publicId, status, totalMinor, note, idempotencyKey, createdAt)
OrderItem (orderId, menuItemId, name, unitPriceMinor, quantity)   ← copies name and price at order time
```

- **Money** is an integer in the currency's smallest unit plus the restaurant's ISO currency code, never a float.
- **Tenant scope**: every staff route is `/restaurants/:restaurantId/...`. One guard checks the caller has a membership there, and every query filters by `restaurantId`.
- **Customers never see internal ids.** They reach a table only by its unguessable `qrToken` and their order only by its `publicId`.
- **Order status is a state machine**:

  ```
  PLACED ─accept─▶ ACCEPTED ─serve─▶ SERVED
     └──────cancel──────┴──▶ CANCELLED
  ```

  Any other move is rejected with `409`.

## Landing order and dependencies

| PR | Change | Depends on |
|---|---|---|
| 0 | CI, staging and production deploy workflows. **Done**, on `main` (ec61714) | none |
| 1 | Database and test foundation | 0 |
| 2 | Sign up, log in, tenant guard | 1 |
| 3 | Menu management (staff) | 2 |
| 4 | Tables and QR codes (staff) | 2 |
| 5 | Public menu by QR token | 3, 4 |
| 6 | Order pricing and status rules (pure domain) | 1 |
| 7 | Place an order (customer) | 5, 6 |
| 8 | Staff order queue | 7 |
| 9 | Public endpoint hardening | 7 |

```
0 ─▶ 1 ─┬─▶ 2 ─┬─▶ 3 ─┐
        │      └─▶ 4 ─┴─▶ 5 ─┐
        └─▶ 6 ───────────────┴─▶ 7 ─┬─▶ 8
                                    └─▶ 9
```

**Can run in parallel:** 3 and 4 (separate modules), and 6 alongside 2 to 5 (pure code, no shared files).

**Review-gated** (you review before merge, because they set a contract that later work and future frontends build on): 2 (auth and tenancy), 5 and 7 (the public customer API).

Each PR branches from `main`, goes to `staging` first, then to `main`. Squash merge into `staging`, never merge `staging` into a feature branch.

**Perf boxes** apply only to the public hot paths (5, 7). Staff CRUD (2, 3, 4, 8) and pure code (6) have no hot path; their perf box says so explicitly instead of inventing a number.

---

## PR 1. Database and test foundation

- [x] Depends on: PR 0, merged to `main`.
- [ ] Branch: `feat/tdd-foundation`.
- [ ] Files: `qr_menu_api/src/**` (delete the hello-world `AppController` and `AppService`), Prisma schema and first migration, `test/` harness, `compose.yaml`, `.github/workflows/ci.yml`, `qr_menu_api/Dockerfile`, `scripts/server-deploy.sh`, `scripts/smoke.sh`.
- [ ] Builds:
  - Prisma (schema, migrations, client).
  - Environment variables parsed and validated once at startup, so the app refuses to start on bad config.
  - `GET /health` that checks the database.
  - An HTTP test harness: boots the real app against a test database and empties tables between tests.
  - Postgres service in CI.
  - Migrations run on deploy before the new container starts.
- [ ] Open question, settle by prototype first: how the production image runs `prisma migrate deploy` (a step in `server-deploy.sh` vs. the container's start command). Decide by running both against a scratch Postgres.
- [ ] You see: `GET /health` → `200 {"status":"ok"}`, and `503` when the database is down.
- [ ] Unit: `test/health.e2e-spec.ts` red, then green. CI green.
- [ ] Live: deploy to staging, then `scripts/smoke.sh https://<staging>` passes (health only for now). The Dockerfile healthcheck points at `/health`.
- [ ] Perf: n/a, no hot path. Record `GET /health` p95 on staging as the baseline that PRs 5 and 7 compare against.

## PR 2. Sign up, log in, tenant guard

- [ ] Depends on: 1.
- [ ] Files: `src/auth/**`, `src/restaurants/**`, schema and migration for Restaurant, User, Membership, `test/auth.e2e-spec.ts`, `scripts/smoke.sh`.
- [ ] Builds:
  - `POST /auth/signup` (email, password, restaurant name, currency) creates the user, the restaurant and an OWNER membership in one transaction.
  - `POST /auth/login` returns a token.
  - `GET /restaurants/:restaurantId` is protected by a guard that requires a membership.
  - Passwords are hashed.
- [ ] You see: sign up → log in → read your restaurant.
- [ ] Unit (HTTP tests, red first):
  - Signup returns 201.
  - Duplicate email returns 409.
  - Wrong password returns 401.
  - No token returns 401.
  - **User of restaurant A reading restaurant B returns 404**, so ids aren't confirmed to strangers.
- [ ] Live: smoke script signs up a throwaway restaurant on staging, logs in and reads it back.
- [ ] Perf: n/a, staff-only, low volume.
- [ ] Review gate: yes. The token format and the tenant-guard rule are contracts.

## PR 3. Menu management (staff)

- [ ] Depends on: 2. Can run alongside 4.
- [ ] Files: `src/menu/**`, schema and migration for MenuCategory and MenuItem, `test/menu.e2e-spec.ts`, `scripts/smoke.sh`.
- [ ] Builds: create, list, update and delete categories and items under `/restaurants/:id/menu/...`, plus reordering and an availability toggle.
- [ ] You see: staff build a two-category menu and mark one item sold out.
- [ ] Unit (HTTP tests, red first):
  - CRUD round-trip.
  - Negative or fractional price returns 400.
  - An item can't be moved into another restaurant's category (404).
  - Restaurant B can't read or edit A's menu.
- [ ] Live: smoke script builds a menu on staging and reads it back.
- [ ] Perf: n/a, staff-only.

## PR 4. Tables and QR codes (staff)

- [ ] Depends on: 2. Can run alongside 3.
- [ ] Files: `src/tables/**`, schema and migration for DiningTable, `test/tables.e2e-spec.ts`, `scripts/smoke.sh`.
- [ ] Builds:
  - Create, list and rename tables.
  - Each table gets a random `qrToken`.
  - `POST .../tables/:id/rotate-token` invalidates the old code.
  - `GET .../tables/:id/qr.svg` returns a printable QR code for `<PUBLIC_MENU_URL>/t/<qrToken>`.
- [ ] You see: an SVG that a phone camera opens to the right URL.
- [ ] Unit (HTTP tests, red first):
  - Tokens are unique and at least 128 bits.
  - After rotation the old token is no longer accepted (checked for real once PR 5 lands; here, the token changes).
  - The SVG, decoded by a QR decoder in the test, contains the expected URL.
  - Tenant isolation.
- [ ] Live: scan the staging QR code with a phone. The camera shows the right URL.
- [ ] Perf: n/a, staff-only.

## PR 5. Public menu by QR token

- [ ] Depends on: 3, 4.
- [ ] Files: `src/public/**`, `test/public-menu.e2e-spec.ts`, `scripts/smoke.sh`.
- [ ] Builds: `GET /public/tables/:qrToken/menu` returns the restaurant name, currency, table label, and categories with items in position order. Sold-out items are included with `available: false`, so the customer sees "sold out" instead of a missing dish.
- [ ] You see: the customer's menu as JSON, no login.
- [ ] Unit (HTTP tests, red first):
  - Unknown or rotated token returns 404.
  - Only that restaurant's items appear.
  - Order follows `position`.
  - The response contains no internal ids for restaurant or table.
- [ ] Live: smoke script fetches the staging menu through the token from PR 4 and checks it matches what PR 3 built.
- [ ] Perf:
  - Metric: p95 latency of this endpoint on staging, for a 100-item menu at 20 requests per second for 30 seconds.
  - Probe: a load script committed next to the smoke script.
  - Baseline: `GET /health` from PR 1.
  - Fails: p95 above 150 ms (a guess, to be confirmed against the baseline before treating it as a gate).
- [ ] Review gate: yes. This is the customer-facing contract.

## PR 6. Order pricing and status rules (pure domain)

- [ ] Depends on: 1. Can run alongside 2 to 5.
- [ ] Files: `src/orders/domain/**` and its `*.spec.ts`. No framework imports, no database.
- [ ] Builds:
  - `priceOrder(lines, menuItems)` returns either the priced order (copied names and prices, total) or a typed error: unknown item, unavailable item, item from another restaurant, quantity outside 1–50, or an empty order.
  - `transition(status, event)` returns either the next status or an illegal-move error.
- [ ] You see: nothing in the API yet. These are the rules PR 7 and PR 8 call.
- [ ] Unit (red first):
  - A table of cases for every status and event pair.
  - Pricing cases, with totals worked out by hand from the requirement, never by calling the code.
- [ ] Live: n/a, nothing is exposed. PR 7's live check exercises it.
- [ ] Perf: n/a.

## PR 7. Place an order (customer)

- [ ] Depends on: 5, 6.
- [ ] Files: `src/orders/**`, schema and migration for Order and OrderItem, `test/orders-public.e2e-spec.ts`, `scripts/smoke.sh`.
- [ ] Builds:
  - `POST /public/tables/:qrToken/orders` takes item ids and quantities plus an optional note. The server prices the order (it ignores any price the client sends), saves it as PLACED and returns its `publicId`.
  - `GET /public/orders/:publicId` returns its status and lines.
  - An `Idempotency-Key` header makes a double-tapped "Send order" create one order, not two.
- [ ] You see: a customer order created and readable by its public id.
- [ ] Unit (HTTP tests, red first):
  - Total computed by the server.
  - A sold-out item returns 422 naming the item.
  - Another restaurant's item returns 422.
  - Rotated token returns 404.
  - **The same idempotency key sent twice returns the same order**, and the order count stays 1.
  - A later price change does not alter an existing order.
- [ ] Live: smoke script places an order on staging and reads its status.
- [ ] Perf: p95 of order placement on staging at 5 orders per second for 30 seconds, against the PR 1 baseline. Fails: above 300 ms (a guess, to confirm).
- [ ] Review gate: yes, customer-facing contract.

## PR 8. Staff order queue

- [ ] Depends on: 7.
- [ ] Files: `src/orders/**` (staff controller), `test/orders-staff.e2e-spec.ts`, `scripts/smoke.sh`.
- [ ] Builds:
  - `GET /restaurants/:id/orders?status=PLACED` lists orders, newest first, with table labels.
  - `POST .../orders/:orderId/accept`, `/serve` and `/cancel` go through `transition` from PR 6.
  - Staff poll for new orders. Live push comes in a later plan.
- [ ] You see: an order placed in PR 7 appears in the queue, gets accepted, then served, and the customer's status view follows along.
- [ ] Unit (HTTP tests, red first):
  - Each legal move.
  - An illegal move (serve a PLACED order, cancel a SERVED one) returns 409.
  - Restaurant B can't see or move A's orders.
  - The customer's `GET /public/orders/:publicId` shows the new status.
- [ ] Live: smoke script runs the full journey on staging: sign up, menu, table, public menu, order, accept, serve, customer sees SERVED.
- [ ] Perf: n/a, staff polling at low volume.

## PR 9. Public endpoint hardening

- [ ] Depends on: 7.
- [ ] Files: `src/main.ts`, `src/public/**`, test files.
- [ ] Builds:
  - Rate limits on the public routes, especially order placement per table token.
  - Request body size limits.
  - CORS allowing only the future frontend origins (from config).
  - Generated OpenAPI document for the frontend plan.
- [ ] You see: abusive bursts rejected with 429, while normal ordering is unaffected.
- [ ] Unit (HTTP tests, red first):
  - The N+1th order from one token inside the window returns 429.
  - An oversized body returns 413.
  - The OpenAPI document lists every public route.
- [ ] Live: on staging, a 50-request burst against order placement gets some 429s, and the smoke script still passes.
- [ ] Perf: re-run PR 5 and PR 7 probes. Limits must not move p95 by more than 10% (a guess).

## Still unproven after v1

- Perf thresholds are guesses until measured against the PR 1 baseline.
- No live push: staff see new orders only on their next poll.
- Load beyond one small server is untested.
