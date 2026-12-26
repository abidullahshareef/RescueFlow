import assert from "node:assert/strict";
import { test } from "node:test";

process.env.VERCEL = "1";
process.env.VERCEL_ENV = "production";
process.env.VERCEL_PROJECT_PRODUCTION_URL = "site.example.invalid";
process.env.VERCEL_GIT_COMMIT_SHA = "a".repeat(40);
let attempt = 0;
const load = (origin) => {
  process.env.API_ORIGIN = origin;
  return import(`../next.config.mjs?attempt=${attempt++}`);
};

test("reject a missing or misconfigured hosted API before building", async () => {
  for (const origin of [
    "",
    "http://api.example.invalid",
    "https://localhost:8100",
    "https://127.0.0.1",
    "https://site.example.invalid",
    "https://api.example.invalid/api",
    "https://user@api.example.invalid",
    "https://api.example.invalid?test",
  ]) {
    await assert.rejects(load(origin), /Set API_ORIGIN/);
  }
});

test("rewrite the API once and expose the deployed Git revision", async () => {
  const { default: config } = await load("https://api.example.invalid/");
  assert.deepEqual(await config.rewrites(), [
    {
      source: "/api/:path*",
      destination: "https://api.example.invalid/api/:path*",
    },
  ]);
  const headers = (await config.headers())[0].headers;
  assert.equal(
    headers.find((h) => h.key === "X-RescueFlow-Revision").value,
    "a".repeat(40),
  );
});
