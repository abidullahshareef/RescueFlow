import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    NODE_ENV: "test",
    DB_PATH: ":memory:",
    PORT: "3199",
    HOST: "127.0.0.1",
    ENABLE_EVAL: "false",
    TMS_KEY: "",
    OPS_PASSWORD: "test-browser-only",
    GEMINI_API_KEY: "",
    GEMINI_MODEL: "",
  },
});
const url = "http://127.0.0.1:3199";
let browser;
try {
  for (let i = 0; i < 90; i++) {
    try {
      if ((await fetch(url + "/ready")).ok) break;
    } catch {}
    await sleep(100);
  }
  fs.mkdirSync("evidence", { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const desk = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 820 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  for (const c of [desk, mobile]) {
    c.on("page", (page) => page.on("pageerror", (e) => errors.push(e.message)));
    await c.tracing.start({ screenshots: true, snapshots: true });
  }
  const p = await desk.newPage(),
    chat = await mobile.newPage();
  await p.goto(url);
  await p.locator("#password").waitFor();
  await p.screenshot({ path: "evidence/sign-in.png" });
  await p.fill("#password", "bad");
  await p.click("#signin");
  await p.getByText(/Incorrect username/).waitFor();
  await p.fill("#password", "test-browser-only");
  await p.click("#signin");
  await p.locator("#rows button").first().waitFor();
  await p.reload();
  await p.locator("#rows button").first().waitFor();
  assert.ok(
    await p.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
      return new Set(ids).size === ids.length;
    }),
  );
  assert.match(await p.innerText("#title"), /4821/);
  await chat.goto(url + (await p.getAttribute("#link", "href")));
  await chat.locator("article").first().waitFor();
  async function send(t) {
    await chat.fill("#input", t);
    await chat.press("#input", "Enter");
    await chat.waitForFunction(() => !document.querySelector("#input").value);
  }
  await send("Kal subah kar dena.");
  await p
    .locator("#proposal")
    .getByText(/morning/)
    .waitFor();
  await send("Nahi, shaam ko.");
  await p
    .locator("#proposal")
    .getByText(/evening/)
    .waitFor();
  await chat.fill("#input", "Haan, confirm.");
  await chat.tap("#send");
  await chat.getByText(/Courier se booking/).waitFor();
  await chat.screenshot({ path: "evidence/pending.png" });
  await chat.reload();
  await chat.getByText(/Booking confirm ho gayi/).waitFor();
  await p
    .locator("#timeline")
    .getByText(/reattempt scheduled/)
    .waitFor();
  for (const width of [320, 390, 768, 1280, 1440]) {
    const page = width <= 390 ? chat : p;
    await page.setViewportSize({ width, height: 840 });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.screenshot({ path: "evidence/" + width + ".png" });
    if (width === 768) {
      await p.click("#details");
      await p.keyboard.press("Escape");
      assert.ok(
        await p
          .locator("#details")
          .evaluate((e) => document.activeElement === e),
      );
    }
  }
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.fill("#search", "6035");
  await p.locator("#rows button").first().press("Enter");
  await p.locator("#take").press("Enter");
  await p.locator("#input").waitFor();
  await p.fill("#input", "draft");
  await p.fill("#search", "7192");
  await p.locator("#rows button").first().press("Enter");
  assert.equal(await p.inputValue("#input"), "");
  await p.fill("#search", "6035");
  await p.locator("#rows button").first().press("Enter");
  assert.equal(await p.inputValue("#input"), "draft");
  await p.setViewportSize({ width: 320, height: 740 });
  await p
    .locator("#rows button")
    .first()
    .tap({ timeout: 300 })
    .catch(() => p.locator("#rows button").first().click());
  await p.click("#back");
  await p.locator("#rows").waitFor();
  await mobile.setOffline(true);
  await chat.fill("#input", "connection test");
  await chat.tap("#send");
  await chat.locator("#notice").waitFor();
  assert.equal(await chat.inputValue("#input"), "connection test");
  await mobile.setOffline(false);
  await p.click("#logout");
  await p.locator("#password").waitFor();
  await p.reload();
  await p.locator("#password").waitFor();
  await p.screenshot({ path: "evidence/login-mobile.png" });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  assert.deepEqual(errors, []);
  for (const [name, c] of [
    ["desk", desk],
    ["chat", mobile],
  ])
    await c.tracing.stop({ path: "evidence/" + name + ".zip" });
  console.log("Signature browser flow passed");
} finally {
  await browser?.close();
  server.kill();
}
