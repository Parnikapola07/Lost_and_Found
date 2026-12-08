import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'src/config/**',
        'src/utils/**',
        'src/agents/**',
        'src/orchestrator/**',
        'src/models/**',
        'src/routes/**',
        'src/middleware/**',
        'src/app.ts',
      ],
      exclude: ['src/client/**', 'src/**/*.d.ts', 'src/**/*.test.ts'],
    },
  },
});
