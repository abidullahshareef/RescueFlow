import { setTimeout as wait } from "node:timers/promises";
export const base = "https://d2fx6o52qv8n2b.cloudfront.net/v1/";
export function client(db, send = fetch, sleep = wait, clock = Date.now) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS limits(id TEXT PRIMARY KEY, due INTEGER)",
  );
  return async function request(c, path, body, id) {
    for (let n = 0; n < 5; n++) {
      for (;;) {
        const delay =
          (db.prepare("SELECT due FROM limits WHERE id=?").get(c.tenant)?.due ||
            0) - clock();
        if (delay > 0) {
          await sleep(delay);
          continue;
        }
        const now = clock();
        if (
          db
            .prepare(
              "INSERT INTO limits VALUES(?,?) ON CONFLICT(id) DO UPDATE SET due=excluded.due WHERE limits.due<=?",
            )
            .run(c.tenant, now + 2050, now).changes
        )
          break;
      }
      let response;
      try {
        response = await send(base + path, {
          method: body ? "POST" : "GET",
          signal: AbortSignal.timeout(12000),
          redirect: "error",
          headers: {
            Authorization: "Bearer " + c.key,
            "Content-Type": "application/json",
            ...(id ? { "Idempotency-Key": id } : {}),
          },
          body: JSON.stringify(body),
        });
        if (response.ok) return await response.json();
      } catch {}
      if (
        response &&
        response.status < 500 &&
        !response.ok &&
        response.status !== 429
      )
        throw Error("rejected");
      if (response?.status === 429) {
        let seconds = Number(response.headers.get("Retry-After")) || 5;
        db.prepare("UPDATE limits SET due=max(due,?) WHERE id=?").run(
          clock() + seconds * 1000,
          c.tenant,
        );
      }
      if (body && response?.status !== 429) throw Error("ambiguous");
      await sleep(600 * 2 ** n + Math.floor(Math.random() * 220));
    }
    throw Error("unavailable");
  };
}

export const kinds = {
  "opt-out": "CUSTOMER_OPTED_OUT",
  rto: "RTO_CONFIRMED",
  "payment-mode": "PAYMENT_LINK_SENT",
  address: "ADDRESS_UPDATED",
  reattempt: "REATTEMPT_SCHEDULED",
};
export function verified(s, { action, body: b }) {
  if (!s.timeline?.some((e) => e.event === kinds[action])) return false;
  switch (action) {
    case "reattempt":
      return s.next_attempt?.slot === b.slot && s.next_attempt?.date === b.date;
    case "address":
      return Object.keys(b).every(
        (k) =>
          String(s.address?.[k]).trim().toLowerCase() ===
          String(b[k]).trim().toLowerCase(),
      );
    case "payment-mode":
      return s.payment_mode?.startsWith("PREPAID");
    case "rto":
      return s.status === "RTO_CONFIRMED";
    case "opt-out":
      return s.opted_out === true;
    default:
      return false;
  }
}
export async function reconcile(c, request, checkpoint = () => {}) {
  const j = c.job,
    path = "shipments/" + encodeURIComponent(c.awb);
  async function inspect() {
    const s = await request(c, path);
    if (s.awb !== c.awb) throw Error("wrong shipment");
    c.events = s.timeline.map(({ event, at }) => ({ event, at }));
    if (verified(s, j)) return true;
    if (
      s.opted_out ||
      (j.action === "reattempt" &&
        (s.next_attempt || s.timeline.some((x) => x.event === kinds.reattempt)))
    ) {
      j.conflict = true;
      throw Error("mismatch");
    }
    return false;
  }
  if (await inspect()) return;
  if (j.sent) {
    await wait(320);
    if (await inspect()) return;
  }
  for (let i = 0; i < 2; i++) {
    if (j.rejected || j.conflict || j.attempts >= 2) break;
    j.sent = true;
    j.attempts = (j.attempts || 0) + 1;
    checkpoint();
    try {
      await request(c, path + "/" + j.action, j.body, j.id);
    } catch (e) {
      if (e.message === "rejected") j.rejected = true;
      else j.ambiguous = true;
      checkpoint();
    }
    if (await inspect()) return;
    await wait(350 + Math.random() * 150);
    if (await inspect()) return;
  }
  throw Error("unverified");
}
