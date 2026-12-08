import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
export const E2E_ENV = {
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://kelasi:kelasi_dev@localhost:5432/kelasi_beta_test",
  APP_URL: `http://localhost:${PORT}`,
  APP_SECRET: "e2e-secret-only-for-automated-tests-0123456789",
  INITIAL_ADMIN_EMAIL: "admin@kelasi.test",
  MAIL_DRIVER: "outbox",
  STORAGE_DIR: ".data/e2e-uploads",
  MIN_FILL_MS: "1000",
  NOMINATIM_URL: `http://localhost:${PORT}/__no_nominatim__`,
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Africa/Brazzaville",
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx tsx scripts/e2e-prepare.ts && npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 600_000,
    reuseExistingServer: false,
    env: { ...E2E_ENV, NODE_ENV: "production" },
    stdout: "ignore",
    stderr: "pipe",
  },
});
