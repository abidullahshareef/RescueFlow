// Manual opt-in. Creates an isolated test tenant and a temporary persistent database.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { base } from "../tms.mjs";
if (process.argv[2] !== "--fresh") throw Error("Requires --fresh");
const r = await fetch(base + "sandbox/tenants", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "RescueFlow UI QA" }),
});
if (!r.ok) throw Error("Tenant unavailable");
const { api_key: key } = await r.json();
assert.ok(key);
const root = fs.mkdtempSync(os.tmpdir() + "/rf-browser-");
const secret = () => randomBytes(32).toString("hex");
const password = secret(),
  url = "http://127.0.0.1:3189";
const env = {
  ...process.env,
  NODE_ENV: "production",
  TMS_KEY: key,
  GEMINI_MODEL: "",
  GEMINI_API_KEY: "",
  ENABLE_EVAL: "true",
  HOST: "127.0.0.1",
  PORT: "3189",
  OPS_PASSWORD: password,
  DATA_SECRET: secret(),
  DB_PATH: root + "/db",
};
let server, browser;
async function start() {
  server = spawn(process.execPath, [...process.execArgv, "server.mjs"], {
    env,
  });
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(url + "/ready")).ok) return;
    } catch {}
    await wait(100);
  }
  throw Error("startup");
}
let cookie = "";
async function ops() {
  if (!cookie) {
    const r = await fetch(url + "/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "desk", password }),
    });
    assert.ok(r.ok);
    cookie = r.headers.get("set-cookie").split(";")[0];
  }
  return (await fetch(url + "/ops/list", { headers: { cookie } })).json();
}
try {
  await start();
  assert.equal((await fetch(url + "/ops/list")).status, 401);
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const p = await browser.newPage();
  p.setDefaultTimeout(90000);
  await p.goto(url);
  await p.fill("#password", password);
  await p.click("#signin");
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator("#rows button").first().waitFor();
  const link = await p.getAttribute("#link", "href"),
    id = link.split("/").at(-1);
  const chat = await browser.newPage({ viewport: { width: 390, height: 844 } });
  chat.setDefaultTimeout(90000);
  await chat.goto(url + link);
  async function send(page, text) {
    await page.fill("#input", text);
    await page.click("#send");
    await page.waitForFunction(
      () => document.querySelector("#input").value === "",
    );
  }
  await p.click("#take");
  await p.getByText("Release").waitFor();
  await send(p, "Can I help with payment?");
  await chat.getByText("Can I help with payment?").waitFor();
  await send(chat, "pay online");
  let getCase = async () => (await ops()).cases.find((c) => c.id === id);
  assert.equal((await getCase()).chat.at(-1).role, "customer");
  await p.click("#take");
  await p.getByText("Take over").waitFor();
  await send(chat, "Please pay online");
  await chat.getByText(/Confirm with YES/).waitFor();
  await send(chat, "yes");
  await chat.getByText(/Verified/).waitFor();
  await p
    .locator("#timeline")
    .getByText(/payment link sent/i)
    .waitFor();
  assert.equal(
    (await getCase()).events.filter((e) => e.event === "PAYMENT_LINK_SENT")
      .length,
    1,
  );
  await send(chat, "Actually change my payment");
  assert.equal((await getCase()).state, "Desk");
  assert.equal(
    (await getCase()).events.filter((e) => e.event === "PAYMENT_LINK_SENT")
      .length,
    1,
  );
  await p.reload();
  await p.click("#stats");
  await p.locator("#metrics strong").first().waitFor();
  const values = await p.locator("#metrics strong").allTextContents();
  assert.match(values[1], /^1 \//);
  assert.match(values[2], /^1 \//);
  assert.match(values[3], /min/);
  assert.ok((await ops()).cases.length > 50);
  console.log(
    "Browser payment verified, takeover, pagination, persisted metrics",
  );
  await browser.close();
  browser = null;
  const exited = once(server, "exit");
  server.kill();
  await exited;
  await wait(2400);
  await start();
  const restored = await getCase();
  assert.equal(
    restored.events.filter((e) => e.event === "PAYMENT_LINK_SENT").length,
    1,
  );
  assert.ok(restored.history.some((e) => e.event === "desk_takeover"));
  console.log("Timeline restored after restart");
} finally {
  await browser?.close();
  server?.kill();
  fs.rmSync(root, { recursive: true, force: true });
}
