# Implementation Plan

## Local Development Contract

Local development and testing are non-negotiable.
The implementation must support local-only development with no dependency on production Cloudflare infrastructure.

Requirements:

- The Worker API must be runnable on a local dev server.
- The frontend must be runnable on a local Vite dev server.
- D1 migrations must apply to a local database.
- Seed data must be deterministic and loadable locally.
- Unit, integration, UI, and E2E tests must run locally.
- E2E tests must start the local API and web server automatically.

## Phase 0: Project Scaffold

Goal: create the base application and local developer loop.

Tasks:

- Create Vite React TypeScript app.
- Create Cloudflare Worker API package.
- Configure shared TypeScript settings.
- Add lint, format, and test scripts.
- Add local environment docs.
- Add `/api/health` endpoint.

Acceptance:

- frontend dev server runs locally,
- Worker dev server runs locally,
- `/api/health` returns success,
- build command succeeds.

## Phase 1: Database and Seed Data

Goal: make D1 schema real and seed basic data.

Tasks:

- Add D1 migration from [d1-schema.sql](contracts/d1-schema.sql).
- Add seed script for products.
- Add seed/import script for DS division metadata.
- Add local sample DS divisions if full import is not ready.
- Add sample seller/buyer/transporter data.

Acceptance:

- local D1 migrations apply,
- products can be listed,
- DS division metadata can be listed,
- sample match data exists.

## Phase 2: Auth and Current User

Goal: protect business endpoints.

Tasks:

- Implement session mechanism.
- Add `GET /api/me`.
- Add logout.
- Add Google OAuth for production sign-in and keep dev-only login shortcut for local/test.
- Add middleware for protected routes.

Acceptance:

- protected endpoints reject unauthenticated requests,
- current user is derived from session,
- `user_id` from body is ignored/rejected,
- dev shortcuts disabled outside local.

## Phase 3: Catalog and Geography APIs

Goal: support forms and map selector.

Tasks:

- Implement product list/search endpoint.
- Implement DS division metadata endpoint.
- Add GeoJSON asset/API endpoint.
- Add frontend API client hooks.

Acceptance:

- product selector can search products,
- DS division selector can search metadata,
- map can load GeoJSON.

## Phase 4: Seller Offer CRUD

Goal: sellers can create and manage offers.

Tasks:

- Implement seller offer create/update/list/get.
- Implement delivery DS join table updates.
- Implement publish validation.
- Build seller dashboard.
- Build seller offer form.

Acceptance:

- seller can save draft,
- seller can publish valid offer,
- invalid publish shows field errors,
- seller can pause offer,
- seller sees own offers only in management view.

## Phase 5: Buyer Request CRUD

Goal: buyers can create and manage requests.

Tasks:

- Implement buyer request create/update/list/get.
- Implement collection DS join table updates.
- Implement publish validation.
- Build buyer dashboard.
- Build buyer request form.

Acceptance:

- buyer can save draft,
- buyer can publish valid request,
- invalid publish shows field errors,
- buyer can pause request,
- buyer sees own requests only in management view.

## Phase 6: Transport Service CRUD

Goal: transporters can publish coverage.

Tasks:

- Implement transport service create/update/list/get.
- Implement pickup/drop-off/via join table updates.
- Implement publish validation.
- Build transporter dashboard.
- Build transport service form.
- Add recurring weekday UI.

Acceptance:

- transporter can save draft,
- transporter can publish valid service,
- service requires pickup and drop-off DS divisions,
- recurring schedule requires weekday mask.

## Phase 7: Matching Engine

Goal: compute compatibility reports.

Tasks:

- Implement buyer request to seller offer match endpoint.
- Implement seller offer to buyer request match endpoint.
- Implement price compatibility.
- Implement date compatibility.
- Implement quantity compatibility.
- Implement location compatibility.
- Implement transporter suggestion lookup.
- Validate output against matching report schema.

Acceptance:

- product mismatch is excluded,
- product match is included even with price/date/location/quantity gaps,
- buyer max price above seller ask is price match,
- price gap returns exact gap,
- transport-needed location returns transport suggestions when available,
- results are sorted by score and paginated.

## Phase 8: Match Results UI

Goal: users can understand opportunities.

Tasks:

- Build result list page from seller view.
- Build result list page from buyer view.
- Build compatibility chips.
- Build transport suggestions panel.
- Add contact reveal action.

Acceptance:

- every card shows compatibility report,
- mismatches are visible without opening a modal,
- transport needed does not hide opportunity,
- no result appears without same product.

## Phase 9: DS Division Map Selector

Goal: make location selection usable and visual.

Tasks:

- Build reusable map selector.
- Add seller origin/delivery modes.
- Add buyer collection mode.
- Add transporter pickup/drop-off/via modes.
- Add selected list and search fallback.
- Optimize mobile full-screen behavior.

Acceptance:

- selected DS IDs persist correctly,
- list fallback works without map interaction,
- mobile and desktop layouts are usable,
- map errors do not block list fallback.

## Phase 10: Polish, Tests, Deployment

Goal: make MVP shippable.

Tasks:

- Add unit tests for matching.
- Add API tests for validation and auth.
- Add frontend component tests where useful.
- Add Playwright smoke tests for core flows.
- Add Cloudflare deployment config.
- Add GitHub Actions PR quality gate workflow.
- Add GitHub Actions production deployment workflow.
- Configure branch protection so quality gate jobs are required before merge.
- Add staging environment.
- Run accessibility pass.

Acceptance:

- tests pass,
- unit, integration, UI, and E2E test suites exist,
- PR workflow runs all required checks on pull requests targeting `main`,
- PRs cannot merge while required checks are failing,
- production deployment runs automatically after merge to `main`,
- production deploy includes D1 migrations and post-deploy smoke checks,
- staging deploy works,
- seller/buyer/transporter happy paths work,
- critical mismatch scenarios are covered.

The exact CI/CD requirements are defined in [Quality Gates and CI/CD](09-quality-gates-and-cicd.md) and [Quality Gates Contract](contracts/quality-gates.yaml).

## Critical Test Cases

### Product Hard Filter

Given seller product coconut and buyer product rice:

- no match result is returned.

Given seller product coconut and buyer product coconut:

- match result is returned regardless of price/date/location mismatch.

### Price

Seller min Rs. 10, buyer max Rs. 8:

- result visible,
- price status `gap`,
- gap Rs. 2.

Seller min Rs. 10, buyer max Rs. 10:

- result visible,
- price status `matched`.

Seller min Rs. 10, buyer max Rs. 11:

- result visible,
- price status `matched`,
- buyer headroom Rs. 1.

### Quantity

Seller quantity 100, buyer quantity 20:

- quantity status `full`.

Seller quantity 10, buyer quantity 20:

- quantity status `partial`.

### Date

Overlapping date ranges:

- date status `overlap`.

Seller date ends before buyer date starts:

- date status `gap_before`.

Seller date starts after buyer date ends:

- date status `gap_after`.

### Location

Seller side DS set intersects buyer side DS set:

- location status `direct`,
- transport status `not_required`.

Seller side DS set does not intersect buyer side DS set:

- location status `transport_needed`,
- transport lookup runs.

### Transport

One-way transporter pickup intersects seller side and drop-off intersects buyer side:

- transport status `available`.

Bidirectional transporter has pickup/drop-off in reverse:

- transport status `available`.

No transporter connects:

- transport status `not_found`.

## Suggested Initial Tickets

1. Scaffold monorepo/app structure.
2. Add D1 schema migration.
3. Add product and DS seed data.
4. Add Hono API with validation/error envelope.
5. Add seller offer API.
6. Add buyer request API.
7. Add transport service API.
8. Add matching service unit tests.
9. Add frontend dashboards.
10. Add map selector.
11. Add match results UI.
12. Add Cloudflare deployment.
