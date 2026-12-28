# FreshTrade Test Strategy

This project treats testing as a product contract. A feature is not complete unless the relevant
tests are added and the automated gates pass locally and in GitHub Actions.

## Required Test Layers

### Contract Checks

Purpose: keep product, API, schema, and CI contracts from drifting away from implementation.

Command:

```sh
npm run contracts:check
# or
make contracts
```

Coverage:

- OpenAPI contract parses and has required metadata.
- Matching report JSON schema parses.
- Quality gates contract parses.
- D1 schema contract matches the first migration.
- Domain type contract contains expected exports.

### Security Audit

Purpose: block critical dependency advisories in CI.

Command:

```sh
npm run security:audit
# or
make audit
```

Current policy:

- Critical advisories fail CI.
- High/moderate advisories are visible in the audit output but are not blocking until their fixes
  are intentionally upgraded and verified.

### Static Quality

Purpose: catch invalid syntax, unsafe TypeScript drift, formatting drift, and build failures before
runtime tests.

Commands:

```sh
npm run lint
npm run format:check
npm run typecheck
npm run build
# or
make lint
make format-check
make typecheck
make build
```

### Unit Tests

Purpose: validate pure business rules and automation contracts quickly.

Command:

```sh
npm run test:unit
# or
make test-unit
```

Coverage:

- Matching engine rules.
- Price, quantity, date, location, and transporter compatibility.
- Match ordering and tiebreaks.
- Match readiness issue counting across price, quantity, dates, and resolved or unresolved handoff.
- Health endpoint smoke behavior.
- GitHub workflow and quality-gate contract behavior.
- Design-system token integrity: every CSS custom-property reference resolves to a declaration.
- Shared web API failure language, including preserved actionable application guidance and sanitized
  5xx and browser-network errors.
- Marketplace URL parsing and canonicalization, including strict scalar allowlists, safe repeated
  IDs, mode-specific normalization, unrelated-query preservation, default omission, page state, and
  exact rupee-to-cents conversion.

### Integration Tests

Purpose: validate API behavior against the local in-memory D1-compatible test database.

Command:

```sh
npm run test:integration
# or
make test-integration
```

Coverage:

- D1 migration and seed idempotency.
- Auth/session endpoints.
- Product and DS division APIs.
- Seller offer CRUD/publish/pause/unpause/soft-delete behavior, including ownership and invisibility.
- Buyer request CRUD/publish/pause/unpause/soft-delete behavior, including ownership and invisibility.
- Transport service CRUD/publish/pause/unpause/soft-delete behavior, including ownership and invisibility.
- Matching endpoints.
- Marketplace filters and contact reveal rules.
- Private-by-default contact settings, canonical phone storage, idempotent replacement, channel
  removal, and owner-approved reveal filtering.
- Listing expiry and renewal: Asia/Colombo today via a shared `TEST_CURRENT_DATE` test-env helper,
  strict inclusive end-date boundary, the hourly scheduled expiry sweep across all three tables
  (including paused records) and its idempotency, defense-in-depth invisibility (marketplace,
  contact reveal, matching candidates, and owner-source `409 CONFLICT`) before the sweep,
  publish-path validation rejections (create/publish/unpause/date-PATCH) with `VALIDATION_ERROR`
  on the domain end-date field while drafts keep their semantics, and successful and rejected
  renewal for seller offers, buyer requests, and transport services.

### UI Tests

Purpose: validate React behavior with mocked API responses.

Command:

```sh
npm run test:ui
# or
make test-ui
```

Coverage:

- Unauthenticated marketplace landing.
- Google sign-in UI behavior.
- Official Google asset selection and matching accessible names and markup.
- Local/test-only developer sign-in behavior.
- Seller, buyer, and transporter validation states.
- DS selector map/list behavior.
- Match card labels.
- Fact-derived match readiness, including high-scoring opportunities with unresolved handoff and
  distinct price, quantity, date, and handoff issue counts.
- Contact intent allowlisting, sign-in continuity, modal focus containment/recovery, retry states, and
  safe direct contact links.
- Account-menu contact settings, independent channel toggles, exact update payloads, field-level
  server validation, no-public-method warning, and focus restoration.
- Marketplace infrastructure failure recovery with one plain-language message and no raw HTTP,
  upstream, or browser-network diagnostics.
- Cross-year marketplace and match ranges, including both endpoint years, typographic separators,
  semantic date values, and shared formatter parity.
- Allowlisted primary-view parsing and canonical URLs, fresh-load workspace restoration, history
  traversal state changes, active-navigation semantics, and one-time intent cleanup.
- Shareable marketplace searches restored from URL state, successful-only URL replacement, failed
  search coherence, broad-product expansion after catalog loading, and contact-return preservation.
- Owner delete confirmation, pending/error states, focus containment/recovery, and immediate dashboard
  updates for all three personas.

### End-To-End Tests

Purpose: validate real browser behavior against local API, local web app, local D1 migrations, and
seeded data.

Command:

```sh
npm run test:e2e
# or
make test-e2e
```

Coverage:

- Seller, buyer, and transporter dashboard flows.
- Mobile owner deletion from confirmation through durable API removal and focus recovery.
- Signed-out marketplace contact through developer sign-in, exact-listing reveal, direct mobile
  actions, 320 CSS pixel overflow checks, and invoking-control focus recovery.
- Mobile account contact opt-in through durable API storage and a subsequent privacy-safe reveal.
- Match visibility and mismatch labels.
- Mobile match-summary reflow at 320 CSS pixels, including full-width counterpart and commercial
  text, a two-line maximum for the reference match, truthful readiness placement after the summary,
  and no horizontal overflow while every compatibility signal remains visible.
- Mobile product drill-down at 320 CSS pixels, including neutral replacement-row hover and an
  explicit ring, check icon, and pressed state only for the selected product.
- Mobile unstructured marketplace failures at 320 CSS pixels, including plain recovery language,
  suppression of technical response details, retry success, and no false zero-result state.
- The seeded year-long transport range at 320 CSS pixels, including both visible endpoint years,
  semantic dates, and no horizontal overflow.
- Mobile modal placement regressions.
- Local and production signed-out headers at 320 CSS pixels, including one-row layout, official
  responsive Google assets, horizontal overflow, and 44 CSS pixel touch targets.
- The action-specific signed-out creation handoff at 320 by 568 CSS pixels, including sticky-header
  and fixed-navigation clearance, two-line title limit, flat mobile hierarchy, no transient footer or
  document scroll, 44 CSS pixel pressed targets, and preservation of the desktop card hierarchy.
- Real mobile browser Back and Forward traversal across Browse, Seller, and Buyer, followed by a
  reloadable workspace deep link, preservation of the Browse search URL, correct `aria-current`
  state, and no 320 CSS pixel overflow.
- Direct and reloaded 320 CSS pixel marketplace links with listing type, broad product, rupee price
  range, and sorting, including the same expanded API query, visible filter summary, nonzero seeded
  results, and no horizontal overflow.
- Deep-scroll 320 CSS pixel marketplace browsing with active filters: compact listing-type and filter
  controls pinned immediately below the application header, 44 CSS pixel targets, a maximum 64 CSS
  pixel control-bar height, unchanged document height, one persistent control set, hidden non-scope
  summary detail, visible filter count, bidirectional keyboard-focus retention, and successful scope
  changes focused below both sticky bars.
- Real DS selector map rendering and selection behavior.
- Local API and web server startup through Playwright `webServer`.

### Visual Screenshot Tests

Purpose: capture UI layout states for manual review and future visual regression expansion.

Command:

```sh
npx playwright test e2e/screenshot-forms.spec.ts e2e/marketplace-screenshots.spec.ts
# or
make screenshots
```

Coverage:

- Mobile seller, buyer, and transporter forms.
- Marketplace hero, filters, and summary sections across target breakpoints.

These screenshot tests are intentionally not part of the blocking PR gate yet because the repo does
not currently use image diff assertions. They are still useful for design review.

### Coverage Reports

Purpose: generate coverage artifacts for all Vitest layers.

Command:

```sh
npm run test:coverage
# or
make test-coverage
```

Outputs:

- `coverage/unit`
- `coverage/integration`
- `coverage/ui`

## CI Contracts

### Pull Requests

Workflow:

```text
.github/workflows/pr-quality-gate.yml
```

Trigger:

- Every pull request targeting `main`.

Required jobs:

- `contracts`
- `security-audit`
- `lint`
- `typecheck`
- `build`
- `unit-tests`
- `integration-tests`
- `ui-tests`
- `e2e-tests`

### Main Branch

Workflow:

```text
.github/workflows/deploy-production.yml
```

Trigger:

- Every push to `main`.

Behavior:

- Runs the full local CI command with Playwright Chromium installed.
- Deploys D1 migrations.
- Deploys Cloudflare Worker.
- Deploys Cloudflare Pages.
- Runs production smoke checks.

## Local Full Gate

Before pushing significant work, run:

```sh
npm run test:ci
# or
make test-ci
```

This is the closest local equivalent of the PR and predeploy quality gates.
