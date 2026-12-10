import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Nuxt e2e tests boot a real Nitro server; keep them isolated from unit tests.
    pool: 'forks',
    testTimeout: 120_000,
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts'],
          exclude: ['src/test/**', '**/node_modules/**'],
          environment: 'node',
        },
      },
      {
        test: {
          name: 'e2e',
          include: ['src/test/**/*.test.ts'],
          environment: 'node',
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      exclude: [
        'src/test/**',
        'src/**/*.test.ts',
        'src/virtual-modules.d.ts',
        'src/runtime/server/instrument/preset/**',
      ],
    },
  },
})
