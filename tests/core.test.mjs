import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { turn, dates, opening } from "../agent.mjs";
import { client, reconcile } from "../tms.mjs";
test("slot confirmation and changes", async () => {
  const c = { lang: "en" };
  const date = dates().slice(1).find(Boolean);
  await turn(c, date + " morning");
  assert.equal(c.pending.body.slot, "morning");
  await turn(c, "evening");
  assert.equal((await turn(c, "yes")).body.slot, "evening");
  await turn(c, "2050-01-01 morning");
  assert.equal(c.pending, undefined);
  assert.equal(dates(Date.parse("2026-12-27T10:00Z"))[0], "");
  await turn(c, "hindi");
  assert.match(opening(c), /समय/);
  await turn(c, "tamil");
  assert.match(opening(c), /நேரம்/);
});
test("serviceability, correction, refusal and opt out", async () => {
  let c = { lang: "en", city: "Delhi", reason: "ADDRESS_ISSUE" };
  await turn(c, "42 Hill Road, gate, 999999", async () => false);
  assert.ok(!c.pending);
  await turn(c, "110001", async () => true);
  assert.equal(c.pending.body.landmark, "gate");
  assert.equal((await turn(c, "STOP")).action, "opt-out");
  c = { lang: "en" };
  assert.equal((await turn(c, "cancel")).action, undefined);
  assert.equal((await turn(c, "yes")).action, "rto");
  assert.equal((await turn(c, "refund please")).policy, "no_promise");
  assert.equal((await turn(c, "idiots")).state, "Closed");
});
test("rate budget and retries across clients sharing SQLite", async () => {
  let now = 0,
    calls = [];
  const db = new DatabaseSync(":memory:");
  const request = client(
    db,
    async () => {
      calls.push(now);
      return new Response("{}", {
        status: [429, 500, 200][calls.length - 1] || 200,
        headers: { "Retry-After": "6" },
      });
    },
    async (ms) => {
      now += ms;
    },
    () => now,
  );
  await request({ tenant: "a" }, "ndr");
  assert.ok(calls[1] >= 6000 && calls[2] - calls[1] >= 2050);
  for (let i = 0; i < 31; i++) await request({ tenant: "a" }, "ndr");
  assert.ok(calls[33] - calls[3] >= 60000);
});
test("successful booking with lost response, restart and replay", async () => {
  let writes = 0,
    s = { awb: "TEST", timeline: [], address: {}, payment_mode: "COD" };
  let c = {
    awb: "TEST",
    job: {
      id: "fixed",
      action: "reattempt",
      body: { slot: "morning", date: "2026-12-24" },
    },
  };
  async function request(ctx, p, b, id) {
    if (!b) return s;
    assert.equal(id, "fixed");
    writes++;
    s.next_attempt = b;
    s.timeline.push({ event: "REATTEMPT_SCHEDULED" });
    throw Error("lost");
  }
  await reconcile(c, request);
  await reconcile(structuredClone(c), request);
  assert.equal(writes, 1);
});
import { classify } from "../model.mjs";
test("structured provider receives only categories and rejects invalid output", async () => {
  let payload;
  const reply = async (url, options) => {
    payload = options.body;
    return Response.json({
      steps: [
        {
          content: [
            {
              text: '{"intent":"pay","language":"en","changes":["payment"],"ambiguous":false}',
            },
          ],
        },
      ],
    });
  };
  assert.equal(
    await classify(
      "customer example 0123456789, 42 Demo Street, card?",
      "test",
      "test",
      reply,
    ),
    "pay",
  );
  assert.doesNotMatch(payload, /0123456789|demo|street|customer example/i);
  assert.equal(
    await classify("card?", "test", "test", async () =>
      Response.json({ output_text: '{"intent":"send money"}' }),
    ),
    "",
  );
});

test("rejects mismatched evidence without a second booking", async () => {
  const c = {
    awb: "RF",
    job: { action: "reattempt", body: { date: "2026-12-24", slot: "evening" } },
  };
  let writes = 0;
  await assert.rejects(
    reconcile(c, async (ctx, path, b) => {
      if (b) writes++;
      return {
        awb: "RF",
        timeline: [{ event: "REATTEMPT_SCHEDULED" }],
        next_attempt: { date: "2026-12-24", slot: "morning" },
      };
    }),
    /mismatch/,
  );
  assert.equal(writes, 0);
});

import { valid } from "../agent.mjs";
test("IST midnight and expired windows", () => {
  const c = { now: Date.parse("2026-12-23T18:29:59Z") };
  assert.equal(dates(c.now)[0], "2026-12-23");
  assert.equal(valid(c, { date: "2026-12-23", slot: "evening" }), false);
  c.now += 1000;
  assert.equal(dates(c.now)[0], "2026-12-24");
  assert.equal(valid(c, { date: "2026-12-24", slot: "morning" }), true);
});
