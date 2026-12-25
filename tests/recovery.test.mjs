import { test } from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
test("restart after dropped response across encrypted SQLite and evaluator keys", async () => {
  const root = fs.mkdtempSync(os.tmpdir() + "/flow-");
  const url = "http://127.0.0.1:3196";
  let child;
  async function start() {
    child = spawn(
      process.execPath,
      ["--import", "./tests/fault.mjs", "server.mjs"],
      {
        env: {
          ...process.env,
          TEST_ROOT: root,
          PORT: "3196",
          DB_PATH: root + "/db",
          TMS_KEY: "",
          ENABLE_EVAL: "true",
          DATA_SECRET: "x".repeat(32),
          OPS_PASSWORD: "fixture",
          TICK_MS: "250",
        },
      },
    );
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(url + "/ready")).ok) return;
      } catch {}
      await wait(100);
    }
    throw Error("boot");
  }
  async function post(p, b) {
    let r = await fetch(url + "/api/eval/conversations" + p, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b),
    });
    assert.equal(r.status, 200);
    return r.json();
  }
  try {
    await start();
    const [a, b] = await Promise.all(
      ["fixture-a", "fixture-b"].map((tms_api_key) =>
        post("", { awb: "FIXTURE", tms_api_key }),
      ),
    );
    assert.notEqual(a.conversation_id, b.conversation_id);
    const path = "/" + a.conversation_id + "/messages";
    await post(path, { text: "pay online" });
    const exited = once(child, "exit");
    await assert.rejects(post(path, { text: "yes" }));
    assert.equal((await exited)[0], 86);
    await start();
    const read = async (c) =>
      (await fetch(url + "/chat/" + c.conversation_id)).json();
    for (let i = 0; i < 160 && (await read(a)).state !== "Rescued"; i++)
      await wait(100);
    assert.equal((await read(a)).state, "Rescued");
    assert.equal((await read(b)).state, "Waiting");
    assert.equal(
      fs
        .readFileSync(root + "/commit", "utf8")
        .trim()
        .split("\n").length,
      1,
    );
  } finally {
    child?.kill();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
