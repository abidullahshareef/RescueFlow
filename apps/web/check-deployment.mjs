// Check the API directly before a Vercel build, or through the published web origin after release.
import assert from "node:assert/strict";

const direct = process.argv[2] === "--backend";
const web = new URL(
  process.env.RESCUE_WEB_ORIGIN || "https://rescueflow-theta.vercel.app",
);
let target = web;
if (direct) {
  assert(
    process.env.API_ORIGIN,
    "Set API_ORIGIN to the FastAPI HTTPS origin in Vercel settings",
  );
  await import("./next.config.mjs");
  target = new URL(process.env.API_ORIGIN);
  assert.notEqual(
    target.host,
    web.host,
    "API_ORIGIN must point to a separate API service",
  );
}

async function probe(path, status, init) {
  const response = await fetch(new URL(path, target), {
    redirect: "manual",
    signal: AbortSignal.timeout(12000),
    ...init,
  });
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
