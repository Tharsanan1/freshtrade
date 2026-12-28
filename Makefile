.DEFAULT_GOAL := help

NPM ?= npm
NPX ?= npx

.PHONY: help
help: ## Show all documented make targets.
	@awk 'BEGIN {FS = ":.*##"; printf "\nFreeSandhai commands:\n\n"} /^[a-zA-Z0-9_.-]+:.*##/ { printf "  %-22s %s\n", $$1, $$2 } END { printf "\nUse make <target>. See docs/11-makefile-commands.md for details.\n\n" }' $(MAKEFILE_LIST)

.PHONY: install
install: ## Install dependencies from package-lock.json.
	$(NPM) ci

.PHONY: dev
dev: ## Show the local development server commands.
	@echo "Run these in separate terminals:"
	@echo "  make dev-api"
	@echo "  make dev-web"

.PHONY: dev-api
dev-api: ## Start the local Cloudflare Worker API.
	$(NPM) run dev:api

.PHONY: dev-web
dev-web: ## Start the local Vite web app.
	$(NPM) run dev:web

.PHONY: db-setup
db-setup: ## Apply local D1 migrations and seed data.
	$(NPM) run db:setup

.PHONY: db-reset
db-reset: ## Reset the local D1 database.
	$(NPM) run db:reset

.PHONY: db-migrate
db-migrate: ## Apply local D1 migrations only.
	$(NPM) run db:migrate

.PHONY: db-seed
db-seed: ## Seed the local D1 database only.
	$(NPM) run db:seed

.PHONY: contracts
contracts: ## Check machine-readable product, API, schema, and CI contracts.
	$(NPM) run contracts:check

.PHONY: audit
audit: ## Run the critical dependency security audit.
	$(NPM) run security:audit

.PHONY: lint
lint: ## Run ESLint.
	$(NPM) run lint

.PHONY: format
format: ## Format the repository with Prettier.
	$(NPM) run format

.PHONY: format-check
format-check: ## Check formatting without changing files.
	$(NPM) run format:check

.PHONY: typecheck
typecheck: ## Run TypeScript checks for all workspaces.
	$(NPM) run typecheck

.PHONY: build
build: ## Build all workspaces.
	$(NPM) run build

.PHONY: test
test: ## Run the default Vitest suite.
	$(NPM) test

.PHONY: test-unit
test-unit: ## Run unit tests.
	$(NPM) run test:unit

.PHONY: test-integration
test-integration: ## Run API and database integration tests.
	$(NPM) run test:integration

.PHONY: test-ui
test-ui: ## Run React UI tests.
	$(NPM) run test:ui

.PHONY: test-e2e
test-e2e: ## Run Playwright end-to-end tests.
	$(NPM) run test:e2e

.PHONY: test-coverage
test-coverage: ## Generate unit, integration, and UI coverage reports.
	$(NPM) run test:coverage

.PHONY: test-ci
test-ci: ## Run the full local quality gate used before deployment.
	$(NPM) run test:ci

.PHONY: playwright-install
playwright-install: ## Install the Playwright Chromium browser and OS dependencies.
	$(NPX) playwright install --with-deps chromium

.PHONY: screenshots
screenshots: ## Capture design review screenshots with Playwright.
	$(NPX) playwright test e2e/screenshot-forms.spec.ts e2e/marketplace-screenshots.spec.ts

.PHONY: smoke-production
smoke-production: ## Run production smoke checks against PRODUCTION_BASE_URL.
	$(NPM) run smoke:production

.PHONY: clean-artifacts
clean-artifacts: ## Remove generated local reports and build outputs.
	rm -rf coverage playwright-report test-results packages/web/dist packages/api/dist
