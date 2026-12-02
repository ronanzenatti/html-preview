import { defineConfig } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://localhost:3000';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 1,
  use: { baseURL, browserName: 'chromium' },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'node scripts/dev.mjs',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
  },
});
