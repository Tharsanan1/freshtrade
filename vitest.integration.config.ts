import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'integration',
    include: ['packages/**/*.integration.test.ts'],
    environment: 'node',
    testTimeout: 30000,
    coverage: {
      provider: 'v8',
      include: ['packages/api/src/**/*.ts'],
      exclude: [
        'packages/api/src/**/*.test.ts',
        'packages/api/src/**/*.d.ts',
        'packages/api/src/test-helpers/**',
      ],
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage/integration',
    },
  },
});
