# Agent Build Brief

This document is the first file an implementation agent must read. It defines the project goal, required stack, build order, and non-negotiable contracts.

## Product Goal

Build a Sri Lanka focused product marketplace where:

- A seller publishes an offer to sell a product.
- A buyer publishes a request to buy the same product.
- A transporter publishes service coverage between DS divisions.
- The platform shows product-relevant opportunities even when price, date, quantity, or location do not fully match.
- The platform explains exactly what matches and what does not match.
- The platform suggests transporters when a seller and buyer are product-relevant but location is not directly compatible.

## Critical Matching Rule

`product_id` is the only hard match filter.

If the product does not match, do not show the result.

If the product matches, show the result with a compatibility report, even when:

- price does not match,
- date ranges do not overlap,
- quantity is only partially available,
- seller and buyer locations do not directly align,
- no transporter is currently available.

Do not implement a binary "matched / not matched" system. Implement product-relevant results with structured mismatch explanations.

## Required Stack

Use this stack unless a later human decision changes it:

- Language: TypeScript
- Frontend: React + Vite
- API: Cloudflare Workers
- API router: Hono
- Database: Cloudflare D1
- ORM/query builder: Drizzle ORM for D1, or direct typed SQL if Drizzle blocks progress
- Validation: Zod
- Forms: React Hook Form + Zod resolver
- Async UI state: TanStack Query
- Map: Leaflet or MapLibre GL using DS division GeoJSON
- Styling: Tailwind CSS or a small CSS system with design tokens
- Deployment: Cloudflare Pages for frontend, Cloudflare Workers for API

Do not introduce a long-running server, container, or always-on database for the MVP.

## Build Order

1. Create the app scaffold.
2. Add Cloudflare Worker API with health check.
3. Add D1 schema and migrations.
4. Add product and DS division seed import.
5. Add authentication/session shell.
6. Add seller offer CRUD.
7. Add buyer request CRUD.
8. Add transporter service CRUD.
9. Add matching API.
10. Add role dashboards.
11. Add DS division map selector.
12. Add search/result views with compatibility breakdowns.
13. Add test coverage and deployment configuration.
14. Add GitHub Actions quality gate workflows.
15. Add automatic production deployment workflow for merges to `main`.

## Contracts To Follow

Implementation must conform to:

- [OpenAPI Contract](contracts/api.openapi.yaml)
- [D1 Schema Contract](contracts/d1-schema.sql)
- [Matching Report JSON Schema](contracts/matching-report.schema.json)
- [Domain TypeScript Contract](contracts/domain-types.ts)
- [Quality Gates Contract](contracts/quality-gates.yaml)
- [Quality Gates and CI/CD](09-quality-gates-and-cicd.md)

When code and docs conflict, stop and update the docs first. The contracts are the source of truth for agents.

## MVP Scope

MVP includes:

- Account/session support.
- One user can act as seller, buyer, and transporter.
- Product catalog selection.
- Seller offer creation and listing.
- Buyer request creation and listing.
- Transporter service creation and listing.
- DS division based location selection.
- Search and match results for product-relevant opportunities.
- Compatibility report for every shown result.
- Transporter suggestions for location gaps.
- Logged-in contact discovery.

MVP does not include:

- Payment collection.
- Escrow.
- In-app delivery booking.
- Order fulfillment workflows.
- In-app chat.
- Dynamic road routing.
- Live vehicle tracking.
- Auction closing rules.
- Inventory reservation.
- Admin moderation console beyond simple seed/admin scripts.

## Naming Rules

Use these terms consistently:

- Seller offer: a seller's intent to sell product.
- Buyer request: a buyer's intent to buy product.
- Transport service: a transporter's published pickup/drop-off coverage.
- Compatibility report: structured explanation of what aligns and what does not.
- Product-relevant result: a seller/buyer pair with the same `product_id`.
- Direct location match: seller available location intersects buyer collection/receiving location.
- Transport-needed match: product matches but direct location does not align.

Avoid using "bid" alone in database/API names because it is ambiguous. Use `sell_offer` and `buy_request`.

## Acceptance Gates

The implementation is not acceptable until all gates pass:

- Product mismatch never appears in match/search results.
- Product match always appears with mismatch details, unless the listing is inactive/deleted/private.
- A buyer willing to pay more than the seller's minimum is a price match.
- A buyer offering less than seller minimum still appears with a price gap.
- Non-overlapping date ranges still appear with a date gap.
- Partial quantity appears as partial, not hidden.
- Location mismatch appears as transport needed.
- Transport services are suggested when pickup/drop-off coverage can connect the seller side to the buyer side.
- DS division selection persists by stable DS division IDs, not by display names.
- All create/update endpoints validate input and return field-level errors.
- The app works on mobile and desktop.
- Unit tests, integration tests, UI tests, and E2E tests are implemented and runnable locally.
- Every pull request into `main` runs the full quality gate in GitHub Actions.
- A pull request cannot be merged unless all required quality gate jobs pass.
- A merge to `main` automatically deploys production through GitHub Actions.
- Production deployment applies D1 migrations, deploys the Worker/Pages app, and runs post-deploy smoke checks.

## Testing And CI/CD Hard Contract

Testing and CI/CD are mandatory product requirements, not engineering extras.

Required test layers:

- Unit tests for pure business logic, validation, scoring, dates, prices, and matching reports.
- Integration tests for Worker API routes, D1 migrations, repositories, auth middleware, and matching queries.
- UI tests for React components, forms, map selection fallback, validation states, and accessibility-critical behavior.
- E2E tests for full seller, buyer, transporter, match discovery, transport suggestion, and contact reveal flows.

Required GitHub Actions behavior:

- On every pull request targeting `main`, run lint, formatting check, typecheck, build, contract validation, unit tests, integration tests, UI tests, and E2E tests.
- Treat those jobs as required branch-protection checks.
- Do not use production secrets in PR workflows.
- On every merge to `main`, run production deployment automatically.
- Deployment must fail if build, migration, deploy, or smoke check fails.

See [Quality Gates and CI/CD](09-quality-gates-and-cicd.md) and [Quality Gates Contract](contracts/quality-gates.yaml).

## Local-First Development Contract

Local development and local testing are hard product contracts.
Despite targeting Cloudflare Workers, every developer must be able to run and test everything locally without production Cloudflare access.

Required local capabilities:

- Local Worker dev server.
- Local Vite frontend dev server.
- Local D1 database with migrations applied locally.
- Deterministic local seed data for development and tests.
- Unit, integration, UI, and E2E tests runnable locally.
- E2E tests start the local API and local web server automatically.

No implementation may require production Cloudflare infrastructure for local development, local testing, or PR quality gate runs.

## Data Safety Rules

- Store money as integer cents in `*_lkr_cents` fields.
- Store dates as ISO `YYYY-MM-DD` strings in Sri Lanka local calendar semantics.
- Store timestamps as UTC ISO strings.
- Store DS division membership in join tables.
- Do not store map geometry repeatedly in offers or requests.
- Do not match products by raw text.
- Do not expose private contact details to logged-out users.

## Development Environments

Use three environments:

- `local`: local D1 database, seeded test data, dev auth shortcuts allowed.
- `staging`: Cloudflare preview/staging, realistic auth, non-production data.
- `production`: real domain, production D1, no dev shortcuts.

## Minimal Test Seed

Seed at least:

- Product: coconut, unit `piece`.
- Product: rice, unit `kg`.
- DS divisions: enough adjacent and non-adjacent sample divisions for local development if full import is not ready.
- One seller offer for coconuts at Rs. 10.
- One buyer request for coconuts at Rs. 8.
- One buyer request for coconuts at Rs. 11.
- One transporter service that connects a seller-side DS division to a buyer-side DS division.

## Agent Output Expectations

Every implementation agent should report:

- files changed,
- commands run,
- tests run,
- known gaps,
- screenshots for meaningful UI changes,
- whether contracts were changed.
