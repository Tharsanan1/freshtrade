import { pathToFileURL } from 'node:url';

export const REQUIRED_PRODUCTION_CONFIG = [
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_D1_DATABASE_ID',
  'CLOUDFLARE_PAGES_PROJECT_NAME',
  'CLOUDFLARE_WORKER_NAME',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'PRODUCTION_BASE_URL',
];

export function findMissingProductionConfig(env) {
  return REQUIRED_PRODUCTION_CONFIG.filter(
    (name) => env[`HAS_${name}`]?.trim().toLowerCase() !== 'true'
  );
}

const isDirectRun = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  const missing = findMissingProductionConfig(process.env);

  if (missing.length > 0) {
    console.error(
      `Production deployment is not configured. Add these secrets to the GitHub production environment:\n${missing
        .map((name) => `- ${name}`)
        .join('\n')}`
    );
    process.exitCode = 1;
  } else {
    console.log('Production deployment configuration is complete.');
  }
}
