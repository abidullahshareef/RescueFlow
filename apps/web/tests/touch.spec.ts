import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });
test("touch inspector keeps vertical gestures and dismisses a horizontal swipe", async ({
  page,
}) => {
  const result = await page.request.post("/api/v1/demo", {
    data: { role: "viewer" },
  });
  expect(result.ok()).toBe(true);
  await page.goto("/shipments");
  await expect(page.getByRole("button", { name: "New case" })).toHaveCount(0);
  const first = page.locator(".awb-link").first();
  await first.tap();
  const drawer = page.getByRole("dialog");
  const title = drawer.getByRole("heading", { name: "Shipment detail" });
  await expect(title).toBeVisible();
  // Exercise the DOM touch handler independently of physical-device scrolling.
  const start = { identifier: 1, clientX: 60, clientY: 55 };
  async function swipe(x: number, y: number) {
    await title.dispatchEvent("touchstart", {
      touches: [start],
      changedTouches: [start],
    });
    await title.dispatchEvent("touchend", {
      touches: [],
      changedTouches: [{ ...start, clientX: x, clientY: y }],
    });
  }
  await swipe(79, 245);
  await expect(drawer).toBeVisible();
  await swipe(269, 62);
  await expect(drawer).toHaveCount(0);
  await expect(page).toHaveURL(/\/shipments$/);
  await page.getByRole("button", { name: "Dark mode" }).tap();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("link", { name: "Inbox" }).tap();
  await expect(page.getByRole("heading", { name: "Inbox" })).toBeVisible();
});
