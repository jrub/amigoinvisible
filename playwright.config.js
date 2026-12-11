// End-to-end tests. Each simulated person gets their own browser context
// (own storage), like a separate phone. Runs against the local test server,
// or against a deploy preview with BASE_URL and CREATE_KEY.
import { defineConfig, devices } from '@playwright/test';

const remote = Boolean(process.env.BASE_URL);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:8787' },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } },
  ],
  webServer: remote ? undefined : {
    command: 'node tests/e2e/server.mjs',
    url: 'http://localhost:8787',
    reuseExistingServer: true,
  },
});
