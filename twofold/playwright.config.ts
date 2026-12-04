import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3200);

/*
  Runs against a production build (`npm run build` first). Phone first: the demo and two-partner flows run on an
  iPhone-sized screen; the public pages also run on desktop. The two-partner cloud flow needs a Supabase project the
  build points at (locally: `npm run db:start`), and runs only with E2E_CLOUD=1.
*/
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  // CHROMIUM_PATH lets a machine with a pre-installed browser use it instead of downloading Playwright's.
  use: { baseURL: `http://localhost:${port}`, launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {} },
  projects: [
    { name: "phone", use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testMatch: /pages\.spec\.ts/ },
  ],
  webServer: { command: `npx next start -p ${port}`, url: `http://localhost:${port}`, reuseExistingServer: true, timeout: 120_000 },
});
