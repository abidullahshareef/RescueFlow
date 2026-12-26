// Run from scripts/check-private.sh. No traces or screenshots of credentials.
import { chromium, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const { RESCUE_ORIGIN: baseURL, QA_PASSWORD, CHROMIUM_PATH } = process.env;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL) && QA_PASSWORD);
const browser = await chromium.launch({
  executablePath:
    CHROMIUM_PATH === "bundled"
      ? undefined
      : CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  const staff = await browser.newPage({ baseURL });
  const customer = await browser.newPage({ baseURL });
  const errors = [];
  for (const page of [staff, customer]) {
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (res) => {
      if (res.status() >= 400)
        errors.push([new URL(res.url()).pathname, res.status()]);
    });
  }
  await staff.goto("/dashboard");
  await staff.getByLabel("Work email").fill("qa@example.invalid");
  await staff.getByLabel("Password").fill(QA_PASSWORD);
  const stream = staff.waitForResponse((r) =>
    r.url().endsWith("/api/v1/events"),
  );
  await staff.getByRole("button", { name: "Sign in" }).click();
  await expect(staff.locator(".metric strong")).toHaveText(
    "0 of 0 eligible cases",
  );
  expect((await stream).headers()["content-type"]).toContain(
    "text/event-stream",
  );
  await staff.goto("/shipments");
  await staff.getByRole("button", { name: "New case" }).click();
  await staff.getByLabel("Shipment AWB").fill("QA123456");
  await staff.getByLabel("Delivery issue").selectOption("Customer unreachable");
  await staff.getByRole("button", { name: "Create case" }).click();
  await staff.getByRole("link", { name: "Open conversation" }).click();
  await staff.waitForURL(/conversations\?id=/);
  const id = new URL(staff.url()).searchParams.get("id");
  // Exercise the internal issuer exclusively on the local fixture database.
  const token = execFileSync(
    ".venv/bin/python",
    [
      "-c",
      `
import sys
from rescue import intake, store
with store.session(True) as s:
    print(intake.issue(s, sys.argv[1]))
`,
      id,
    ],
    { encoding: "utf8" },
  ).trim();
  await customer.goto("/customer/" + id + "#token=" + token);
  const input = customer.getByRole("textbox", { name: "Type a message" });
  await input.fill("Please connect me to a human");
  assert.equal(new URL(customer.url()).hash, "");
  await customer.getByRole("button", { name: "Send message" }).click();
  await expect(staff.getByRole("log")).toContainText(
    "Please connect me to a human",
    { timeout: 12000 },
  );
  await staff.getByRole("button", { name: "Take over case" }).click();
  const reply = staff.getByRole("textbox", { name: "Write a reply" });
  await reply.fill("I can help with this delivery.");
  await reply.press("Enter");
  await expect(customer.getByRole("log")).toContainText(
    "I can help with this delivery.",
    { timeout: 12000 },
  );
  await staff.getByRole("button", { name: "Resume agent" }).click();
  await staff
    .getByRole("dialog")
    .getByRole("button", { name: "Resume agent" })
    .click();
  await expect(
    staff.getByRole("button", { name: "Take over case" }),
  ).toBeVisible();
  await staff.goto("/dashboard");
  await expect(staff.locator(".metric strong")).toHaveText(
    "0 of 1 eligible cases",
  );
  await expect(staff.locator(".stat-row dd").first()).toHaveText("1");
  await staff.getByLabel("Account and navigation").click();
  await staff.getByRole("button", { name: "Sign out" }).click();
  await expect(staff.getByLabel("Work email")).toBeVisible();
  expect((await staff.request.get("/api/v1/overview")).status()).toBe(401);
  expect((await customer.request.get("/api/v1/me")).status()).toBe(401);
  expect(errors).toEqual([]);
  console.log(
    "Private sign-in, intake, invitation, live handoff, response, KPI and sign-out passed.",
  );
} finally {
  await browser.close();
}
