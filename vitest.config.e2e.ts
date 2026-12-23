import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // Every file boots its own in-process PostgreSQL; running them one at a
    // time keeps memory use flat.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // The environment the application validates at startup. The end-to-end
    // tests replace the database with PGlite, so the URL is never used, and
    // the model with a fake, so the key is never sent anywhere.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://unused-in-tests',
      JWT_SECRET: 'test-only-jwt-secret-of-at-least-32-bytes',
      AI_API_KEY: 'test-only-key',
      APP_URL: 'http://localhost:3000',
    },
  },
});
