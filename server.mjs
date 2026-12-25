import { courier, start, seeds } from "./demo.mjs";
import { valid, summary } from "./agent.mjs";
import { setTimeout as wait } from "node:timers/promises";
import { providerState } from "./model.mjs";
import express from "express";
import { DatabaseSync } from "node:sqlite";
import {
  randomUUID,
  timingSafeEqual,
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { say, opening, turn, stop, affirmative } from "./agent.mjs";
import { client, reconcile } from "./tms.mjs";
const env = process.env,
  live = !!env.TMS_KEY,
  evaluation = env.ENABLE_EVAL === "true";
if (
  (live || evaluation || env.NODE_ENV === "production") &&
  (!env.OPS_PASSWORD || !env.DATA_SECRET || env.DATA_SECRET.length < 32)
)
  throw Error("Configure OPS_PASSWORD and DATA_SECRET");
if (!!env.GEMINI_API_KEY !== !!env.GEMINI_MODEL)
  throw Error("Configure both Gemini settings or neither");
if (
  env.NODE_ENV === "production" &&
  (!env.DB_PATH || env.DB_PATH === ":memory:" || !env.TMS_KEY)
)
  throw Error("Production requires a persistent DB_PATH and a sandbox TMS_KEY");
for (const name of ["TICK_MS", "REMINDER_MS", "PORT", "PILOT_COST_INR"])
  if (
    env[name] &&
    (!Number.isFinite(Number(env[name])) ||
      Number(env[name]) < 0 ||
      (name !== "PILOT_COST_INR" && Number(env[name]) === 0))
  )
    throw Error("Invalid numeric configuration");
if (
  env.DELIVERED_RESCUES &&
  (!Number.isSafeInteger(Number(env.DELIVERED_RESCUES)) ||
    Number(env.DELIVERED_RESCUES) < 0)
)
  throw Error("Invalid delivered count");
const policies = JSON.parse(env.BRAND_POLICIES || "{}");
for (const p of Object.values(policies)) {
  if (
    !["formal", "friendly", undefined].includes(p.tone) ||
    !["en", "hi", "ta", "hinglish", undefined].includes(p.language) ||
    (p.actions &&
      (!Array.isArray(p.actions) ||
        !p.actions.every((a) =>
          ["payment-mode", "address", "reattempt", "rto"].includes(a),
        )))
  )
    throw Error("Invalid brand settings");
}
const hash = (s) => createHash("sha256").update(s).digest("hex");
const secret = Buffer.from(hash(env.DATA_SECRET || "local demo"), "hex");
const db = new DatabaseSync(
  env.DB_PATH || (env.DATA_SECRET ? "flow.sqlite" : "demo.sqlite"),
);
db.exec(
  "PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL;CREATE TABLE IF NOT EXISTS control(k TEXT PRIMARY KEY,v TEXT);CREATE TABLE IF NOT EXISTS leases(k TEXT PRIMARY KEY,owner TEXT,until INTEGER); CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY,tenant TEXT,awb TEXT,data TEXT,UNIQUE(tenant,awb))",
);
const api = client(db),
  app = express(),
  ops = env.TMS_KEY || "demo",
  tenant = hash(ops);
const simulated = courier(db);
const get = (k) =>
  String(db.prepare("SELECT v FROM control WHERE k=?").get(k)?.v ?? "");
const set = (k, v) =>
  db.prepare("INSERT OR REPLACE INTO control VALUES(?,?)").run(k, String(v));
const now = (c) => (c.demo ? start + Number(get("offset") || 0) : Date.now());
const stamp = (c) => new Date(now(c)).toISOString();
const masked = (c) => "•••• " + c.awb.slice(-4);
function atomic(fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
function save(c) {
  c.revision = (c.revision || 0) + 1;
  if (c.demo) c.now = now(c);
  const iv = randomBytes(12),
    enc = createCipheriv("aes-256-gcm", secret, iv);
  const bytes = Buffer.concat([
    iv,
    enc.update(JSON.stringify(c)),
    enc.final(),
    enc.getAuthTag(),
  ]);
  db.prepare(
    "INSERT INTO cases VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
  ).run(c.id, c.tenant, hash(c.ndr || c.awb), bytes);
}
function decode(row) {
  if (!row) return;
  const b = row.data,
    d = createDecipheriv("aes-256-gcm", secret, b.slice(0, 12));
  d.setAuthTag(b.slice(-16));
  return JSON.parse(
    Buffer.concat([d.update(b.slice(12, -16)), d.final()]).toString(),
  );
}
const read = (id) =>
  decode(db.prepare("SELECT data FROM cases WHERE id=?").get(id));
const find = (k, a) =>
  decode(
    db
      .prepare("SELECT data FROM cases WHERE tenant=? AND awb=?")
      .get(hash(k), hash(a)),
  );
const list = (all = false) =>
  db
    .prepare("SELECT data FROM cases" + (all ? "" : " WHERE tenant=?"))
    .all(...(all ? [] : [tenant]))
    .map(decode);
const locks = new Map();
async function serial(id, fn) {
  const token = randomUUID();
  const claim = db.prepare(
    "INSERT INTO leases VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET owner=excluded.owner,until=excluded.until WHERE leases.until<=?",
  );
  while (!claim.run(id, token, Date.now() + 3000, Date.now()).changes)
    await wait(55);
  locks.set(id, token);
  const beat = setInterval(
    () =>
      db
        .prepare("UPDATE leases SET until=? WHERE k=? AND owner=?")
        .run(Date.now() + 3000, id, token),
    700,
  );
  try {
    return await fn();
  } finally {
    clearInterval(beat);
    locks.delete(id);
    db.prepare("DELETE FROM leases WHERE k=? AND owner=?").run(id, token);
  }
}
function audit(c, event) {
  (c.history ??= []).push({ at: stamp(c), event });
}
function add(c, role, text) {
  if (
    !text ||
    (role !== "customer" &&
      (get("stop:" + c.id) ||
        c.stopped ||
        (role === "assistant" && get("pause:" + c.id))))
  )
    return;
  c.chat.push({ id: randomUUID(), role, text, at: now(c) });
}
function create(key, e, demo = false) {
  const prev = find(key, e.ndr_id || e.awb);
  if (prev) return prev;
  const brandPolicy = Object.hasOwn(policies, e.brand) ? policies[e.brand] : {};
  const c = {
    brandPolicy,
    history: [],
    proposals: [],
    actions: [],
    version: 0,
    now: demo ? start : undefined,
    fault: demo && e.awb.endsWith("4821") && get("fault") !== "off",
    payment: e.payment_mode || "COD",
    attemptNo: e.attempt_no || 1,
    historical:
      !demo &&
      Date.parse(e.attempted_at) <
        Number(get("pilot:" + hash(key)) || Date.now() - 1800000),
    ndr: e.ndr_id,
    id: randomUUID(),
    key,
    tenant: hash(key),
    demo,
    awb: e.awb,
    reason: e.reason_code,
    brand: e.brand,
    city: e.address.city,
    lang: e.customer.preferred_language || brandPolicy.language,
    attempt: Date.parse(e.attempted_at) || Date.now(),
    start: demo ? start : Date.now(),
    state: "Waiting",
    events: [],
    chat: [],
  };
  const greeting =
    brandPolicy.tone === "friendly"
      ? { hi: "नमस्ते! ", ta: "வணக்கம்! ", hinglish: "Namaste! " }[c.lang] || "Hi! "
      : "";
  if (get("paused:" + c.tenant)) {
    c.state = "Desk";
    audit(c, "paused_before_outreach");
    save(c);
    return c;
  }
  add(
    c,
    "assistant",
    greeting +
      c.brand +
      " " +
      masked(c) +
      " · " +
      (demo && c.awb.endsWith("4821")
        ? "Aap se contact nahi ho paya. Delivery kab karein? Kal subah ya shaam?"
        : opening(c)),
  );
  audit(c, "conversation_started");
  if (opening(c) === say(c, "desk")) {
    c.state = "Desk";
    audit(c, "brand_policy_handoff");
  }
  save(c);
  return c;
}
function seed() {
  for (const [ref, brand, reason_code, preferred_language, age] of seeds)
    create(
      ops,
      {
        awb: "RF26" + ref,
        ndr_id: "fixture-" + ref,
        brand,
        reason_code,
        attempted_at: new Date(start - Number(age) * 60000).toISOString(),
        address: { city: "Delhi" },
        customer: { preferred_language },
      },
      true,
    );
}
if (!live) atomic(seed);
function outcome(c, j) {
  if (j.action === "reattempt")
    return (
      ({
        en: "Booking verified",
        hinglish: "Booking confirm ho gayi",
        hi: "बुकिंग की पुष्टि हुई",
        ta: "பதிவு உறுதியானது",
      }[c.lang] || "Booking verified") +
      " · " +
      summary(c, j.body) +
      " ✓"
    );
  return (
    say(c, "done") +
    (j.action === "payment-mode" ? " · " + say(c, "change") : "")
  );
}
async function finish(c) {
  const j = c.job;
  try {
    await reconcile(c, c.demo ? simulated : api, () => save(c));
  } catch (err) {
    c.review = j.conflict
      ? "Courier details differ"
      : j.rejected
        ? "Courier rejected this change"
        : "No matching courier evidence";
    c.state = c.stopped ? "Stopped" : "Desk";
    audit(c, c.review);
    if (!c.stopped) {
      c.uncertain = j;
      delete c.job;
    } else {
      j.attempts = 0;
      j.rejected = false;
      j.retryAt = Date.now() + 60000;
    }
    save(c);
    throw err;
  }
  if (j.ambiguous) audit(c, "Response lost · matched courier read-back");
  c.actions ??= [];
  c.actions.push({ ...j, verified: now(c), evidence: c.events });
  c.outcome = j.action;
  c.end = now(c);
  c.state = c.stopped ? "Stopped" : j.action === "rto" ? "Returned" : "Rescued";
  delete c.pending;
  delete c.job;
  delete c.review;
  delete c.uncertain;
  audit(c, "verified_" + j.action);
  if (!c.stopped) add(c, "assistant", outcome(c, j));
  save(c);
}
async function processTurn(c, t) {
  if (c.demo) c.now = now(c);
  if (get("stop:" + c.id) && !stop(t)) return;
  if (c.stopped) {
    if (c.job) await finish(c);
    return;
  }
  if (stop(t)) {
    audit(c, "outreach_suppressed");
    c.stopped = true;
    c.state = "Stopped";
    delete c.pending;
    c.job = { action: "opt-out", body: {}, id: randomUUID() };
    add(c, "customer", t);
    save(c);
    await finish(c);
    return;
  } else if (c.uncertain) {
    add(c, "customer", t);
    save(c);
    return;
  } else if (c.job) {
    await finish(c);
    return;
  } else if (c.state === "Closed") return;
  if (c.end) {
    if (affirmative(t)) return;
    if (c.chat.some((m) => m.role === "customer" && m.text === t)) return;
    add(c, "customer", t);
    if (!["Desk", "Human"].includes(c.state)) {
      c.state = "Desk";
      audit(c, "post_confirmation_review");
      add(c, "assistant", say(c, "locked"));
    }
    save(c);
    return;
  }
  add(c, "customer", t);
  const pending = c.pending;
  if (c.state === "Human" || c.state === "Desk" || get("paused:" + c.tenant)) {
    if (c.state !== "Human") c.state = "Desk";
    delete c.pending;
    save(c);
    return;
  }
  let r;
  try {
    r = await turn(c, t, async (pin) =>
      c.demo ? pin !== "999999" : (await api(c, "pincodes/" + pin)).serviceable,
    );
  } catch (e) {
    delete c.pending;
    c.state = "Desk";
    c.review = "PIN service unavailable";
    audit(c, c.review);
    save(c);
    throw e;
  }
  if (
    get("stop:" + c.id) ||
    get("pause:" + c.id) ||
    get("paused:" + c.tenant)
  ) {
    delete c.pending;
    c.state = "Desk";
    save(c);
    return;
  }
  if (c.pending !== pending && pending && !r.action) {
    audit(c, "Superseded review " + c.version);
  }
  if (c.pending && !r.action) {
    c.version = (c.version || 0) + 1;
    c.pending = {
      ...c.pending,
      version: c.version,
      source: c.chat.at(-1).id,
      at: now(c),
    };
    (c.proposals ??= []).push(c.pending);
    c.state = "Active";
  }
  if (r.action) {
    audit(c, "confirmed_" + r.action);
    c.job = { ...r, confirmed: now(c), id: randomUUID() };
    c.state = c.stopped ? "Stopped" : "Verifying";
    save(c);
    await finish(c);
  } else {
    if (c.pending) audit(c, "proposed_" + c.pending.action);
    if (r.state) audit(c, r.state);
    if (c.inference && c.inference !== "Local rules") audit(c, c.inference);
    c.state = r.state || "Active";
    add(c, "assistant", r.text);
    save(c);
  }
}
const result = (c, n = 0) => ({
  messages: c.chat
    .slice(n)
    .filter((m) => m.role !== "customer")
    .map(({ text }) => ({ text })),
});
app.disable("x-powered-by");
app.use(express.json({ limit: "8kb" }));
app.use((req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  );
  next();
});
app.get("/health", (_, res) => {
  const ok =
    Date.now() - heartbeat < Math.max(120000, Number(env.TICK_MS || 30000) * 3);
  res.status(ok ? 200 : 503).json({ ok, heartbeat });
});
app.get("/ready", (_, res) => {
  decode(db.prepare("SELECT data FROM cases LIMIT 1").get());
  res.status(live && sync === "Retry scheduled" ? 503 : 200).json({
    storage: true,
    mode: live ? "sandbox" : "demo",
    sync,
    evaluator: evaluation,
    provider: env.GEMINI_MODEL ? providerState : "Local rules",
  });
});
if (evaluation)
  app.post("/api/eval/conversations", async (req, res) => {
    const { awb, tms_api_key: key } = req.body || {};
    if (
      typeof awb !== "string" ||
      !/^[\w-]{1,100}$/.test(awb) ||
      typeof key !== "string" ||
      !key.trim() ||
      key.trim() !== key ||
      key.length > 1024 ||
      key === "demo"
    )
      return res.sendStatus(400);
    let c;
    {
      const ctx = { tenant: hash(key), key };
      const e = (
        await api(ctx, "ndr?awb=" + encodeURIComponent(awb))
      ).data.find((x) => x.awb === awb);
      if (!e) return res.sendStatus(404);
      const cached = find(key, e.ndr_id || awb);
      if (cached)
        return res.json({
          conversation_id: cached.id,
          messages: cached.stopped ? [] : result(cached).messages.slice(0, 1),
        });
      const s = await api(ctx, "shipments/" + awb);
      if (s.opted_out || s.status !== "NDR") return res.sendStatus(409);
      c = create(key, e);
    }
    res.json({
      conversation_id: c.id,
      messages: c.stopped ? [] : result(c).messages.slice(0, 1),
    });
  });
function inbound(isEval) {
  return async (req, res) => {
    const item = read(req.params.id);
    if (
      !item ||
      (isEval && item.demo) ||
      (!evaluation && item.tenant !== tenant)
    )
      return res.sendStatus(404);
    const text = req.body?.text;
    if (typeof text !== "string" || !text.trim() || text.length > 700)
      return res.sendStatus(400);
    if (stop(text)) set("stop:" + item.id, 1);
    return serial(req.params.id, async () => {
      const c = read(req.params.id),
        t = req.body.text;
      if (!c || (isEval && c.demo) || (!evaluation && c.tenant !== tenant))
        return res.sendStatus(404);
      if (typeof t !== "string" || !t.trim() || t.length > 700)
        return res.sendStatus(400);
      if (
        !stop(t) &&
        !isEval &&
        req.body.version !== undefined &&
        req.body.version !== (c.pending?.version || 0)
      )
        return res.sendStatus(409);
      if (
        !stop(t) &&
        affirmative(t) &&
        item.pending?.version !== c.pending?.version
      )
        return res.json({ messages: [] });
      const n = c.chat.length;
      await processTurn(c, t.trim());
      res.json(result(c, n));
    });
  };
}
if (evaluation) app.post("/api/eval/conversations/:id/messages", inbound(true));
app.post("/chat/:id", inbound(false));
app.get("/chat/:id", (req, res) => {
  const c = read(req.params.id);
  if (!c || (!evaluation && c.tenant !== tenant)) return res.sendStatus(404);
  res.json(customer(c));
});
function customer(c) {
  const { id, brand, lang, state, chat, demo } = c;
  return {
    id,
    brand,
    lang,
    state,
    chat,
    demo,
    awb: masked(c),
    version: c.pending?.version || 0,
    checking: !!c.job && !c.stopped,
    review: !!c.review,
  };
}
function scrub(t) {
  return t.replace(
    /[^\s]+@[^\s]+|(?:\+?\d[ .()-]*){6,}|https?:\/\/\S+/g,
    "[private]",
  );
}
function view(c) {
  const {
    reason,
    attempt,
    start,
    end,
    outcome,
    events,
    history,
    inference,
    revision,
    attemptNo,
    historical,
    payment,
    review,
  } = c;
  const describe = (p) =>
    p && {
      version: p.version,
      at: p.at,
      source: p.source,
      action: p.action,
      date: p.body.date,
      slot: p.body.slot,
    };
  const safeReply = (t) =>
    /^(?:kal|shaam|ko|kar|dena|subah|nahi|haan|yes|no|correct|confirm|morning|afternoon|evening|today|tomorrow|please|stop|upi|pay|online|cancel|it|return|हाँ|सही|है|कल|शाम|सुबह|ஆம்|சரி|மாலை|காலை|நாளை|[.,! ]|\d{4}-\d\d-\d\d)+$/iu.test(
      t,
    );
  const hidden =
    c.proposals?.some((p) => p.action === "address") ||
    c.addr ||
    reason === "ADDRESS_ISSUE";
  return {
    ...customer(c),
    reason,
    attempt,
    start,
    end,
    outcome,
    events,
    history,
    inference,
    revision,
    attemptNo,
    historical,
    payment,
    review,
    pending: !!c.job,
    decision: describe(c.pending || c.job || c.uncertain || c.actions?.at(-1)),
    previous: describe(c.proposals?.at(-2)),
    confirmed: (c.job || c.uncertain || c.actions?.at(-1))?.confirmed,
    validation: c.addr
      ? {
          street: !!c.addr.line1,
          landmark: !!c.addr.landmark,
          city: !!c.addr.city,
          pin: c.pending?.action === "address" || outcome === "address",
        }
      : null,
    chat: c.chat.map((m, i) => ({
      ...m,
      text:
        !c.demo &&
        ((hidden && i > 0 && m.role !== "desk") ||
          (m.role === "customer" && !safeReply(m.text)))
          ? "[Private details withheld]"
          : scrub(m.text),
    })),
  };
}
// Only the operations desk uses this cookie. Customer links and evaluation
// requests continue to use their own independent credentials.
const password = env.OPS_PASSWORD || "";
const cookie = "rf_desk_" + (env.PORT || 3000);
const maxAge = 12 * 60 * 60 * 1000;
const settings = {
  httpOnly: true,
  sameSite: /** @type {const} */ ("strict"),
  secure: env.NODE_ENV === "production",
  path: "/",
};
const attempts = new Map();
const scope = hash(JSON.stringify([tenant, password, env.DATA_SECRET]));
db.exec(
  "CREATE TABLE IF NOT EXISTS desk_sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL)",
);
const digest = (req) => {
  const token = (req.headers.cookie || "")
    .split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookie + "="))
    ?.slice(cookie.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? hash(scope + token) : "";
};
function signedIn(req) {
  return (
    !password ||
    !!db
      .prepare("SELECT 1 FROM desk_sessions WHERE digest=? AND expires>?")
      .get(digest(req), Date.now())
  );
}
function safePost(req, res, next) {
  if (!req.is("application/json")) return res.sendStatus(415);
  if (req.get("sec-fetch-site") && req.get("sec-fetch-site") !== "same-origin")
    return res.sendStatus(403);
  const origin = req.get("origin");
  if (
    origin &&
    !["https://" + req.get("host"), "http://" + req.get("host")].includes(
      origin,
    )
  )
    return res.sendStatus(403);
  next();
}
app.get("/session", (req, res) =>
  res.json({ authenticated: signedIn(req), required: !!password, live }),
);
app.post("/session", safePost, (req, res) => {
  const nowMs = Date.now();
  for (const [ip, v] of attempts) if (v.until <= nowMs) attempts.delete(ip);
  const record = attempts.get(req.ip) || { failures: 0, until: nowMs + 60000 };
  if (record.failures >= 8)
    return res
      .set("Retry-After", String(Math.ceil((record.until - nowMs) / 1000)))
      .sendStatus(429);
  const { username, password: input } = req.body || {};
  if (
    !password ||
    username !== "desk" ||
    typeof input !== "string" ||
    !timingSafeEqual(Buffer.from(hash(input)), Buffer.from(hash(password)))
  ) {
    record.failures++;
    attempts.set(req.ip, record);
    return res.status(401).json({ error: "Invalid credentials" });
  }
  attempts.delete(req.ip);
  const token = randomBytes(32).toString("hex");
  atomic(() => {
    db.prepare("DELETE FROM desk_sessions WHERE expires<=? OR digest=?").run(
      nowMs,
      digest(req),
    );
    db.prepare("INSERT INTO desk_sessions VALUES(?,?)").run(
      hash(scope + token),
      nowMs + maxAge,
    );
  });
  res
    .cookie(cookie, token, { ...settings, maxAge })
    .json({ authenticated: true });
});
app.post("/session/logout", safePost, (req, res) => {
  db.prepare("DELETE FROM desk_sessions WHERE digest=?").run(digest(req));
  res.clearCookie(cookie, settings).json({ authenticated: false });
});
app.use("/ops", (req, res, next) => {
  if (!signedIn(req))
    return res.status(401).json({ error: "Sign in required" });
  if (req.method === "POST") return safePost(req, res, next);
  next();
});
app.get("/ops/list", (_, res) =>
  res.json({
    cases: list().map(view),
    now: now({ demo: !live }),
    fault: get("fault") !== "off",
    paused: !!get("paused:" + tenant),
    model: live && env.GEMINI_MODEL ? providerState : null,
    live,
    cost: env.PILOT_COST_INR || null,
    delivered:
      live && env.DELIVERED_RESCUES ? Number(env.DELIVERED_RESCUES) : null,
    brand: env.BRAND || "RescueFlow",
    sync,
  }),
);
app.post("/ops/reset", (req, res) => {
  if (live) return res.sendStatus(404);
  const reset = atomic(() => {
    const old = list();
    if (
      old.some(
        (c) =>
          c.job ||
          db
            .prepare("SELECT k FROM leases WHERE k=? AND until>?")
            .get(c.id, Date.now()),
      )
    )
      return false;
    for (const c of old) db.prepare("DELETE FROM fixture WHERE id=?").run(c.id);
    db.prepare("DELETE FROM cases WHERE tenant=?").run(tenant);
    set("fault", req.body.fault === false ? "off" : "on");
    set("offset", 0);
    set("paused:" + tenant, "");
    seed();
    return true;
  });
  res.status(reset ? 200 : 409).json({ reset });
});
app.post("/ops/advance", async (req, res) => {
  if (live) return res.sendStatus(404);
  set("offset", Number(get("offset") || 0) + Number(env.REMINDER_MS || 900000));
  await work(false);
  res.json({ ok: true });
});
app.post("/ops/pause", (req, res) => {
  const pause = req.body.paused === true;
  set("paused:" + tenant, pause ? "1" : "");
  set(
    "audit:" + tenant + ":" + Date.now(),
    pause ? "desk_paused" : "desk_resumed",
  );
  res.json({ pause });
});
app.post(
  "/ops/:id/:action",
  async (req, res, next) => {
    if (req.params.action === "take") {
      const c = read(req.params.id);
      if (
        !c ||
        c.tenant !== tenant ||
        c.stopped ||
        (c.end && !["Desk", "Human"].includes(c.state)) ||
        c.job ||
        c.state === "Closed"
      )
        return res.sendStatus(409);
      set("pause:" + c.id, 1);
    }
    next();
  },
  async (req, res) =>
    serial(req.params.id, async () => {
      const c = read(req.params.id);
      if (
        !c ||
        c.tenant !== tenant ||
        c.stopped ||
        get("stop:" + c.id) ||
        c.job ||
        (c.end && !["Desk", "Human"].includes(c.state)) ||
        c.state === "Closed"
      )
        return res.sendStatus(409);
      if (req.params.action === "take") {
        audit(c, "desk_takeover");
        c.state = "Human";
        delete c.pending;
      } else if (req.params.action === "resume" && c.state === "Human") {
        if (c.uncertain) return res.sendStatus(409);
        set("pause:" + c.id, "");
        audit(c, "desk_released");
        c.state = c.end
          ? c.outcome === "rto"
            ? "Returned"
            : "Rescued"
          : "Active";
      } else if (
        req.params.action === "send" &&
        c.state === "Human" &&
        typeof req.body.text === "string" &&
        req.body.text.trim() &&
        !/refund|discount|free|cashback|money back|muft|मुफ्त|धनवापसी|छूट|இலவச|பணம் திரும்ப|தள்ளுபடி/i.test(
          req.body.text,
        )
      )
        add(c, "desk", req.body.text.slice(0, 700));
      else return res.sendStatus(400);
      save(c);
      res.json(view(c));
    }),
);
let sync = live ? "Starting" : "Demo clock";
async function poll() {
  try {
    if (!get("pilot:" + tenant)) set("pilot:" + tenant, Date.now() - 1800000);
    let page = Number(get("cursor:" + tenant) || 1);
    do {
      const r = await api(
        { tenant, key: ops },
        "ndr?status=open&page=" + page + "&per_page=50",
      );
      atomic(() => {
        for (const e of r.data) create(ops, e);
        set("cursor:" + tenant, r.next_page || 1);
      });
      page = r.next_page;
      if (page) await new Promise((resolve) => setTimeout(resolve, 2250));
      sync = page ? "Importing page " + page : "Up to date";
    } while (page);
  } catch {
    sync = "Retry scheduled";
  }
  setTimeout(poll, 300000);
}
if (live) poll();
let heartbeat = Date.now();
async function work(schedule = true) {
  heartbeat = Date.now();
  for (const row of list(true)) {
    if (row.stopped && !row.job) continue;
    if (locks.has(row.id) || (!evaluation && row.tenant !== tenant)) continue;
    if (
      !row.job &&
      !get("stop:" + row.id) &&
      (!["Waiting", "Active"].includes(row.state) ||
        now(row) - row.chat.at(-1).at < Number(env.REMINDER_MS || 900000))
    )
      continue;
    if (
      !row.job &&
      (row.stopped || get("paused:" + row.tenant) || get("pause:" + row.id)) &&
      !get("stop:" + row.id)
    )
      continue;
    await serial(row.id, async () => {
      const c = read(row.id);
      if (!c) return;
      if (get("stop:" + c.id) && !c.stopped) {
        await processTurn(c, "STOP").catch(() => {});
        return;
      }
      if (c.job) {
        if (!c.job.rejected && !(c.job.retryAt > Date.now()))
          try {
            await finish(c);
          } catch {
            save(c);
          }
        return;
      }
      if (
        !["Waiting", "Active"].includes(c.state) ||
        now(c) - c.chat.at(-1).at < Number(env.REMINDER_MS || 900000)
      )
        return;
      if (!c.reminded) {
        audit(c, "reminder_sent");
        add(c, "assistant", say(c, "remind"));
        c.reminded = true;
      } else {
        audit(c, "silence_handoff");
        c.state = "Desk";
      }
      save(c);
    });
  }
  if (schedule) setTimeout(work, Number(env.TICK_MS || 30000)).unref();
}
work();
app.use(express.static("public"));
app.use((err, req, res, next) =>
  res
    .status(503)
    .json({ error: "Unable to verify. Check the timeline before retrying." }),
);
export const server = app.listen(
  Number(env.PORT || 3000),
  env.HOST || "127.0.0.1",
  () =>
    console.log(
      "RescueFlow listening on port " +
        (env.PORT || 3000) +
        " · " +
        (live ? "TMS sandbox" : "Demo") +
        " · " +
        (password ? "Desk sign-in" : "Local preview"),
    ),
);
