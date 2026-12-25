import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
test("two handlers share SQLite and honor STOP during verification", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rf-workers-"));
  Object.assign(process.env, {
    PORT: "3295",
    HOST: "127.0.0.1",
    NODE_ENV: "test",
    DB_PATH: path.join(dir, "shared.sqlite"),
    TMS_KEY: "",
    OPS_PASSWORD: "",
    ENABLE_EVAL: "false",
    GEMINI_MODEL: "",
    GEMINI_API_KEY: "",
  });
  const left = await import("../server.mjs?left");
  process.env.PORT = "3296";
  const right = await import("../server.mjs?right");
  await delay(100);
  async function api(port, path, b) {
    const r = await fetch(
      "http://127.0.0.1:" + port + path,
      b
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(b),
          }
        : {},
    );
    assert.equal(r.status, 200);
    return r.json();
  }
  const cases = async () => (await api(3295, "/ops/list")).cases;
  try {
    const a = (await cases()).find((c) => c.awb.endsWith("4821"));
    const send = (port, text) => api(port, "/chat/" + a.id, { text });
    await send(3295, "Kal subah kar dena.");
    await send(3296, "Nahi, shaam ko.");
    await Promise.all([send(3295, "Haan, confirm."), send(3296, "yes")]);
    const result = (await cases()).find((c) => c.id === a.id);
    assert.equal(result.events.length, 1);
    assert.equal(
      result.history.filter((e) => e.event === "verified_reattempt").length,
      1,
    );
    const shared = new DatabaseSync(process.env.DB_PATH);
    assert.equal(
      JSON.parse(
        shared.prepare("SELECT data FROM fixture WHERE id=?").get(a.id).data,
      ).writes,
      1,
    );
    shared.close();
    console.log(
      "Two independently loaded handlers, shared in-memory database, one commit and one local result",
    );
    await api(3295, "/ops/reset", { fault: true });
    const b = (await cases()).find((c) => c.awb.endsWith("4821"));
    const post = (port, text) => api(port, "/chat/" + b.id, { text });
    await post(3295, "Kal subah kar dena.");
    const p = post(3295, "Haan, confirm.");
    await delay(200);
    const q = post(3296, "STOP");
    const values = await Promise.all([p, q]);
    assert.ok(values.every((r) => r.messages.length === 0));
    assert.equal((await cases()).find((x) => x.id === b.id).state, "Stopped");
    console.log("STOP racing a lost response suppressed the acknowledgment");
  } finally {
    left.server.close();
    right.server.close();
    fs.rmSync(dir, { force: true, recursive: true });
  }
});
