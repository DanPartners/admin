import { defineConfig, devices } from "@playwright/test";

/**
 * The admin app against a real Dan cloud and the stand-in for Google
 * (e2e/stand-ins/google.mjs). See README, "Testing".
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: "http://localhost:3010",
    trace: "off",
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3010",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_DAN_CLOUD_URL: process.env.DAN_E2E_CLOUD ?? "http://localhost:2290",
      NEXT_PUBLIC_DAN_STAND_IN_GOOGLE: process.env.DAN_E2E_STAND_IN_GOOGLE ?? "http://127.0.0.1:9140",
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
