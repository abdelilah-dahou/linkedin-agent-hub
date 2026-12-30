import { defineConfig, devices } from "@playwright/test";
import { FAKE_CLIENT, FAKE_OWNER } from "./e2e/fake-linkedin.mjs";

// End-to-end journeys against the real app, a real Postgres (DATABASE_URL) and a fake LinkedIn.
// CI builds first (`npm run build`); locally, run `npm run build` once. Set E2E_PORT if
// ports 3100 to 3102 are taken.

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://127.0.0.1:${port}`;
const fakePort = port + 1;
/** A second copy of the app with no owner chosen yet, for the first-time setup journey. */
const setupPort = port + 2;
process.env.E2E_LINKEDIN_URL = `http://127.0.0.1:${fakePort}`;
process.env.E2E_SETUP_URL = `http://127.0.0.1:${setupPort}`;

function app(appPort: number, ownerSub: string) {
  const origin = `http://127.0.0.1:${appPort}`;
  return {
    command: `npm run start -- --port ${appPort}`,
    url: `${origin}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      APP_ORIGIN: origin,
      LINKEDIN_CLIENT_ID: FAKE_CLIENT.id,
      LINKEDIN_CLIENT_SECRET: FAKE_CLIENT.secret,
      LINKEDIN_FAKE_URL: `http://127.0.0.1:${fakePort}`,
      OWNER_LINKEDIN_SUB: ownerSub,
    },
  };
}

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", testIgnore: /publish\.spec/, use: { ...devices["Desktop Chrome"] } },
    // Publishing can end the app's one LinkedIn connection, so it runs alone, after the rest.
    {
      name: "publishing",
      testMatch: /publish\.spec/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["chromium"],
      fullyParallel: false,
    },
  ],
  webServer: [
    {
      command: "node e2e/fake-linkedin.mjs",
      url: `http://127.0.0.1:${fakePort}/health`,
      reuseExistingServer: false,
      env: { FAKE_LINKEDIN_PORT: String(fakePort) },
    },
    app(port, FAKE_OWNER.sub),
    app(setupPort, ""),
  ],
});
