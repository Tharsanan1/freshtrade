import fs from 'node:fs';

const sourcePath = 'packages/api/wrangler.toml';
const outputPath = 'packages/api/wrangler.production.toml';

const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
if (!databaseId) {
  throw new Error('CLOUDFLARE_D1_DATABASE_ID is required');
}

const databaseName = process.env.CLOUDFLARE_D1_DATABASE_NAME || 'freesandhai-production';
const workerName = process.env.CLOUDFLARE_WORKER_NAME || 'freesandhai-api';
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI;

if (!googleClientId) {
  throw new Error('GOOGLE_CLIENT_ID is required');
}

if (!googleRedirectUri) {
  throw new Error('GOOGLE_REDIRECT_URI is required');
}

let config = fs.readFileSync(sourcePath, 'utf8');
config = config
  .replace(/^name = ".*"$/m, `name = "${workerName}"`)
  .replace(/^APP_ENV = ".*"$/m, 'APP_ENV = "production"')
  .replace(/^database_name = ".*"$/m, `database_name = "${databaseName}"`)
  .replace(/^database_id = ".*"$/m, `database_id = "${databaseId}"`);

if (!/^workers_dev\s*=/m.test(config)) {
  config = config.replace(/^name = ".*"$/m, `name = "${workerName}"\nworkers_dev = false`);
}

config = config.replace(
  /^APP_ENV = "production"$/m,
  `APP_ENV = "production"\nGOOGLE_CLIENT_ID = "${googleClientId}"\nGOOGLE_REDIRECT_URI = "${googleRedirectUri}"`
);

const pagesProjectName = process.env.CLOUDFLARE_PAGES_PROJECT_NAME || 'freshtrade';

fs.writeFileSync(outputPath, config);

const pagesConfigPath = 'wrangler.toml';
if (fs.existsSync(pagesConfigPath)) {
  const pagesConfig = fs.readFileSync(pagesConfigPath, 'utf8');
  const nextPagesConfig = pagesConfig
    .replace(/^name = ".*"$/m, `name = "${pagesProjectName}"`)
    .replace(/^service = ".*"$/m, `service = "${workerName}"`);
  if (nextPagesConfig !== pagesConfig) {
    fs.writeFileSync(pagesConfigPath, nextPagesConfig);
  }
}
