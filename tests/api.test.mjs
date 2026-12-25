import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
test("HTTP concurrency, takeover, single reminder and silence after STOP", async () => {
  const child = spawn(process.execPath, ["server.mjs"], {
    env: {
      ...process.env,
      PORT: "3198",
      DB_PATH: ":memory:",
      REMINDER_MS: "500",
      TICK_MS: "50",
      ENABLE_EVAL: "false",
      TMS_KEY: "",
      OPS_PASSWORD: "",
    },
  });
  try {
    const api = async (p, b) =>
      fetch(
        "http://127.0.0.1:3198" + p,
        b
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(b),
            }
          : {},
      );
    for (let i = 0; i < 50; i++) {
      try {
        await api("/ready");
        break;
      } catch {
        await wait(50);
      }
    }
    const { cases } = await (await api("/ops/list")).json();
    const [a, b, c] = cases.map((x) => x.id);
    assert.equal((await api("/api/eval/conversations", {})).status, 404);
    await api("/chat/" + a, { text: "pay online" });
    await Promise.all([1, 2, 3].map(() => api("/chat/" + a, { text: "yes" })));
    assert.equal(
      (await (await api("/ops/list")).json()).cases.find((x) => x.id === a)
        .events.length,
      1,
    );
    await api("/ops/" + b + "/take", {});
    assert.deepEqual(
      await (await api("/chat/" + b, { text: "cancel" })).json(),
      { messages: [] },
    );
    await api("/chat/" + b, { text: "STOP" });
    assert.equal(
      (await api("/ops/" + b + "/send", { text: "hello" })).status,
      409,
    );
    await api("/ops/advance", {});
    await api("/ops/advance", {});
    const x = await (await api("/chat/" + c)).json();
    assert.equal(x.chat.length, 2);
    assert.equal(x.state, "Desk");
  } finally {
    child.kill();
  }
});
