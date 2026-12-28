import { defineConfig, devices } from '@playwright/test';

// Starts its own API, website, database contents and stand-in for Razorpay on separate ports.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: 'list',
  expect: { timeout: 12_000 },
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile/ },
  ],
  webServer: {
    command: 'tsx tests/e2e/servers.ts',
    url: 'http://localhost:3100/robots.txt',
    timeout: 240_000,
    reuseExistingServer: false,
    stdout: 'pipe',
  },
});
