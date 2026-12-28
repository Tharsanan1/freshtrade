import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import YAML from 'yaml';
import playwrightConfig from '../../playwright.config';

const root = resolve(__dirname, '../..');

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(resolve(root, path), 'utf-8')) as T;
}

function readYaml<T>(path: string): T {
  return YAML.parse(readFileSync(resolve(root, path), 'utf-8')) as T;
}

type PackageJson = {
  scripts: Record<string, string>;
};

type Workflow = {
  name: string;
  on: Record<string, { branches?: string[]; 'branches-ignore'?: string[] }> | string[];
  jobs: Record<
    string,
    {
      environment?: string;
      needs?: string | string[];
      steps: Array<{
        env?: Record<string, string>;
        run?: string;
        uses?: string;
        with?: Record<string, string>;
      }>;
    }
  >;
};

function workflowEvents(workflow: Workflow) {
  return workflow.on as Record<string, { branches?: string[]; 'branches-ignore'?: string[] }>;
}

function runCommands(job: Workflow['jobs'][string]) {
  return job.steps.map((step) => step.run).filter(Boolean);
}

describe('quality gate scripts', () => {
  const packageJson = readJson<PackageJson>('package.json');
  const scripts = packageJson.scripts;

  test('test:ci is the single local command for the full required gate', () => {
    const required = [
      'contracts:check',
      'security:audit',
      'lint',
      'format:check',
      'typecheck',
      'build',
      'test:unit',
      'test:integration',
      'test:ui',
      'test:e2e',
    ];

    for (const script of required) {
      expect(scripts).toHaveProperty(script);
      expect(scripts['test:ci']).toContain(`npm run ${script}`);
    }
  });

  test('coverage command runs all Vitest layers with coverage enabled', () => {
    expect(scripts['test:coverage']).toContain('npm run test:unit -- --coverage');
    expect(scripts['test:coverage']).toContain('npm run test:integration -- --coverage');
    expect(scripts['test:coverage']).toContain('npm run test:ui -- --coverage');
  });

  test('security audit blocks critical advisories', () => {
    expect(scripts['security:audit']).toBe('npm audit --audit-level=critical');
  });

  test('browser tests run serially against the shared local D1 database', () => {
    expect(playwrightConfig.workers).toBe(1);
  });
});

describe('pull request workflow contract', () => {
  const workflow = readYaml<Workflow>('.github/workflows/pr-quality-gate.yml');
  const events = workflowEvents(workflow);

  test('runs on pull requests targeting main and pushes to non-main branches', () => {
    expect(events.pull_request.branches).toContain('main');
    expect(events.push['branches-ignore']).toContain('main');
  });

  test('local pre-push git hook gates pushes with npm run test:ci', () => {
    const hook = readFileSync(resolve(root, '.githooks/pre-push'), 'utf-8');
    expect(hook).toContain('npm run test:ci');
  });

  test('contains every required quality job', () => {
    const requiredJobs = [
      'contracts',
      'security-audit',
      'lint',
      'typecheck',
      'build',
      'unit-tests',
      'integration-tests',
      'ui-tests',
      'e2e-tests',
    ];

    for (const job of requiredJobs) {
      expect(workflow.jobs).toHaveProperty(job);
    }
  });

  test('each PR job installs from the lockfile before running checks', () => {
    for (const [jobName, job] of Object.entries(workflow.jobs)) {
      expect(runCommands(job), `${jobName} should run npm ci`).toContain('npm ci');
    }
  });

  test('does not reference production Cloudflare secrets', () => {
    const serialized = JSON.stringify(workflow);
    expect(serialized).not.toContain('CLOUDFLARE_API_TOKEN');
    expect(serialized).not.toContain('CLOUDFLARE_ACCOUNT_ID');
    expect(serialized).not.toContain('CLOUDFLARE_D1_DATABASE_ID');
    expect(serialized).not.toContain('PRODUCTION_BASE_URL');
  });

  test('E2E job installs Chromium and uploads failure artifacts', () => {
    const job = workflow.jobs['e2e-tests'];
    expect(runCommands(job)).toContain('npx playwright install --with-deps chromium');
    expect(JSON.stringify(job)).toContain('playwright-report');
    expect(JSON.stringify(job)).toContain('test-results');
  });
});

describe('production deployment workflow contract', () => {
  const workflow = readYaml<Workflow>('.github/workflows/deploy-production.yml');
  const events = workflowEvents(workflow);

  test('runs on every push to main and supports manual dispatch', () => {
    expect(events.push.branches).toContain('main');
    expect('workflow_dispatch' in events).toBe(true);
  });

  test('runs full quality gate before deployment', () => {
    expect(runCommands(workflow.jobs['predeploy-quality'])).toContain('npm run test:ci');
    expect(workflow.jobs['deploy-production'].needs).toContain('predeploy-quality');
    expect(workflow.jobs['deploy-production'].needs).toContain('deployment-config');
  });

  test('deploys D1 migrations, reference data, Worker, Pages, and production smoke checks', () => {
    const deployCommands = runCommands(workflow.jobs['deploy-production']).join('\n');
    expect(deployCommands).toContain('npm run build');
    expect(deployCommands).toContain('wrangler d1 migrations apply DB');
    expect(deployCommands).toContain(
      'wrangler d1 execute DB --remote --yes --file=packages/api/scripts/reference-data.sql'
    );
    expect(deployCommands).toContain('wrangler deploy');
    expect(deployCommands).toContain('wrangler secret put GOOGLE_CLIENT_SECRET');
    expect(deployCommands).toContain('wrangler pages deploy');
    expect(deployCommands).toContain('--commit-dirty=true');

    const proxyFn = readFileSync(resolve(root, 'functions/api/[[path]].ts'), 'utf-8');
    expect(proxyFn).toContain('context.env.API.fetch(context.request)');

    const pagesWrangler = readFileSync(resolve(root, 'wrangler.toml'), 'utf-8');
    expect(pagesWrangler).toContain('pages_build_output_dir = "packages/web/dist"');
    expect(pagesWrangler).toContain('binding = "API"');
    expect(pagesWrangler).toContain('service = "freesandhai-api"');

    const referenceSql = readFileSync(
      resolve(root, 'packages/api/scripts/reference-data.sql'),
      'utf-8'
    );
    expect(referenceSql).not.toMatch(
      /\b(users|user_contact_methods|sell_offers|buy_requests|transport_services)\b/
    );

    expect(runCommands(workflow.jobs['post-deploy-smoke'])).toContain('npm run smoke:production');
    expect(workflow.jobs['post-deploy-smoke'].needs).toContain('deploy-production');
  });

  test('validates every required production value before deployment', () => {
    const configJob = workflow.jobs['deployment-config'];
    const validateStep = configJob.steps.find(
      (step) => step.run === 'node scripts/check-production-config.mjs'
    );
    const required = [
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

    expect(validateStep).toBeDefined();
    for (const name of required) {
      expect(validateStep?.env).toHaveProperty(`HAS_${name}`, `\${{ secrets.${name} != '' }}`);
    }
    expect(configJob.environment).toBe('production');
    expect(workflow.jobs['post-deploy-smoke'].environment).toBe('production');
  });
});

describe('quality gates contract document', () => {
  const contract = readYaml<{
    required_scripts: string[];
    pull_request_workflow: { required_jobs: string[] };
    production_deployment_workflow: { required_jobs: string[] };
  }>('docs/contracts/quality-gates.yaml');

  test('documents all mandatory local scripts', () => {
    expect(contract.required_scripts).toEqual(
      expect.arrayContaining([
        'npm run contracts:check',
        'npm run security:audit',
        'npm run lint',
        'npm run format:check',
        'npm run typecheck',
        'npm run build',
        'npm run test:unit',
        'npm run test:integration',
        'npm run test:ui',
        'npm run test:e2e',
        'npm run test:ci',
      ])
    );
  });

  test('documents workflow jobs that must remain branch protection candidates', () => {
    expect(contract.pull_request_workflow.required_jobs).toEqual(
      expect.arrayContaining([
        'contracts',
        'security-audit',
        'lint',
        'typecheck',
        'build',
        'unit-tests',
        'integration-tests',
        'ui-tests',
        'e2e-tests',
      ])
    );
    expect(contract.production_deployment_workflow.required_jobs).toEqual(
      expect.arrayContaining([
        'deployment-config',
        'predeploy-quality',
        'deploy-production',
        'post-deploy-smoke',
      ])
    );
  });
});
