import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run the PRODUCTION build (`npm run build` first) against a
 * dedicated, freshly seeded local database (closelayer_e2e).
 */
const PORT = 3200;
const env = {
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/closelayer_e2e",
  AUTH_MODE: "local",
  SESSION_SECRET: "e2e-session-secret-0123456789-abcdefghijklmnopqrstu",
  STORAGE_MODE: "local",
  LOCAL_STORAGE_DIR: ".local/e2e-storage",
  INTEGRATIONS_MODE: "mock",
  PARTNER_WEBHOOK_SECRET: "e2e-webhook-secret-0123456789-abcdefghijklmnopqrstu",
  DEMO_MODE: "true",
};
Object.assign(process.env, env);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env,
  },
});
