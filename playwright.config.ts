/// <reference types="node" />

import { defineConfig } from "@playwright/test";

/** @public Loaded by the Playwright CLI. */
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  reporter: "list",
  outputDir: process.env.MAJLIS_BROWSER_OUTPUT || "/tmp/majlis-browser-results",
  use: {
    baseURL: "http://127.0.0.1:5395",
    reducedMotion: "reduce",
    launchOptions: process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : {},
  },
  webServer: {
    command: "node .output/server/index.mjs",
    url: "http://127.0.0.1:5395",
    reuseExistingServer: false,
    env: {
      PORT: "5395",
      HOST: "127.0.0.1",
      NUXT_PUBLIC_API_BASE_URL: "https://api.audit.invalid",
      NUXT_PUBLIC_ORDER_WIDGET_ENABLED: "true",
      NUXT_PUBLIC_TELEGRAM_CLIENT_BOT_USERNAME: "majlis_test_bot",
    },
  },
});
