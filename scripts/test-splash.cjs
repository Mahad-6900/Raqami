// Smoke test for the RAQAMI intro splash.
// Runs locally by default. When BROWSERLESS_TOKEN is set, the same checks run
// on a Browserless managed Chromium over CDP instead of a local browser.

require("dotenv").config();

const { chromium } = require("playwright-core");

const TARGET_URL = process.env.SMOKE_URL || "http://127.0.0.1:3001/";
const TOKEN = process.env.BROWSERLESS_TOKEN;
const BROWSERLESS_ENDPOINT =
  process.env.BROWSERLESS_ENDPOINT || "wss://production-sfo.browserless.io";
const VIEWPORT = { width: 390, height: 844 };

async function openBrowser() {
  if (!TOKEN) {
    return { browser: await chromium.launch({ headless: true }), remote: false };
  }
  const browser = await chromium.connectOverCDP(
    `${BROWSERLESS_ENDPOINT}?token=${TOKEN}`
  );
  return { browser, remote: true };
}

(async () => {
  const { browser, remote } = await openBrowser();
  const context = remote
    ? browser.contexts()[0]
    : await browser.newContext({ viewport: VIEWPORT, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  if (remote) {
    // A CDP connection uses the provider's default context, so set the mobile
    // viewport on the page instead.
    await page.setViewportSize(VIEWPORT);
  }
  const logs = [];
  page.on("console", (m) => { if (m.type() === "error") logs.push(m.text()); });

  await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });
  const dialog = page.locator('[role="dialog"][aria-label^="RAQAMI"]');
  await dialog.waitFor({ state: "visible", timeout: 10000 });
  const text = (await dialog.innerText()).trim();
  const overflow = await page.evaluate(() => document.body.style.overflow);

  // Tap path (the click alternative works on touch too).
  await dialog.click({ position: { x: 180, y: 260 } });
  await page.waitForTimeout(900);
  const afterTap = page.url();

  await context.clearCookies();
  await page.goto(TARGET_URL, { waitUntil: "domcontentloaded" });
  const dialog2 = page.locator('[role="dialog"][aria-label^="RAQAMI"]');
  await dialog2.waitFor({ state: "visible", timeout: 10000 });

  const b2 = await dialog2.boundingBox();
  const cx = b2.x + b2.width / 2;
  const sy = b2.y + b2.height * 0.75;
  await page.mouse.move(cx, sy);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(cx, sy - i * 24, { steps: 1 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const afterDrag = page.url();
  const loginVisible = await page.getByRole("heading", { name: /Sign in/ }).first().isVisible().catch(() => false);
  const introCookie = await page.evaluate(() => document.cookie.includes("raqami_intro_seen=1"));

  console.log(JSON.stringify({
    browser: remote ? "browserless" : "local",
    splashText: text,
    splashOnlyBrand: text.replace(/\s+/g, " ").trim() === "RAQAMI",
    bodyOverflowDuringSplash: overflow,
    afterTap,
    afterDrag,
    loginVisible,
    introCookieSet: introCookie,
    consoleErrors: logs,
  }, null, 2));
  await browser.close();
})().catch((error) => {
  const token = process.env.BROWSERLESS_TOKEN;
  console.error(token ? String(error.message).split(token).join("[redacted]") : error);
  process.exit(1);
});
