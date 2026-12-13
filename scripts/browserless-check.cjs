// Minimal Browserless example: open a public page on a managed browser.
// Usage: set BROWSERLESS_TOKEN, then run `npm run test:browserless`.
// Needs no local Chromium download.

require("dotenv").config();

const { chromium } = require("playwright-core");

const TOKEN = process.env.BROWSERLESS_TOKEN;
const BROWSERLESS_ENDPOINT =
  process.env.BROWSERLESS_ENDPOINT || "wss://production-sfo.browserless.io";
const TARGET_URL = process.env.BROWSERLESS_CHECK_URL || "https://example.com/";

if (!TOKEN) {
  console.error("BROWSERLESS_TOKEN is not set. Add it to .env.local or the shell environment.");
  process.exit(1);
}

(async () => {
  const browser = await chromium.connectOverCDP(
    `${BROWSERLESS_ENDPOINT}?token=${TOKEN}`
  );
  try {
    // A CDP connection uses the provider's default context.
    const context = browser.contexts()[0];
    const page = await context.newPage();
    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    console.log(
      JSON.stringify(
        { browser: "browserless", url: page.url(), title: await page.title() },
        null,
        2
      )
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(`Browserless run failed: ${String(error.message).split(TOKEN).join("[redacted]")}`);
  process.exit(1);
});
