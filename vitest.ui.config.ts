import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'ui',
    include: ['packages/**/*.ui.test.tsx'],
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/web/src/**/*.{ts,tsx}'],
      exclude: [
        'packages/web/src/**/*.test.tsx',
        'packages/web/src/**/*.d.ts',
        'packages/web/src/main.tsx',
        'packages/web/src/types.ts',
      ],
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage/ui',
    },
  },
});
