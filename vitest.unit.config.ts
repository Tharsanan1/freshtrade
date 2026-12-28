import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'unit',
    include: ['packages/**/*.unit.test.ts', 'scripts/**/*.unit.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['packages/api/src/matching/index.ts'],
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage/unit',
    },
  },
});
