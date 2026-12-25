// Explicit opt-in test. Never takes an existing tenant as input.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { dates } from "../agent.mjs";
import { base, client } from "../tms.mjs";
import { DatabaseSync } from "node:sqlite";
if (process.argv[2] !== "--fresh")
  throw Error("Pass --fresh to create a sandbox tenant");
const privateValue = () => randomBytes(32).toString("hex");
const request = client(new DatabaseSync(":memory:"));
const tenantResponse = await fetch(base + "sandbox/tenants", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "RescueFlow QA" }),
});
if (!tenantResponse.ok) throw Error("Could not create tenant");
const { api_key: key } = await tenantResponse.json();
if (!key) throw Error("Missing test key");
const ctx = { key, tenant: "qa" };
const { data } = await request(ctx, "ndr?status=open&page=1&per_page=50");
const url = "http://127.0.0.1:3197";
const child = spawn(process.execPath, [...process.execArgv, "server.mjs"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: "3197",
    ENABLE_EVAL: "true",
    TMS_KEY: "",
    GEMINI_API_KEY: "",
    DATA_SECRET: privateValue(),
    OPS_PASSWORD: privateValue(),
    DB_PATH: ":memory:",
  },
});
async function post(path, body) {
  const r = await fetch(url + "/api/eval/conversations" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, 200);
  return r.json();
}
try {
  await delay(2300);
  const scenarios = [
    [dates().slice(1).find(Boolean) + " காலை", "REATTEMPT_SCHEDULED"],
    ["STOP", "CUSTOMER_OPTED_OUT"],
    ["ऑनलाइन भुगतान", "PAYMENT_LINK_SENT"],
    ["Cancel karo", "RTO_CONFIRMED"],
    [
      "Flat 4, Block C, 42 Test Road, near Demo Gate, " +
        data[4].address.pincode,
      "ADDRESS_UPDATED",
    ],
  ];
  for (const [i, [t, event]] of scenarios.entries()) {
    let { conversation_id: id, messages } = await post("", {
      awb: data[i].awb,
      tms_api_key: key,
    });
    assert.ok(id && messages[0].text);
    const send = (text) => post("/" + id + "/messages", { text });
    const first = await send(t);
    if (t === "STOP") assert.equal(first.messages.length, 0);
    else {
      assert.ok(first.messages[0]?.text);
      const yes = ["ஆம்", "yes", "हाँ", "haan", "yes"][i];
      const replies = await Promise.all([send(yes), send(yes)]);
      assert.equal(replies.flatMap((r) => r.messages).length, 1);
    }
    const c = await (await fetch(url + "/chat/" + id)).json();
    assert.equal(c.checking, false);
    assert.ok(["Rescued", "Returned", "Stopped"].includes(c.state));
    await delay(2150);
    const remote = await request(ctx, "shipments/" + data[i].awb);
    assert.equal(remote.timeline.filter((e) => e.event === event).length, 1);
    await delay(2150);
    assert.equal((await send("yes")).messages.length, 0);
    console.log(event, "verified once");
  }
} finally {
  child.kill();
}
