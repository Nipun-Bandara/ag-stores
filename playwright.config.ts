import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const chromiumExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const e2eDatabaseUrl =
  process.env.TEST_DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/ag_stores_test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  ...(process.env.CI ? { workers: 1 } : {}),
  expect: {
    timeout: 15_000,
  },
  reporter: "html",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: "on-first-retry",
    // The app defaults to Sinhala; most specs read English labels, so start in
    // English. Localization specs switch language or use /si routes.
    storageState: {
      cookies: [
        {
          name: "ag_stores_locale",
          value: "en",
          domain: "127.0.0.1",
          path: "/",
          expires: -1,
          httpOnly: true,
          secure: false,
          sameSite: "Lax",
        },
      ],
      origins: [],
    },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(chromiumExecutable
          ? { launchOptions: { executablePath: chromiumExecutable } }
          : {}),
      },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl,
      NEXT_PUBLIC_APP_URL: `http://127.0.0.1:${port}`,
      // The suite signs in from one address far more often than the
      // production limits allow in 15 minutes.
      AUTH_RATE_LIMIT_MAX_ATTEMPTS: "1000",
      AUTH_RATE_LIMIT_MAX_ATTEMPTS_PER_IP: "5000",
    },
  },
});
