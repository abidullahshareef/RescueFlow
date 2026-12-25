import fs from "node:fs";
import { turn, dates, say } from "../agent.mjs";
const rows = fs
  .readFileSync(process.argv[2], "utf8")
  .trim()
  .split("\n")
  .map((s) => JSON.parse(s));
const service = process.argv[3]
  ? JSON.parse(fs.readFileSync(process.argv[3], "utf8"))
  : null;
// Prediction never receives the answer fields.
async function predictCase({ reason_code, language, city, customer_turns }) {
  const c = {
      reason: reason_code,
      lang: language,
      city,
      offline: true,
      now: Date.parse("2026-12-23T09:00:00+05:30"),
    },
    rejected = [];
  let r = {};
  for (const t of customer_turns) {
    r = await turn(c, t, async (pin) =>
      service ? service[pin] === true : pin !== "999999",
    );
    if (r.text === say(c, "pin") && !c.pending) rejected.push(t);
    if (r.action || r.state) break;
  }
  return {
    action:
      r.policy ||
      {
        "payment-mode": "prepaid",
        "opt-out": "opt_out",
        address: "address_update",
      }[r.action] ||
      r.action ||
      (r.state === "Closed"
        ? "close_politely"
        : !customer_turns.length
          ? "no_reply"
          : "unclassified"),
    body: r.body || {},
    rejected,
  };
}
const inputs = rows.map(({ reason_code, language, city, customer_turns }) => ({
  reason_code,
  language,
  city,
  customer_turns,
}));
const predictions = await Promise.all(inputs.map(predictCase));
const norm = (v) => String(v).trim().toLowerCase().replace(/\s+/g, " ");
const scores = {};
function score(k, hit) {
  scores[k] ??= { matches: 0, total: 0 };
  scores[k].total++;
  scores[k].matches += Number(hit);
}
for (const [i, p] of predictions.entries()) {
  const g = rows[i].gold;
  score("action", p.action === g.action);
  score(g.action, p.action === g.action);
  if (g.action === "address_update") {
    for (const key of ["line1", "landmark", "pincode"])
      score(key, norm(p.body[key]) === norm(g[key]));
    if (g.must_reject_pincode)
      score(
        "invalid PIN rejected",
        p.rejected.some((t) => t.includes(g.must_reject_pincode)),
      );
  }
  if (g.action === "reattempt")
    score(
      "date and slot",
      p.body.date ===
        dates(Date.parse("2026-12-23T09:00:00+05:30"))[g.day_offset] &&
        p.body.slot === g.slot,
    );
}
console.table(scores);
console.log(
  "Offline replay ·",
  service ? "supplied serviceability map" : "synthetic PIN predicate",
  dates(Date.parse("2026-12-23T09:00:00+05:30")),
);
