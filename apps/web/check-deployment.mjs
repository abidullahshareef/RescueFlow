// Check the API directly before a Vercel build, or through the published web origin after release.
import assert from "node:assert/strict";

const direct = process.argv[2] === "--backend";
const web = new URL(
  process.env.RESCUE_WEB_ORIGIN || "https://rescueflow-theta.vercel.app",
);
let target = web;
if (direct) {
  if (!process.env.API_ORIGIN) {
    console.error(
      "Set API_ORIGIN in Vercel to your running FastAPI HTTPS origin. See docs/DEPLOYMENT.md for free hosting setup.",
    );
    process.exit(1);
  }
  await import("./next.config.mjs");
  target = new URL(process.env.API_ORIGIN);
  assert.notEqual(
    target.host,
    web.host,
    "API_ORIGIN must point to a separate API service",
  );
}

async function probe(path, status, init) {
  const firstRead = path === "/health/ready" || path === "/api/v1/config";
  const deadline = Date.now() + (firstRead ? 105000 : 12000);
  let response;
  for (let attempt = 0; ; attempt++) {
    response = await fetch(new URL(path, target), {
      redirect: "manual",
      signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
      ...init,
    });
    const waking =
      [502, 503, 504].includes(response.status) ||
      (response.ok &&
        response.headers.get("content-type")?.includes("text/html"));
    const delay = Math.min(15000, 4000 * (attempt + 1));
    if (!firstRead || !waking || Date.now() + delay >= deadline) break;
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
  assert.equal(
    response.status,
    status,
    `${path} returned ${response.status}, expected ${status}`,
  );
  return response;
}

if (direct) {
  const ready = await probe("/health/ready", 200);
  assert.deepEqual(
    await ready.json(),
    { status: "ready", demo: false },
    "Expected a ready private API",
  );
} else {
  const page = await probe("/dashboard", 200);
  assert.match(page.headers.get("content-type") || "", /^text\/html/);
  const revision = page.headers.get("x-rescueflow-revision");
  if (process.argv[2]) {
    assert.equal(
      revision,
      process.argv[2],
      "Web revision does not match the requested commit",
    );
  }
  console.log("Web revision", revision || "unreported");
  if (web.hostname === "rescueflow-theta.vercel.app" && process.env.RESCUE_PRIVATE !== "1") {
    const live = await fetch(new URL("/live/feed", web), { signal: AbortSignal.timeout(45000) });
    if (live.status !== 404) {
      assert.equal(live.status, 200);
      const feed = await live.json();
      assert.equal(feed.source, "Dellivery sandbox");
      assert(Number.isInteger(feed.total) && Array.isArray(feed.rows));
      assert(Math.abs(Date.now() - feed.at) < 120000);
      for (const row of feed.rows) {
        assert(row.awb && row.reason_code && !row.customer && !row.address);
      }
      console.log("Sandbox release verified", feed.total, "open reports");
      process.exit(0);
    }
  }
}
const config = await probe("/api/v1/config", 200);
assert.match(config.headers.get("cache-control") || "", /no-store/);
const settings = await config.json();
assert(
  settings.demo === false && settings.user === null,
  "Expected private mode with no active session",
);
for (const resource of [
  "me",
  "overview",
  "shipments",
  "agents",
  "brands",
  "audit",
  "events",
]) {
  const denied = await probe("/api/v1/" + resource, 401);
  assert.equal((await denied.json()).detail, "Sign in to continue");
}
// An empty body fails schema validation before password checking or session creation.
// A wrong RESCUE_ORIGIN instead gives 403, even if read-only checks all pass.
await probe("/api/v1/login", 422, {
  method: "POST",
  headers: { Origin: web.origin, "Content-Type": "application/json" },
  body: "{}",
});
console.log("Private API, staff access controls and login origin passed.");
