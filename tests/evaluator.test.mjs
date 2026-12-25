import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
test("cookie-free evaluator with synthetic lost response", async () => {
  Object.assign(process.env, {
    PORT: "3293",
    HOST: "127.0.0.1",
    NODE_ENV: "test",
    DB_PATH: ":memory:",
    TMS_KEY: "",
    OPS_PASSWORD: "fixture",
    DATA_SECRET: "x".repeat(32),
    ENABLE_EVAL: "true",
    GEMINI_MODEL: "",
    GEMINI_API_KEY: "",
  });
  const base = "http://127.0.0.1:3293",
    original = globalThis.fetch;
  let writes = 0;
  const remote = {
    awb: "SYNTH",
    status: "NDR",
    timeline: [],
    payment_mode: "COD",
  };
  globalThis.fetch = async (url, o) => {
    if (url.startsWith(base)) return original(url, o);
    assert.ok(url.startsWith("https://d2fx6o52qv8n2b.cloudfront.net/v1/"));
    assert.equal(o.headers.Authorization, "Bearer synthetic");
    if (url.includes("ndr?"))
      return Response.json({
        data: [
          {
            ndr_id: "test-id",
            awb: "SYNTH",
            brand: "Test",
            payment_mode: "COD",
            customer: { preferred_language: "hinglish" },
            address: { city: "Delhi" },
            reason_code: "CUSTOMER_NOT_REACHABLE",
          },
        ],
      });
    if (o.method === "POST") {
      writes++;
      assert.ok(o.headers["Idempotency-Key"]);
      const { date, slot } = JSON.parse(o.body);
      assert.equal(slot, "evening");
      remote.next_attempt = { slot, date };
      remote.timeline.push({
        at: new Date().toISOString(),
        event: "REATTEMPT_SCHEDULED",
      });
      throw Error("lost");
    }
    return Response.json(remote);
  };
  const { server } = await import("../server.mjs");
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  async function post(path, body) {
    const r = await fetch(base + "/api/eval/conversations" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, 200);
    return r.json();
  }
  try {
    const { conversation_id: id, messages } = await post("", {
      awb: "SYNTH",
      tms_api_key: "synthetic",
    });
    assert.ok(messages[0].text);
    const msg = (text) => post("/" + id + "/messages", { text });
    const date = (await import("../agent.mjs")).dates().slice(1).find(Boolean);
    await msg(date + " morning");
    await msg("Nahi, shaam ko.");
    const replies = await Promise.all([msg("Haan, confirm."), msg("yes")]);
    assert.equal(replies.flatMap((x) => x.messages).length, 1);
    assert.equal(writes, 1);
    const chat = await (await fetch(base + "/chat/" + id)).json();
    assert.equal(chat.state, "Rescued");
    assert.ok(!("history" in chat));
    console.log(
      "Cookie-free evaluator HTTP round trip, synthetic dropped response and concurrent confirmation passed",
    );
  } finally {
    server.close();
    globalThis.fetch = original;
  }
});
