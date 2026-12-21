import { defineConfig } from "@playwright/test";

// Keep Playwright’s failure reports from embedding a live page snapshot.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";

export default defineConfig({
  testDir: "./test",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: "line",
  use: {
    browserName: "chromium",
    trace: "off",
    video: "off",
    screenshot: "off",
    ignoreHTTPSErrors: false,
    actionTimeout: 18_000,
    navigationTimeout: 20_000,
  },
});
