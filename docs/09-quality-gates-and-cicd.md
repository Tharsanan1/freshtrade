# Quality Gates and CI/CD

Testing and deployment automation are hard product contracts for FreshTrade.

An implementation is incomplete if it does not include unit tests, integration tests, UI tests, E2E tests, GitHub Actions quality gates, and automatic production deployment after merges to `main`.

## Non-Negotiable Rules

- Every pull request targeting `main` must run the full quality gate.
- The full quality gate must include unit tests, integration tests, UI tests, and E2E tests.
- A pull request must not be mergeable when any required quality gate job fails.
- Main branch deployments must be automatic after a PR is merged.
- Deployment must run through GitHub Actions.
- Deployment must fail loudly if build, migration, deploy, or smoke checks fail.
- PR workflows must not use production secrets.
- Agents must not delete, skip, or weaken tests to make a PR pass.

## Local-First Test Execution

All tests must run locally without production Cloudflare access.

- Unit tests run offline against local code.
- Integration tests use a local D1 database (Miniflare / Wrangler local).
- UI tests run in a local jsdom or happy-dom environment.
- E2E tests start the local Worker dev server and local Vite frontend, then run against local URLs.

PR quality gate workflows must not depend on production Cloudflare secrets or deployed services.
Test data must be deterministic and seeded locally for every test run.

## Required Test Layers

### Unit Tests

Purpose: verify pure logic without network, browser, or real database dependencies.

Required coverage:

- price compatibility,
- date overlap and date gap calculation,
- quantity compatibility,
- location set intersection,
- transporter compatibility,
- score calculation,
- matching report label generation,
- Zod/domain validation helpers,
- weekday mask helpers.

Recommended tools:

- Vitest
- TypeScript

Required command:

```bash
npm run test:unit
```

### Integration Tests

Purpose: verify API, D1, auth middleware, migrations, and repositories working together.

Required coverage:

- D1 migrations apply cleanly,
- product catalog endpoints,
- DS division metadata endpoints,
- seller offer CRUD and publish validation,
- buyer request CRUD and publish validation,
- transport service CRUD and publish validation,
- match endpoints with seeded data,
- contact reveal authorization,
- protected endpoints reject unauthenticated requests,
- owner-only endpoints reject other users.

Recommended tools:

- Vitest
- Miniflare or Wrangler local D1
- Hono test client or fetch-based Worker tests

Required command:

```bash
npm run test:integration
```

### UI Tests

Purpose: verify React components and user-facing states without full browser E2E cost.

Required coverage:

- role switcher,
- seller offer form validation,
- buyer request form validation,
- transport service form validation,
- compatibility chips,
- match result card ordering and labels,
- map selector state transitions,
- non-map DS division search/list fallback,
- contact reveal UI states,
- loading, empty, and error states.

Recommended tools:

- Vitest
- React Testing Library
- jsdom or happy-dom
- axe accessibility checks for critical components

Required command:

```bash
npm run test:ui
```

### E2E Tests

Purpose: verify full user flows in a real browser.

Local execution: E2E tests must start the local API and local web server automatically and run against local URLs.

Required coverage:

- user signs in through test auth or staging-safe auth,
- seller creates and publishes coconut offer,
- buyer creates coconut request below seller price and sees price gap,
- buyer updates max price above seller price and sees price match,
- location mismatch still appears as transport needed,
- transporter creates service connecting seller and buyer DS divisions,
- buyer/seller match view shows transporter suggestion,
- contact reveal works for logged-in user,
- logged-out user cannot reveal private contact details,
- product mismatch is never shown in match results.

Recommended tools:

- Playwright
- Chromium minimum
- seeded local/staging test database

Required command:

```bash
npm run test:e2e
```

## Static Quality Checks

Every PR must also run:

```bash
npm run lint
npm run format:check
npm run typecheck
npm run build
npm run contracts:check
```

`contracts:check` must validate:

- OpenAPI YAML parses,
- JSON schemas parse,
- D1 schema applies to SQLite/D1 locally,
- domain TypeScript contract compiles,
- generated API/client types are up to date if generation is used.

## Required NPM Scripts

The repository must provide these root commands:

```json
{
  "scripts": {
    "lint": "...",
    "format:check": "...",
    "typecheck": "...",
    "build": "...",
    "contracts:check": "...",
    "test": "...",
    "test:unit": "...",
    "test:integration": "...",
    "test:ui": "...",
    "test:e2e": "...",
    "test:ci": "..."
  }
}
```

`npm run test:ci` must run all test layers or orchestrate them in CI.

## Coverage Requirements

Minimum coverage for MVP:

- overall line coverage: 80 percent,
- overall branch coverage: 75 percent,
- matching engine line coverage: 95 percent,
- matching engine branch coverage: 90 percent.

Coverage thresholds may be raised later. They must not be lowered without updating this contract and getting human approval.

## GitHub Actions Workflows

The implementation must create these workflow files:

```text
.github/workflows/pr-quality-gate.yml
.github/workflows/deploy-production.yml
```

Contract templates are provided here:

```text
docs/contracts/github-actions/pr-quality-gate.template.yml
docs/contracts/github-actions/deploy-production.template.yml
```

Agents must copy/adapt these into `.github/workflows/` when the app scaffold and package scripts exist. Do not leave them only as documentation in a completed implementation.

Optional but recommended:

```text
.github/workflows/deploy-preview.yml
```

### PR Quality Gate

Workflow file:

```text
.github/workflows/pr-quality-gate.yml
```

Trigger:

```yaml
on:
  pull_request:
    branches: [main]
```

Required jobs:

- `contracts`
- `lint`
- `typecheck`
- `build`
- `unit-tests`
- `integration-tests`
- `ui-tests`
- `e2e-tests`

The workflow must:

- install dependencies from lockfile,
- use the project Node.js version,
- cache dependencies where safe,
- run all required commands,
- upload test reports and Playwright artifacts on failure,
- avoid production secrets,
- fail the PR when any required job fails.

### Production Deployment

Workflow file:

```text
.github/workflows/deploy-production.yml
```

Trigger:

```yaml
on:
  push:
    branches: [main]
```

This trigger covers the required behavior: when a PR is merged into `main`, GitHub emits a push to `main`, and production deployment starts automatically.

Required jobs:

- `deployment-config`
- `predeploy-quality`
- `deploy-production`
- `post-deploy-smoke`

The workflow must:

- validate every required production value before deployment,
- install dependencies from lockfile,
- run at least build, typecheck, and contract checks before deploy,
- apply production D1 migrations,
- deploy the Cloudflare Worker,
- deploy the Cloudflare Pages app,
- run smoke checks against the deployed production URL,
- fail if any step fails.

Required production secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_D1_DATABASE_ID`
- `CLOUDFLARE_PAGES_PROJECT_NAME`
- `CLOUDFLARE_WORKER_NAME`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `PRODUCTION_BASE_URL`

Store these values in the GitHub `production` environment. The `deployment-config` job receives only boolean presence flags, reports every missing value together before the deployment job starts, and remains subject to the environment's protection rules. `CLOUDFLARE_D1_DATABASE_NAME` is optional and defaults to `freesandhai-production`.

## Branch Protection Contract

The repository must configure branch protection for `main`.

Required settings:

- require pull request before merging,
- require status checks to pass before merging,
- require branches to be up to date before merging,
- require the PR quality gate jobs listed above,
- disallow force pushes,
- disallow deleting `main`.

Recommended settings:

- require at least one approving review,
- require conversation resolution before merge,
- prevent bypassing by administrators unless emergency process is documented.

## Test Data Contract

Automated tests must seed deterministic data.

Required seed cases:

- seller coconut offer at Rs. 10,
- buyer coconut request at Rs. 8,
- buyer coconut request at Rs. 11,
- seller rice offer to prove product hard filter,
- transporter that connects a seller-side DS division to a buyer-side DS division,
- transporter with non-matching route to prove filtering.

E2E tests must not depend on production data.

## Deployment Safety

Production deployment must:

- use production GitHub Environment secrets,
- never run against PR branches,
- apply D1 migrations before Worker deploy if the new Worker requires schema changes,
- run post-deploy smoke checks,
- preserve rollback notes in workflow output or release notes.

Post-deploy smoke checks must include:

- production health endpoint,
- frontend reachable,
- product catalog endpoint reachable,
- non-mutating match endpoint or seeded/staging-only smoke where production seed is not appropriate.

## Agent Acceptance Checklist

Before an agent marks implementation complete, it must confirm:

- `npm run test:unit` passes.
- `npm run test:integration` passes.
- `npm run test:ui` passes.
- `npm run test:e2e` passes.
- `npm run test:ci` passes.
- GitHub Actions PR quality gate exists.
- GitHub Actions production deploy exists.
- Branch protection requirements are documented for repository setup.
- Deployment is automatic on merge to `main`.
