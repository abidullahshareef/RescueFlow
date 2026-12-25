import { test } from "node:test";
import assert from "node:assert/strict";
test("4821, lost response, version checks, duplicate, takeover and silence", async () => {
  Object.assign(process.env, {
    PORT: "3292",
    HOST: "127.0.0.1",
    NODE_ENV: "test",
    DB_PATH: ":memory:",
    TMS_KEY: "",
    OPS_PASSWORD: "",
    ENABLE_EVAL: "false",
    GEMINI_MODEL: "",
    GEMINI_API_KEY: "",
  });
  const { server } = await import("../server.mjs");
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  try {
    const url = "http://127.0.0.1:" + server.address().port;
    const api = async (p, b, code = 200) => {
      const r = await fetch(
        url + p,
        b
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(b),
            }
          : {},
      );
      assert.equal(r.status, code, p);
      return code === 200 ? r.json() : null;
    };
    const list = async () => (await api("/ops/list")).cases;
    const get = async () => (await list()).find((c) => c.awb.endsWith("4821"));
    const id = (await get()).id;
    const send = (text, version, code) =>
      api("/chat/" + id, { text, version }, code);

    await send("Kal subah kar dena.", 0);
    assert.equal((await get()).version, 1);
    await send("Nahi, shaam ko.", 1);
    assert.equal((await get()).decision.slot, "evening");
    assert.equal((await get()).previous.slot, "morning");
    await send("Haan, confirm.", 1, 409);
    assert.equal((await get()).events.length, 0);
    const p = send("Haan, confirm.", 2);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal((await get()).state, "Verifying");
    const booking = await p;
    assert.match(booking.messages[0].text, /Thursday.*shaam/);
    assert.equal((await get()).events.length, 1);
    assert.ok(
      (await get()).history.some((h) => h.event.includes("Response lost")),
    );
    assert.equal((await send("yes")).messages.length, 0);
    assert.ok(!("events" in (await api("/chat/" + id))));
    console.log("4821 verified");
    await api("/ops/reset", { fault: false });
    const items = await list();
    const a = items.find((x) => x.awb.endsWith("4821"));
    const msg = (text) => api("/chat/" + a.id, { text });
    await msg("Kal subah kar dena.");
    await Promise.all([msg("Haan, confirm."), msg("Haan, confirm.")]);
    assert.equal((await get()).events.length, 1);
    const b = items.find((x) => x.awb.endsWith("6035"));
    await api("/ops/" + b.id + "/take", {});
    await api("/chat/" + b.id, { text: "STOP" });
    await api("/ops/" + b.id + "/send", { text: "hello" }, 409);
    await api("/ops/advance", {});
    await api("/ops/advance", {});
    const cases = await list();
    assert.equal(cases.find((x) => x.id === b.id).state, "Stopped");
    assert.equal(cases.find((x) => x.awb.endsWith("7192")).state, "Desk");
    console.log(
      "Normal replay, duplicate confirmation, STOP, reminder and handoff verified",
    );
  } finally {
    server.close();
  }
});
