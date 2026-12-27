import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
async function demo(page: Page, role = "admin") {
  const r = await page.request.post("/api/v1/demo", { data: { role } });
  expect(r.status()).toBe(200);
  expect(await r.json()).toMatchObject({ demo: true, role });
}
test("desk, inspection, theme persistence, keyboard search and logout", async ({
  page,
}) => {
  await demo(page);
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { name: "Recovery desk" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "View intake data" }).click();
  await expect(page.getByRole("dialog").locator("tbody tr")).toHaveCount(48);
  await page.keyboard.press("Escape");
  await page
    .getByText("Claimed", { exact: false })
    .filter({ hasNotText: /Unassigned|Unclaimed/ })
    .first()
    .click();
  await expect(page.locator(".segments button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Search workspace" })
    .fill("DLV82740193");
  await page.getByRole("option").filter({ hasText: "DLV82740193" }).click();
  await expect(page.getByRole("dialog")).toContainText("Case history");
  await page.getByRole("link", { name: "Open conversation" }).click();
  await expect(page).toHaveURL(/conversations\?id=/);
  await expect(
    page.getByRole("button", { name: /Take over/ }).first(),
  ).toBeVisible();
  await page.getByLabel("Account and navigation").click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Demo workspace" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue as viewer" }).click();
  // Wait for the viewer session before a new document can cancel the login.
  await expect(page.getByLabel("Account and navigation")).toBeVisible();
  await page.goto("/settings/brands");
  await expect(
    page.locator("details").first().getByRole("combobox"),
  ).toBeDisabled();
});
test("shipment filtering, sorting, paging, empty, failure and retry", async ({
  page,
}) => {
  await demo(page);
  await page.goto("/shipments");
  const first = page.locator(".awb-link").first();
  await expect(first).toBeVisible();
  const id = await first.innerText();
  await page.getByLabel("Next page").click();
  await expect(page.locator(".pager")).toContainText("11 – 20 of");
  await expect(first).not.toHaveText(id);
  await page.getByLabel("Previous page").click();
  await expect(first).toHaveText(id);
  await page.getByRole("combobox", { name: "Sort by" }).selectOption("newest");
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("Hindi");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.locator(".queue-table tr").nth(1)).toContainText("Hindi");
  await page.getByPlaceholder("Find by AWB").fill("NONEXISTENT");
  await expect(page.getByText("No shipments match this view")).toBeVisible();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(first).toBeVisible();
  await page.route("**/api/v1/shipments?*", (route) =>
    route.fulfill({ status: 503, json: { detail: "Queue unavailable" } }),
  );
  await page.getByPlaceholder("Find by AWB").fill("DLV82740193");
  await expect(
    page.getByRole("alert").filter({ hasText: "Queue unavailable" }),
  ).toContainText("Queue unavailable");
  await page.unroute("**/api/v1/shipments?*");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(first).toHaveText("DLV82740193");
  await first.click();
  await expect(page.getByRole("dialog")).toContainText("Orbit");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByPlaceholder("Find by AWB")).toHaveValue("DLV82740193");
  await expect(first).toBeFocused();
});
test("admin saves a policy, validates revision and restores it", async ({
  page,
}) => {
  await demo(page);
  const original = (await (await page.request.get("/api/v1/brands")).json())[0];
  await page.goto("/settings/brands");
  const policy = page.locator("details").first();
  const tone = policy.getByRole("combobox");
  const changed = original.tone === "formal" ? "concise" : "formal";
  await tone.selectOption(changed);
  await policy.getByText("Save policy").click();
  await page.getByRole("button", { name: "Apply changes" }).click();
  await expect(
    page.locator(".notice").filter({ hasText: "Policy saved for" }),
  ).toBeVisible();
  await page.reload();
  await expect(tone).toHaveValue(changed);
  const r = await page.request.put("/api/v1/brands/" + original.name, {
    data: original,
  });
  expect(r.status()).toBe(409);
  const restore = await page.request.put("/api/v1/brands/" + original.name, {
    data: { ...original, version: original.version + 1 },
  });
  expect(restore.ok()).toBeTruthy();
});
for (const width of [375, 768, 1440])
  test("screen matrix " + width, async ({ page }, info) => {
    test.setTimeout(360000);
    await demo(page);
    await page.setViewportSize({
      width,
      height: width === 375 ? 812 : width === 768 ? 1024 : 900,
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    const c = await (
      await page.request.get("/api/v1/shipments/DLV82740274")
    ).json();
    const screens = [
      ["/dashboard", ".bars"],
      ["/shipments", ".awb-link"],
      ["/shipments/DLV82740193", ".inspector"],
      ["/conversations", ".chat-list"],
      ["/customer/" + c.conversation_id, ".customer-order"],
      ["/agents", ".states"],
      ["/analytics", ".bars"],
      ["/settings/brands", ".policy"],
      ["/audit", ".events"],
      ["/conversations?awb=DLV82740193", ".chat-case"],
    ];
    const folder = process.env.CAPTURES || info.outputPath("screens");
    mkdirSync(folder, { recursive: true });
    for (const [i, [path, selector]] of screens.entries()) {
      await page.goto(path);
      await page.locator(selector).first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const theme of ["light", "dark"]) {
        if ((await page.locator("html").getAttribute("data-theme")) !== theme) {
          if (i === 2) await page.keyboard.press("Escape");
          await page.getByRole("button", { name: "Dark mode" }).first().click();
          if (i === 2) await page.goto(path);
          await page.locator(selector).first().waitFor();
        }
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.evaluate(() => document.fonts.ready);
        expect
          .soft(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
            path + " " + theme,
          )
          .toBe(0);
        await page.screenshot({
          path: folder + "/" + width + "-" + i + "-" + theme + ".png",
          animations: "disabled",
        });
        if (process.env.AXE && width === 1440) {
          const report = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze();
          expect
            .soft(
              report.violations.map((v) => [
                v.id,
                v.nodes[0].target,
                v.nodes[0].failureSummary,
              ]),
              path + " " + theme,
            )
            .toEqual([]);
        }
      }
    }
    expect(errors).toEqual([]);
  });
test("admin imports a case, sees live queue refresh and duplicate protection", async ({
  page,
  context,
}) => {
  await demo(page);
  const awb = "NEW" + Date.now();
  const watcher = await context.newPage();
  await watcher.goto("/shipments");
  await watcher.getByPlaceholder("Find by AWB").fill(awb);
  await expect(watcher.getByText("No shipments match this view")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/shipments");
  const start = page.getByRole("button", { name: "New case" });
  await start.click();
  const input = page.getByLabel("Shipment AWB");
  await input.fill(awb);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Keep editing" }).click();
  await expect(input).toHaveValue(awb);
  await page.getByLabel("Customer language").selectOption("Tamil");
  await page.getByRole("button", { name: "Create case" }).click();
  await expect(page.getByRole("dialog")).toContainText("Case history");
  await expect(page.getByRole("dialog")).toContainText("Tamil");
  await expect(watcher.locator(".awb-link")).toHaveText(awb, {
    timeout: 12000,
  });
  await page.keyboard.press("Escape");
  await start.click();
  await input.fill(awb);
  await page.getByRole("button", { name: "Create case" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "manual event reconciliation",
  );
  await expect(input).toHaveValue(awb);
});

test("live policy changes cannot overwrite a pending edit", async ({
  page,
}) => {
  await demo(page);
  const original = (await (await page.request.get("/api/v1/brands")).json())[0];
  await page.goto("/settings/brands");
  const policy = page.locator("details").first();
  const tone = policy.getByRole("combobox");
  const next = original.tone === "formal" ? "concise" : "formal";
  await tone.selectOption(next);
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(tone).toHaveValue(next);
  const revision = await page.request.put("/api/v1/brands/" + original.name, {
    data: original,
  });
  expect(revision.status()).toBe(200);
  await expect(policy).toContainText("Someone saved a newer policy", {
    timeout: 12000,
  });
  await expect(policy.getByText("Save policy")).toBeDisabled();
  await expect(tone).toHaveValue(next);
  await policy.getByRole("button", { name: "Discard edits" }).click();
  await expect(tone).toHaveValue(original.tone);
});

test("a sleeping API recovers before the first login", async ({ page }) => {
  let reads = 0;
  let logins = 0;
  await page.route("**/api/v1/config", async (route) => {
    if (++reads === 1) return route.fulfill({ status: 503, body: "Starting" });
    await route.continue();
  });
  page.on("request", (req) => {
    if (req.url().endsWith("/api/v1/demo")) logins++;
  });
  await page.goto("/dashboard");
  await expect(page.locator(".metric strong")).toBeVisible({ timeout: 15000 });
  expect(reads).toBe(2);
  expect(logins).toBe(1);
});
