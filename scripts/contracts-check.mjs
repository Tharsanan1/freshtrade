import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import YAML from 'yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const root = resolve(__dirname, '..');

let failed = false;

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  failed = true;
}

function pass(msg) {
  console.log(`PASS: ${msg}`);
}

// 1. Validate OpenAPI YAML
const openapiPath = resolve(root, 'docs/contracts/api.openapi.yaml');
if (!existsSync(openapiPath)) {
  fail(`OpenAPI contract not found: ${openapiPath}`);
} else {
  try {
    const content = readFileSync(openapiPath, 'utf-8');
    const parsed = YAML.parse(content);
    if (parsed.openapi && parsed.info && parsed.info.version) {
      pass('OpenAPI YAML parses and has required fields');
    } else {
      fail('OpenAPI YAML missing required top-level fields');
    }
  } catch (e) {
    fail(`OpenAPI YAML parse error: ${e.message}`);
  }
}

// 2. Validate matching report JSON Schema
const schemaPath = resolve(root, 'docs/contracts/matching-report.schema.json');
if (!existsSync(schemaPath)) {
  fail(`Matching report schema not found: ${schemaPath}`);
} else {
  try {
    const content = readFileSync(schemaPath, 'utf-8');
    const parsed = JSON.parse(content);
    if (parsed.$schema && parsed.type === 'object' && parsed.required) {
      pass('Matching report JSON schema parses and has required fields');
    } else {
      fail('Matching report JSON schema missing required fields');
    }
  } catch (e) {
    fail(`Matching report JSON schema parse error: ${e.message}`);
  }
}

// 3. Validate quality-gates YAML
const qgPath = resolve(root, 'docs/contracts/quality-gates.yaml');
if (!existsSync(qgPath)) {
  fail(`Quality gates contract not found: ${qgPath}`);
} else {
  try {
    const content = readFileSync(qgPath, 'utf-8');
    const parsed = YAML.parse(content);
    if (parsed.version && parsed.name && parsed.rules && parsed.required_scripts) {
      pass('Quality gates YAML parses and has required fields');
    } else {
      fail('Quality gates YAML missing required fields');
    }
  } catch (e) {
    fail(`Quality gates YAML parse error: ${e.message}`);
  }
}

// 4. Validate D1 SQL (basic parse check)
const d1Path = resolve(root, 'docs/contracts/d1-schema.sql');
if (!existsSync(d1Path)) {
  fail(`D1 schema contract not found: ${d1Path}`);
} else {
  const content = readFileSync(d1Path, 'utf-8');
  const requiredTables = [
    'users',
    'sell_offers',
    'buy_requests',
    'transport_services',
    'ds_divisions',
    'products',
  ];
  let tablesOk = true;
  for (const table of requiredTables) {
    if (!content.includes(`CREATE TABLE IF NOT EXISTS ${table}`)) {
      fail(`D1 schema missing table: ${table}`);
      tablesOk = false;
    }
  }
  if (tablesOk) {
    pass('D1 SQL contains all required tables');
  }
  // Check that the migration set contains the current contract surface
  const migrationPath = resolve(root, 'packages/api/migrations/0001_initial.sql');
  if (!existsSync(migrationPath)) {
    fail('D1 migration file not found');
  } else {
    const migrationsDir = resolve(root, 'packages/api/migrations');
    const migrationFiles = [
      '0001_initial.sql',
      '0002_google_auth.sql',
      '0003_contact_privacy.sql',
      '0004_exchange_deals.sql',
      '0005_deal_security_hardening.sql',
      '0006_standing_orders_and_ratings.sql',
    ];
    const migrationContent = migrationFiles
      .map((file) => readFileSync(resolve(migrationsDir, file), 'utf-8'))
      .join('\n');
    const requiredMigrationFragments = [
      'CREATE TABLE IF NOT EXISTS users',
      'CREATE TABLE IF NOT EXISTS sessions',
      'CREATE TABLE IF NOT EXISTS oauth_states',
      'google_sub',
      'avatar_url',
      'last_login_at',
      'marketplace_email_visible',
      'idx_user_contact_methods_marketplace_channel',
      'CREATE TABLE IF NOT EXISTS trade_deals',
      'pickup_code_attempts',
      'delivery_code_attempts',
      'auto_approve',
      'CREATE TABLE IF NOT EXISTS trade_ratings',
    ];
    for (const fragment of requiredMigrationFragments) {
      if (!migrationContent.includes(fragment)) {
        fail(`D1 migrations missing contract fragment: ${fragment}`);
        tablesOk = false;
      }
    }
    if (tablesOk) {
      pass('D1 migration set contains current contract surface');
    }
  }
}

// 5. Validate domain types TypeScript contract compiles (basic check)
const domainTypesPath = resolve(root, 'docs/contracts/domain-types.ts');
if (!existsSync(domainTypesPath)) {
  fail(`Domain types contract not found: ${domainTypesPath}`);
} else {
  const content = readFileSync(domainTypesPath, 'utf-8');
  if (content.includes('export type') && content.includes('MatchingReport')) {
    pass('Domain types contract contains expected exports');
  } else {
    fail('Domain types contract missing expected exports');
  }
}

if (failed) {
  console.error('\nSome contract checks failed.');
  process.exit(1);
} else {
  console.log('\nAll contract checks passed.');
  process.exit(0);
}
