import { setTimeout as sleep } from "node:timers/promises";
import { kinds } from "./tms.mjs";
export const start = Date.parse("2026-12-23T09:30:00+05:30");
export const seeds = [
  ["4821", "Cedar & Co.", "CUSTOMER_NOT_REACHABLE", "hinglish", 28],
  ["6035", "Cotton Lane", "ADDRESS_ISSUE", "en", 23],
  ["7192", "Mango Market", "COD_NOT_READY", "hi", 18],
  ["1476", "Kaveri Home", "FUTURE_DELIVERY_REQUESTED", "ta", 13],
  ["8094", "Cotton Lane", "CUSTOMER_REFUSED", "en", 9],
  ["3270", "Cedar & Co.", "ADDRESS_ISSUE", null, 4],
];
export function courier(db) {
  db.exec("CREATE TABLE IF NOT EXISTS fixture(id TEXT PRIMARY KEY,data TEXT)");
  return async function simulate(c, path, body, id) {
    const lookup = () =>
      JSON.parse(
        db.prepare("SELECT data FROM fixture WHERE id=?").get(c.id)?.data ||
          "null",
      ) || {
        awb: c.awb,
        status: "NDR",
        timeline: [],
        payment_mode: "COD",
        writes: 0,
      };
    const s = lookup();
    if (!body) return s;
    if (s.timeline.some((t) => t.id === id)) return s;
    const action = path.split("/").at(-1);
    if (action === "reattempt") {
      s.next_attempt = body;
      s.status = kinds[action];
    }
    if (action === "address") s.address = body;
    if (action === "rto") s.status = kinds[action];
    if (action === "opt-out") s.opted_out = true;
    if (action === "payment-mode") s.payment_mode = "PREPAID_PENDING";
    s.timeline.push({
      id,
      event: kinds[action],
      at: new Date(c.now).toISOString(),
    });
    s.writes++;
    db.prepare("INSERT OR REPLACE INTO fixture VALUES(?,?)").run(
      c.id,
      JSON.stringify(s),
    );
    if (c.fault && action === "reattempt") {
      await sleep(1750);
      throw Error("lost response");
    }
    return s;
  };
}
