import { expect as baseExpect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { Detail } from "../components/types";

const expect = baseExpect.configure({ timeout: 15000 });
// Never exercise a live carrier. Create a fresh synthetic case for each run.
async function fixture(page: Page, reason: string) {
  const login = await page.request.post("/api/v1/demo", {
    data: { role: "admin" },
  });
  expect(login.ok()).toBeTruthy();
  expect((await login.json()).demo).toBe(true);
  const source_id = randomUUID();
  const intake = await page.request.post("/api/v1/events/ndr", {
    data: {
      source_id,
      awb: "TEST" + source_id.replaceAll("-", "").toUpperCase().slice(0, 12),
      language: "English",
      brand: "Terrain",
      reason,
    },
  });
  expect(intake.ok()).toBeTruthy();
  return (await intake.json()) as Detail;
}
async function read(page: Page, id: string): Promise<Detail> {
  const res = await page.request.get("/api/v1/conversations/" + id);
  expect(res.ok()).toBeTruthy();
  return res.json();
}
function traceErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  return errors;
}

test("customer chooses time, reviews it, and sees a single verified demo effect", async ({
  page,
}) => {
  const errors = traceErrors(page);
  const { conversation_id: id } = await fixture(page, "Customer unreachable");
  const metrics = async () => {
    const res = await page.request.get(
      "/api/v1/overview?hours=720&brand=Terrain",
    );
    expect(res.ok()).toBeTruthy();
    return res.json();
  };
  const before = await metrics();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/customer/" + id);
  await page.getByRole("button", { name: "Reschedule" }).click();
  await expect(page.getByRole("log")).toContainText("Choose a delivery date");
  await page
    .getByRole("group", { name: "Reply options" })
    .getByRole("button")
    .first()
    .click();
  await page.getByRole("button", { name: "Afternoon" }).click();
  await expect(page.getByText("Review time", { exact: true })).toBeVisible();
  expect((await read(page, id)).operations).toHaveLength(0);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(
    page.getByText("Request confirmed", { exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await page.reload();
  await expect(page.getByRole("log")).toContainText(
    "Delivery has been rescheduled",
  );
  const d = await read(page, id);
  expect(d.operations).toHaveLength(1);
  expect(d.operations[0]).toMatchObject({
    kind: "reattempt",
    status: "CONFIRMED",
  });
  const after = await metrics();
  expect(after.rescued).toBe(before.rescued + 1);
  expect(after.resolved).toBe(before.resolved + 1);
  expect(after.total).toBe(before.total);
  await page.goto("/dashboard");
  await expect(
    page
      .getByRole("combobox", { name: "Brand" })
      .locator('option[value="Terrain"]'),
  ).toHaveCount(1);
  await page.getByRole("combobox", { name: "Brand" }).selectOption("Terrain");
  await page.getByRole("combobox", { name: "Period" }).selectOption("720");
  await expect(page.locator(".metric strong")).toHaveText(
    `${after.rescued} of ${after.total} eligible cases`,
  );
  const rate = ((100 * after.rescued) / after.total).toFixed(1);
  await expect(
    page.getByRole("img", { name: `Rescue rate ${rate}%`, exact: true }),
  ).toBeVisible();
  await expect(page.locator(".stat-row dd").nth(1)).toHaveText(
    String(after.resolved),
  );
  expect(errors).toEqual([]);
});

test("customer changes language and stops outreach across a reload", async ({
  page,
}) => {
  const errors = traceErrors(page);
  const { conversation_id: id } = await fixture(page, "Address issue");
  await page.goto("/customer/" + id);
  await page.getByRole("combobox", { name: "Language" }).selectOption("Hindi");
  await page.getByRole("button", { name: "मैसेज बंद करें" }).click();
  await expect(page.getByRole("status")).toHaveText("मैसेज बंद हैं");
  await page.reload();
  await expect(page.getByText("मैसेज बंद हैं")).toBeVisible();
  expect((await read(page, id)).state).toBe("OPTED_OUT");
  expect(errors).toEqual([]);
});

test("operator takes over from the inbox, saves one reply, then explicitly resumes", async ({
  page,
}) => {
  const errors = traceErrors(page);
  const { awb, conversation_id: id } = await fixture(
    page,
    "Customer unreachable",
  );
  await page.goto("/conversations");
  await page.getByRole("searchbox", { name: "Search by AWB" }).fill(awb);
  await page.getByRole("link", { name: new RegExp(awb) }).click();
  await expect(page.getByRole("textbox")).toBeDisabled();
  await page.getByRole("button", { name: "Take over case" }).click();
  const reply = page.getByRole("textbox", { name: "Write a reply" });
  await expect(reply).toBeEditable();
  await reply.fill("What time works best for you?");
  await reply.press("Enter");
  await expect(page.getByRole("log")).toContainText(
    "What time works best for you?",
  );
  const d = await read(page, id);
  expect(d.owner).toBeTruthy();
  expect(d.messages.filter((m) => m.sender === "operator")).toHaveLength(1);
  await page.getByRole("button", { name: "Resume agent" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel" })
    .click();
  expect((await read(page, id)).owner).toBeTruthy();
  await page.getByRole("button", { name: "Resume agent" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Resume agent" })
    .click();
  await expect(
    page.getByRole("button", { name: "Take over case" }),
  ).toBeVisible();
  expect((await read(page, id)).owner).toBeNull();
  expect(errors).toEqual([]);
});

test("customer corrects an invalid PIN and reviews the private address before any write", async ({
  page,
}) => {
  const errors = traceErrors(page);
  const { conversation_id: id } = await fixture(page, "Address issue");
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/customer/" + id);
  await page.getByRole("button", { name: "Update address" }).click();
  const transcript = page.getByRole("log");
  const input = page.getByRole("textbox", { name: "Type a message" });
  const submit = async (value: string) => {
    await input.fill(value);
    await page.getByRole("button", { name: "Send message" }).click();
  };
  await expect(transcript).toContainText("full street address");
  await submit("15 Test Lane, Sample Colony");
  await expect(transcript).toContainText("six-digit delivery PIN");
  await submit("123");
  await expect(page.getByText(/Enter a six-digit PIN/)).toBeVisible();
  await expect(input).toHaveValue("123");
  await submit("560001");
  await expect(transcript).toContainText("nearby landmark");
  await submit("Sample Library");
  await expect(page.getByText("Review details", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Reply options" }),
  ).toContainText("15 Test Lane, Sample Colony");
  await page.getByRole("button", { name: "Change", exact: true }).click();
  await expect(page.getByText("Review details", { exact: true })).toHaveCount(
    0,
  );
  const d = await read(page, id);
  expect(d.operations).toHaveLength(0);
  expect(d.messages.at(-1)?.text).toContain("full street address");
  expect(errors).toEqual([]);
});

test("an invalid one-use invitation is stripped and cannot display the thread", async ({
  page,
}) => {
  const { conversation_id: id } = await fixture(page, "Address issue");
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/customer/")) {
      requests.push(new URL(request.url()).pathname);
    }
  });
  await page.goto("/customer/" + id + "#token=" + randomUUID());
  await expect(page.getByText(/Request a new private link/)).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  await expect(page.getByRole("log")).toHaveCount(0);
  expect(requests).toEqual(["/api/v1/customer/session"]);
});
