import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
test("Sign in, polling, expiry, logout, customer isolation and login rate limit", async () => {
  const password = randomBytes(32).toString("hex");
  Object.assign(process.env, {
    NODE_ENV: "test",
    DB_PATH: ":memory:",
    TMS_KEY: "",
    OPS_PASSWORD: password,
    DATA_SECRET: "z".repeat(32),
    GEMINI_MODEL: "",
    GEMINI_API_KEY: "",
    HOST: "127.0.0.1",
    PORT: "3297",
    ENABLE_EVAL: "false",
  });
  const { server } = await import("../server.mjs");
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  const api = (p, cookie = "", body = undefined, extra = {}) =>
    fetch("http://127.0.0.1:3297" + p, {
      method: body ? "POST" : "GET",
      headers: { cookie, "Content-Type": "application/json", ...extra },
      body: JSON.stringify(body),
    });
  const login = () => api("/session", "", { username: "desk", password });
  const clock = Date.now;
  try {
    const locked = await api("/ops/list");
    assert.equal(locked.status, 401);
    assert.equal(locked.headers.has("www-authenticate"), false);
    assert.equal(
      (await api("/session", "", { username: "desk", password: "wrong" }))
        .status,
      401,
    );
    assert.equal(
      (
        await api(
          "/session",
          "",
          { username: "desk", password },
          { origin: "https://another.invalid" },
        )
      ).status,
      403,
    );
    const signed = await login();
    const set = signed.headers.get("set-cookie");
    assert.match(set, /HttpOnly/);
    assert.match(set, /SameSite=Strict/);
    const cookie = set.split(";")[0];
    assert.equal(
      (await (await api("/session", cookie)).json()).authenticated,
      true,
    );
    for (let i = 0; i < 12; i++)
      assert.equal((await api("/ops/list", cookie)).status, 200);
    const item = (await (await api("/ops/list", cookie)).json()).cases[0];
    assert.equal((await api("/chat/" + item.id)).status, 200);
    assert.equal(
      (
        await api(
          "/ops/" + item.id + "/take",
          cookie,
          {},
          { "Sec-Fetch-Site": "cross-site" },
        )
      ).status,
      403,
    );
    assert.equal(
      (await api("/ops/" + item.id + "/take", cookie, {})).status,
      200,
    );
    assert.equal((await api("/session/logout", cookie, {})).status, 200);
    assert.equal((await api("/ops/list", cookie)).status, 401);
    const renewed = (await login()).headers.get("set-cookie").split(";")[0];
    Date.now = () => clock() + 13 * 3600 * 1000;
    assert.equal((await api("/ops/list", renewed)).status, 401);
    Date.now = clock;
    for (let n = 0; n < 8; n++)
      assert.equal((await api("/session", "", {})).status, 401);
    assert.equal((await login()).status, 429);
  } finally {
    Date.now = clock;
    server.close();
  }
});
test("Retry one 503, accept only a supported Gemini response, distinguish timeout", async () => {
  const { classify, providerState } = await import("../model.mjs");
  let n = 0;
  const intent = await classify(
    "card?",
    "fixture",
    "gemini-3.8-flash",
    async (url, o) => {
      assert.equal(JSON.parse(o.body).generation_config.thinking_level, "low");
      if (++n === 1) return new Response(null, { status: 503 });
      return Response.json({
        output_text: JSON.stringify({
          intent: "pay",
          language: "en",
          changes: ["payment"],
          ambiguous: false,
        }),
      });
    },
  );
  assert.equal(n, 2);
  assert.equal(intent, "pay");
  assert.equal(
    await classify("card?", "fixture", "test", async () => {
      throw new DOMException("timeout", "TimeoutError");
    }),
    "",
  );
  assert.match(providerState.last, /timed out/);
});
