import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { E2E_ADMIN } from "./e2e/accounts";

/**
 * Suite de bout en bout (navigateur réel) : « npm run test:e2e ».
 * Par défaut, un serveur de production local est lancé avec un stockage fichier jetable et un compte
 * administrateur initial, activé par `e2e/global-setup.ts`. E2E_BASE_URL permet de viser un autre
 * serveur (lecture seule conseillée ; fournir alors E2E_ADMIN_EMAIL et E2E_ADMIN_PASSWORD).
 */
const PORT = 3100;
const external = process.env.E2E_BASE_URL;
const run = Date.now();
const chrome = process.env.CHROME_PATH ?? (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: external ?? `http://127.0.0.1:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Africa/Lome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: chrome ? { executablePath: chrome } : {},
  },
  projects: [
    { name: "bureau-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile-375", use: { ...devices["Desktop Chrome"], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
  webServer: external
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: `http://127.0.0.1:${PORT}/api/stats`,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          REPERES_STORE: "file",
          REPERES_DATA_FILE: join(tmpdir(), `reperes-e2e-${run}.json`),
          REPERES_ACCESS_FILE: join(tmpdir(), `reperes-e2e-acces-${run}.json`),
          ADMIN_EMAIL: E2E_ADMIN.email,
          ADMIN_INITIAL_PASSWORD: E2E_ADMIN.initialPassword,
          ADMIN_NAME: E2E_ADMIN.name,
          SESSION_SECRET: "secret-de-session-pour-les-essais-de-bout-en-bout",
          REPERES_RATE_LIMIT: "off",
          GEMINI_API_KEY: "",
          GOOGLE_GENERATIVE_AI_API_KEY: "",
          XAI_API_KEY: "",
          AI_GATEWAY_API_KEY: "",
          OPENAI_API_KEY: "",
          GROQ_API_KEY: "",
          NOTION_API_KEY: "",
          NOTION_EVENTS_DB_ID: "",
          DATABASE_URL: "",
        },
      },
});
