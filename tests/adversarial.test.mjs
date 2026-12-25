import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { turn, dates, stop } from "../agent.mjs";
import { providerState } from "../model.mjs";
const day = dates().slice(1).find(Boolean);
const local = () => ({ offline: true, lang: "en", city: "Delhi" });
test("corrections, partial turns and unrelated questions cannot reuse consent", async () => {
  for (const [slot, correction, yes, lang] of [
    ["morning", "evening", "yes", "en"],
    ["subah", "shaam", "haan", "hinglish"],
    ["सुबह", "शाम", "हाँ", "hi"],
    ["காலை", "மாலை", "ஆம்", "ta"],
  ]) {
    const c = local();
    assert.equal((await turn(c, yes)).action, undefined);
    await turn(c, day + " " + slot);
    await turn(c, correction);
    assert.equal(c.lang, lang);
    assert.equal((await turn(c, yes)).body.slot, "evening");
    await turn(c, "What is the weather tomorrow?");
    assert.ok(!c.pending);
    assert.equal((await turn(c, yes)).action, undefined);
  }
  for (const bad of [
    "midnight",
    "रात",
    "இரவு",
    "raat",
    "Sunday morning",
    "2088-03-03 morning",
  ]) {
    const c = local();
    await turn(c, day + " afternoon");
    await turn(c, bad);
    assert.equal((await turn(c, "yes")).action, undefined);
  }
});
test("multilingual opt-out and abuse dominate pending actions", async () => {
  for (const t of [
    "STOP!",
    "Please stop messaging",
    "message mat karo",
    "संदेश मत भेजो",
    "செய்தி அனுப்ப வேண்டாம்",
  ]) {
    assert.ok(stop(t));
    assert.equal(
      (await turn({ ...local(), pending: { action: "rto" } }, t)).action,
      "opt-out",
    );
  }
  for (const t of ["idiot", "bakwaas", "बेवकूफ", "முட்டாள்"]) {
    const c = local();
    await turn(c, "cancel");
    const r = await turn(c, t);
    assert.ok(!r.action && !c.pending);
    assert.equal(r.state, "Closed");
  }
});
test("multi-component street and PIN corrections retain exact landmark", async () => {
  const c = local();
  const pin = async (p) => p === "600001";
  await turn(c, "Flat 6, Block C, 42 Test Street, near Blue Arch, 12345", pin);
  assert.ok(!c.pending);
  await turn(c, "999999", pin);
  assert.ok(!c.pending);
  await turn(c, "600001", pin);
  assert.deepEqual(c.pending.body, {
    line1: "flat 6, block c, 42 test street",
    landmark: "blue arch",
    city: "Delhi",
    pincode: "600001",
  });
  await turn(c, "landmark: red sign", pin);
  assert.equal(c.pending.body.landmark, "red sign");
});
test("mock HTTP Gemini contract, actual decision, safety and visible fallback", async () => {
  let request,
    mode = "pay";
  const http = createServer(async (req, res) => {
    let text = "";
    for await (const part of req) text += part;
    request = { url: req.url, headers: req.headers, body: JSON.parse(text) };
    if (mode === "offline") {
      res.writeHead(503);
      res.end();
      return;
    }
    res.end(
      JSON.stringify({
        status: "completed",
        steps: [
          {
            type: "model_output",
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  intent: mode,
                  language: "en",
                  changes: ["payment"],
                  ambiguous: false,
                }),
              },
            ],
          },
        ],
      }),
    );
  });
  await new Promise((r) => http.listen(0, "127.0.0.1", r));
  const send = (url, opts) => {
    assert.equal(
      url,
      "https://generativelanguage.googleapis.com/v1beta/interactions",
    );
    return fetch(
      "http://127.0.0.1:" + http.address().port + new URL(url).pathname,
      opts,
    );
  };
  const original = [process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL];
  process.env.GEMINI_API_KEY = "fixture";
  process.env.GEMINI_MODEL = "test-model";
  try {
    const c = { lang: "en" };
    const text = "Can I use a card? Example Person 0123456789, 42 Demo Street";
    assert.ok(!(await turn(local(), text, async () => true)).action);
    await turn(c, text, async () => true, send);
    assert.equal(c.pending.action, "payment-mode");
    assert.equal(c.inference, "Gemini · pay");
    assert.equal(request.headers["x-goog-api-key"], "fixture");
    assert.equal(request.headers["api-revision"], "2026-05-20");
    assert.equal(request.body.store, false);
    assert.ok(
      request.body.response_format.schema.properties.intent.enum.includes(
        "pay",
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(request.body),
      /0123456789|example person|demo street|fixture|42/i,
    );
    assert.equal((await turn(c, "yes", null, send)).action, "payment-mode");
    for (mode of ["return", "drop table", "offline"]) {
      const z = { lang: "en" };
      const r = await turn(z, "Can I use a card?", null, send);
      assert.ok(!r.action && !z.pending);
      assert.match(z.inference, /Local fallback/);
    }
    assert.ok(providerState.failures >= 3);
  } finally {
    http.close();
    for (const [i, k] of ["GEMINI_API_KEY", "GEMINI_MODEL"].entries())
      if (original[i]) process.env[k] = original[i];
      else delete process.env[k];
  }
});
test("brand restrictions route to desk and cannot override opt-out", async () => {
  const c = { ...local(), brandPolicy: { actions: ["address"] } };
  assert.equal((await turn(c, "UPI")).state, "Desk");
  assert.equal((await turn(c, "yes")).action, undefined);
  assert.equal((await turn(c, "STOP")).action, "opt-out");
});
