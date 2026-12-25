const $ = (id) => document.getElementById(id),
  form = $("compose"),
  mobile = matchMedia("(max-width:700px)");
const ticket = location.hash.startsWith("#chat/") ? location.hash.slice(6) : "";
if (ticket && !/^[a-z0-9-]{1,100}$/i.test(ticket)) {
  document.body.textContent = "Invalid chat link.";
  throw Error("Invalid link");
}
if (ticket) document.body.classList.add("customer");
let data = [],
  id = ticket,
  current,
  now = Date.now(),
  reading = false,
  focusList = null,
  order = [],
  workspace = {},
  sending = new Set(),
  timer;
const drafts = new Map(),
  positions = new Map();
const phrases = {
  CUSTOMER_NOT_REACHABLE: "Unreachable",
  COD_NOT_READY: "Cash unavailable",
  CUSTOMER_REFUSED: "Order declined",
  FUTURE_DELIVERY_REQUESTED: "Later delivery",
  ADDRESS_ISSUE: "Address incomplete",
};
const words = (s) => (s || "").replaceAll("_", " ").toLowerCase(),
  lang = (c) =>
    ({ en: "English", ta: "தமிழ்", hi: "हिंदी", hinglish: "Hinglish" })[c.lang] ||
    "Language unknown";
const ist = (x) =>
  new Date(x).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
const ymd = (x) => new Date(x + 19800000).toISOString().slice(0, 10);
const age = (c) => Math.max(0, Math.floor((now - c.attempt) / 60000));
const owner = (c) =>
  c.state === "Human" ? "Agent" : c.state === "Desk" ? "Desk" : "Assistant";
const status = (c) =>
  c.state === "Verifying"
    ? "Checking courier records"
    : c.review
      ? "Needs review"
      : c.version
        ? "Awaiting confirmation"
        : c.state === "Rescued"
          ? "Verified"
          : c.state;
const priority = (c) =>
  c.review || c.state === "Desk"
    ? "Review"
    : c.end || c.state === "Closed"
      ? "Closed"
      : age(c) >= 30
        ? "Over 30 min"
        : age(c) >= 20
          ? "Urgent"
          : "Open";
const rank = (c) =>
  ["Review", "Over 30 min", "Urgent", "Open", "Closed"].indexOf(priority(c));
const filters = {
  reason: (c) => phrases[c.reason] || c.reason,
  language: lang,
  owner,
  status,
  urgency: priority,
};
function node(parent, tag, t, cl = "") {
  const n = document.createElement(tag);
  n.textContent = t;
  n.className = cl;
  parent.append(n);
  return n;
}
function put(k, t) {
  const e = $(k);
  if (e.textContent !== t) e.textContent = t;
}
function warn(t = "") {
  put("notice", t);
  $("notice").hidden = !t;
}
async function request(path, body) {
  const r = await fetch(path, {
    signal: AbortSignal.timeout(75000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (r.status === 401 && !ticket) {
    lock("Your session ended. Sign in again to continue.");
    throw Error("Session ended.");
  }
  if (!r.ok)
    throw Error(
      {
        401: "Desk access denied. Reload to sign in.",
        403: "Permission required. Check your desk login.",
        404: "Link unavailable. Open the current case from the desk.",
        409: "Case changed. Review the latest request before confirming.",
        400: "Check your message and try again.",
      }[r.status] || "Verification failed. Check activity before retrying.",
    );
  return r.json();
}
for (const k of Object.keys(filters)) {
  const e = node($("filters"), "select", "");
  e.id = k;
  e.setAttribute("aria-label", k);
  e.add(
    new Option(
      "All " + ({ status: "statuses", urgency: "priorities" }[k] || k + "s"),
      "",
    ),
  );
  e.onchange = renderRows;
}
function clear() {
  focusList = null;
  $("search").value = "";
  for (const k in filters) $(k).value = "";
  renderRows();
}
$("clear").onclick = clear;
$("search").oninput = renderRows;
function sort() {
  order = data
    .slice()
    .sort((a, b) => rank(a) - rank(b) || a.attempt - b.attempt)
    .map((c) => c.id);
  $("fresh").hidden = true;
}
$("fresh").onclick = () => {
  sort();
  renderRows();
};
function renderRows() {
  const applied = Object.keys(filters).filter((k) => $(k).value).length;
  $("filterLabel").textContent = applied
    ? " Filters (" + applied + ")"
    : " Filters";
  const q = $("search").value.trim().toLowerCase(),
    rows = $("rows");
  const index = new Map(data.map((c) => [c.id, c]));
  const selected = order
    .map((k) => index.get(k))
    .filter(
      (c) =>
        c &&
        (!focusList || focusList.has(c.id)) &&
        (c.brand + " " + c.awb).toLowerCase().includes(q) &&
        Object.entries(filters).every(
          ([k, fn]) => !$(k).value || fn(c) === $(k).value,
        ),
    );
  put("count", selected.length + " / " + data.length);
  const sig = JSON.stringify([
    id,
    selected.map((c) => [c.id, c.revision, age(c)]),
  ]);
  if (rows.dataset.sig === sig) return;
  const active = document.activeElement?.dataset.ref,
    y = rows.scrollTop;
  rows.dataset.sig = sig;
  rows.replaceChildren();
  for (const c of selected) {
    const b = node(rows, "button", "");
    b.dataset.ref = c.id;
    b.dataset.state = c.end ? "done" : rank(c) === 0 ? "review" : "open";
    b.setAttribute("aria-pressed", String(c.id === id));
    const mins = age(c);
    node(
      b,
      "em",
      mins < 60
        ? mins + "m"
        : mins < 1440
          ? Math.floor(mins / 60) + "h"
          : Math.floor(mins / 1440) + "d",
      !c.end && rank(c) < 3 ? "hot" : "",
    );
    node(b, "b", c.brand + "  " + c.awb);
    node(b, "span", filters.reason(c) + " · " + lang(c));
    node(
      b,
      "small",
      status(c) +
        " · " +
        (c.historical
          ? "Backfill"
          : c.end
            ? "Resolved"
            : "Outreach due " + ist(c.attempt + 1800000)),
    );
    b.onclick = () => select(c.id, true);
    if (active === c.id) b.focus({ preventScroll: true });
  }
  if (!selected.length)
    node(
      rows,
      "p",
      data.length
        ? "No matches. Clear filters to see all cases."
        : "No cases yet. Check feed sync.",
    );
  rows.scrollTop = y;
}
function select(next, navigate = false) {
  if (id !== next) {
    drafts.set(id, $("input").value);
    positions.set(id, $("chat").scrollTop);
    id = next;
    $("input").value = drafts.get(id) || "";
  }
  current = null;
  show(data.find((c) => c.id === id));
  renderRows();
  if (navigate && mobile.matches) {
    history.pushState({ id }, "", "#case/" + id);
    document.body.classList.add("open");
    $("back").focus();
    if (positions.has(next)) $("chat").scrollTop = positions.get(next);
    else bottom();
  }
}
function back() {
  document.body.classList.remove("open");
  $("rows").querySelector('[aria-pressed="true"]')?.focus();
}
$("back").onclick = () => (history.state?.id ? history.back() : back());
onpopstate = () => {
  if (!ticket) {
    if (history.state?.id) {
      select(history.state.id);
      document.body.classList.add("open");
    } else back();
  }
};
function bottom() {
  $("chat").scrollTop = $("chat").scrollHeight;
  $("jump").hidden = true;
}
$("jump").onclick = bottom;
function inspector(c, old) {
  const facts = $("facts");
  facts.replaceChildren();
  for (const [label, value] of [
    ["Reason", phrases[c.reason] || c.reason],
    ["Payment", c.payment],
    ["Attempt", c.attemptNo],
    ["Language", lang(c)],
    ["Last decision", c.inference || "Local rules"],
  ]) {
    const line = node(facts, "div", "");
    node(line, "span", label);
    node(line, "b", value);
  }
  const p = $("proposal"),
    d = c.decision;
  p.replaceChildren();
  node(p, "b", status(c));
  if (d) {
    node(p, "small", "Review " + d.version + " · " + words(d.action));
    if (c.previous)
      node(
        p,
        "small",
        "Superseded · " +
          (c.previous.slot || words(c.previous.action)) +
          " · v" +
          c.previous.version,
      );
    if (d.date) {
      node(
        p,
        "span",
        d.date + " · " + d.slot,
        old?.decision?.slot !== d.slot ? "changed" : "",
      );
      node(p, "small", "IST date and window validated");
    }
    const source = c.chat.find((m) => m.id === d.source);
    if (source) node(p, "span", "“" + source.text + "”");
    if (c.confirmed) node(p, "small", "Customer confirmed " + ist(c.confirmed));
  } else node(p, "span", "Waiting for a delivery instruction");
  if (c.validation)
    node(
      p,
      "small",
      Object.entries(c.validation)
        .map(([k, v]) => k + (v ? " ✓" : " needed"))
        .join(" · "),
    );
  if (c.review) node(p, "span", c.review);
  if (c.outcome)
    node(
      p,
      "span",
      {
        "payment-mode": "Link requested · payment pending",
        rto: "Return confirmed",
        "opt-out": "No further contact",
      }[c.outcome] || "Courier verified · delivery pending",
    );
  const events = [
    [c.attempt, "Delivery attempt"],
    ...c.chat.map((m) => [m.at, m.role + " message"]),
    ...[...c.history, ...c.events].map((e) => [
      Date.parse(e.at),
      words(e.event),
    ]),
  ];
  $("timeline").replaceChildren();
  for (const [at, label] of events.sort((a, b) => a[0] - b[0]))
    node(node($("timeline"), "p", label), "time", ist(at));
}
function quick(c) {
  const q = $("quick");
  q.replaceChildren();
  if (!ticket || form.hidden) return;
  const reviewLabels = {
    hinglish: [
      ["Haan, confirm", "Haan, confirm."],
      ["Badlo", "badlo"],
    ],
    hi: [
      ["हाँ", "हाँ"],
      ["बदलें", "बदलें"],
    ],
    ta: [
      ["ஆம்", "ஆம்"],
      ["மாற்று", "மாற்று"],
    ],
  };
  const labels = c.version
    ? reviewLabels[c.lang] || [
        ["Confirm", "yes"],
        ["Change", "change"],
      ]
    : !c.lang
      ? ["English", "Hinglish", "हिंदी", "தமிழ்"]
      : c.state === "Human"
        ? []
        : ["Kal subah", "UPI", "English", "Hinglish", "हिंदी", "தமிழ்"];
  for (const choice of [...labels, "STOP"]) {
    const [label, value] = Array.isArray(choice) ? choice : [choice, choice];
    const b = node(
      q,
      "button",
      label,
      c.version && !q.childElementCount ? "primary" : "",
    );
    b.disabled = sending.has(id) && value !== "STOP";
    b.onclick = () => {
      if (value === "STOP") {
        $("input").value = value;
        $("send").disabled = false;
        $("input").focus();
      } else send(value, c.version);
    };
  }
}
function show(c) {
  if (!c) {
    if (!ticket) {
      put("title", "No shipment selected");
      put("sub", "");
      $("facts").replaceChildren();
      $("link").removeAttribute("href");
      put("case-status", "");
      put("auto", "");
    }
    return;
  }
  const old = current,
    box = $("chat"),
    same = old?.id === c.id;
  const atEnd =
    !same || box.scrollHeight - box.scrollTop - box.clientHeight < 65;
  current = c;
  put("title", c.brand + " " + c.awb);
  put("sub", lang(c) + " · " + (ticket ? "Delivery help" : owner(c)));
  if (ticket) {
    put("brand", c.brand);
    document.title = c.brand + " · Delivery help";
  }
  $("link").href = "/#chat/" + c.id;
  const human = c.state === "Human";
  $("take").disabled =
    c.pending ||
    c.state === "Stopped" ||
    c.state === "Closed" ||
    (!!c.end && !human && c.state !== "Desk");
  put("take", human ? "Release" : "Take over");
  const busy = sending.has(c.id) || c.checking;
  form.hidden = ticket ? ["Closed", "Stopped"].includes(c.state) : !human;
  $("send").disabled = busy && $("input").value.trim().toLowerCase() !== "stop";
  put(
    "case-status",
    human
      ? "Automation paused"
      : ticket
        ? busy && c.state !== "Stopped"
          ? c.lang === "hinglish"
            ? "Courier se booking check kar rahe hain."
            : "Checking your request…"
          : c.review
            ? "Needs review · desk notified"
            : c.state === "Desk"
              ? "Waiting for an agent"
              : c.state === "Stopped"
                ? "Contact stopped"
                : ""
        : status(c),
  );
  put(
    "auto",
    human
      ? "Agent replying"
      : "Automation · " + (workspace.paused ? "paused" : "on"),
  );
  if (!same) {
    box.replaceChildren();
    $("jump").hidden = true;
    for (const e of [box, $("proposal")])
      e.animate?.([{ opacity: 0.4 }, { opacity: 1 }], {
        duration: matchMedia("(prefers-reduced-motion:reduce)").matches
          ? 0
          : 170,
      });
  }
  const count = box.childElementCount;
  for (const m of c.chat.slice(count)) {
    const a = node(
      box,
      "article",
      m.text,
      ((m.role === "customer") === !!ticket ? "mine " : "") +
        (same ? "new" : ""),
    );
    node(
      a,
      "time",
      { desk: "Agent", assistant: "Assistant", customer: "Customer" }[m.role] +
        " · " +
        ist(m.at) +
        " IST",
    );
  }
  if (!ticket && (!same || old.revision !== c.revision)) inspector(c, old);
  if (
    ticket &&
    (!same ||
      old.version !== c.version ||
      old.state !== c.state ||
      old.lang !== c.lang)
  )
    quick(c);
  if (!same && positions.has(c.id)) box.scrollTop = positions.get(c.id);
  else if (atEnd) bottom();
  else if (box.childElementCount > count) $("jump").hidden = false;
}
async function refresh() {
  if (!active) return;
  if (reading) {
    await new Promise((r) => setTimeout(r, 80));
    if (reading || !active) return;
  }
  reading = true;
  try {
    if (ticket) {
      const c = await request("/chat/" + ticket);
      if ($("sync").textContent === "Stale") {
        warn();
        put("sync", "");
      }
      put("mode", c.demo ? "Demo data" : "Sandbox");
      show(c);
      return;
    }
    const d = await request("/ops/list");
    if ($("sync").textContent === "Stale") warn();
    if (!active) return;
    workspace = d;
    put("openN", d.cases.filter((c) => !c.end && c.state !== "Closed").length);
    put(
      "reviewN",
      d.cases.filter((c) => c.review || c.state === "Desk").length,
    );
    put(
      "rescuedN",
      d.cases.filter((c) =>
        ["reattempt", "payment-mode", "address"].includes(c.outcome),
      ).length,
    );
    put("doneN", d.cases.filter((c) => c.end).length);
    now = d.now;
    data = d.cases;
    put("brand", d.brand || "RescueFlow");
    put("mode", d.live ? "TMS sandbox" : "Demo data");
    put("sync", d.sync + " · " + ist(now) + " IST");
    put(
      "engine",
      d.model
        ? "Model status · " + d.model.last
        : "Local rules · no model calls",
    );
    put("pause", d.paused ? "Resume automation" : "Pause automation");
    $("demo").hidden = d.live;
    for (const [k, fn] of Object.entries({
      ...filters,
      brands: (c) => c.brand,
    }))
      for (const v of new Set(data.map(fn)))
        if (!Array.from($(k).options).some((o) => o.value === v))
          $(k).add(new Option(v, v));
    if (!order.length || !data.some((c) => c.id === id)) {
      sort();
      id = order.includes(history.state?.id) ? history.state.id : order[0];
      if (history.state?.id && id === history.state.id && mobile.matches)
        document.body.classList.add("open");
      current = null;
      $("input").value = "";
      $("chat").replaceChildren();
      $("timeline").replaceChildren();
      $("proposal").replaceChildren();
      $("take").disabled = true;
      form.hidden = true;
    } else if (data.some((c) => !order.includes(c.id)))
      $("fresh").hidden = false;
    else if (
      !$("rows").matches(":hover") &&
      !$("rows").contains(document.activeElement)
    )
      sort();
    renderRows();
    show(data.find((c) => c.id === id));
  } catch (e) {
    warn("Last refresh failed. " + e.message + " Retry by reloading.");
    put("sync", "Stale");
  } finally {
    reading = false;
  }
}
async function send(text, version) {
  const target = id;
  if (
    (sending.has(target) && text.trim().toLowerCase() !== "stop") ||
    !text.trim()
  )
    return;
  const input = $("input");
  sending.add(target);
  warn();
  show(current);
  quick(current);
  try {
    await request(ticket ? "/chat/" + target : "/ops/" + target + "/send", {
      text,
      version,
    });
    if (input.value === text && id === target) input.value = "";
    if (drafts.get(target) === text) drafts.delete(target);
  } catch (e) {
    warn(e.message);
  } finally {
    sending.delete(target);
    await refresh();
    if (id === target) {
      show(current);
      quick(current);
    }
  }
}
$("input").oninput = () => {
  if (current)
    $("send").disabled =
      (sending.has(id) || current.checking) &&
      $("input").value.trim().toLowerCase() !== "stop";
};
form.onsubmit = (e) => {
  e.preventDefault();
  send($("input").value, current.version);
};
$("take").onclick = async () => {
  if (!current) return;
  const target = id,
    taking = current.state !== "Human";
  try {
    await request("/ops/" + target + (taking ? "/take" : "/resume"), {});
    await refresh();
    if (taking && id === target) $("input").focus();
  } catch (e) {
    warn(e.message);
  }
};
$("details").onclick = () => {
  $("drawer").append($("panel"));
  $("drawer").showModal();
};
$("close").onclick = () => $("drawer").close();
$("drawer").onclose = () => {
  document.querySelector("main").append($("panel"));
  $("details").focus();
};
for (const b of document.querySelectorAll("[data-close]"))
  b.onclick = () => b.closest("dialog").close();
$("options").onclick = () => $("controls").showModal();
for (const k of ["lost", "normal", "advance", "pause"])
  $(k).onclick = async () => {
    $("controls").close();
    try {
      const a = k === "pause" || k === "advance" ? k : "reset";
      await request("/ops/" + a, {
        fault: k === "lost",
        paused: !workspace.paused,
      });
      if (a === "reset") {
        drafts.clear();
        positions.clear();
        id = "";
        $("input").value = "";
        clear();
        back();
      }
      await refresh();
    } catch (e) {
      warn(e.message);
    }
  };
function insights() {
  const begin = Date.parse($("from").value + "T00:00:00+05:30"),
    day = 86400000;
  const group = data.filter(
    (c) =>
      c.attempt >= begin &&
      c.attempt < begin + 28 * day &&
      (!$("brands").value || c.brand === $("brands").value),
  );
  const cod = group.filter((c) => c.payment === "COD"),
    eligible = cod.filter((c) => !c.historical);
  const done = group.filter((c) => c.end),
    actions = group.filter((c) =>
      ["reattempt", "payment-mode", "address"].includes(c.outcome),
    );
  $("metrics").replaceChildren();
  $("trend").replaceChildren();
  function card(
    label,
    subset,
    base = group,
    value = null,
    root = $("metrics"),
  ) {
    const b = node(root, "button", label);
    node(
      b,
      "strong",
      value ??
        (base.length
          ? subset.length +
            " / " +
            base.length +
            " · " +
            Math.round((subset.length / base.length) * 100) +
            "%"
          : "Insufficient data"),
    );
    b.disabled = !subset.length;
    b.onclick = () => {
      clear();
      focusList = new Set(subset.map((c) => c.id));
      $("insights").close();
      back();
      renderRows();
    };
  }
  card(
    "Contacted",
    group.filter((c) => c.chat.length),
  );
  card("Resolved", done);
  card("Rescued · actions", actions);
  const times = done.map((c) => c.end - c.attempt).sort((a, b) => a - b),
    n = times.length;
  card(
    "Median resolution · goal < 2h",
    done,
    group,
    n
      ? Math.round(
          (times[Math.floor(n / 2)] + times[Math.floor((n - 1) / 2)]) / 120000,
        ) + " min"
      : "Insufficient data",
  );
  card(
    "Outreach ≤ 30m · goal 100%",
    eligible.filter((c) => c.chat[0]?.at - c.attempt <= 1800000),
    eligible,
  );
  card(
    "Customer replies",
    group.filter((c) => c.chat.some((m) => m.role === "customer")),
  );
  const pending = group.filter((c) => !c.end && c.state !== "Closed");
  card(
    "Oldest pending",
    pending,
    group,
    pending.length ? Math.max(...pending.map(age)) + " min" : "None",
  );
  card(
    "Review queue",
    group.filter((c) => c.state === "Desk"),
  );
  for (const l of [
    "Final RTO · goal <24%",
    "First retry delivered · goal >70%",
    "Delivered rescue cost · review >₹10",
  ])
    card(l, [], []);
  for (let i = 0; i < 4; i++) {
    const wk = group.filter(
      (c) => Math.floor((c.attempt - begin) / (7 * day)) === i,
    );
    card("Week " + (i + 1), wk, group, String(wk.length), $("trend"));
    $("trend").lastChild.style.height =
      60 + (52 * wk.length) / (group.length || 1) + "px";
  }
  put(
    "basis",
    "Weekly attempts · select a measure to filter cases. Final delivery data is unavailable. " +
      (workspace.cost
        ? "Workspace cost ₹" +
          workspace.cost +
          (workspace.delivered
            ? " · ₹" +
              (workspace.cost / workspace.delivered).toFixed(2) +
              " per operator-reported rescue"
            : "")
        : "Operating cost not supplied."),
  );
}
$("stats").onclick = () => {
  if (!$("from").value) $("from").value = ymd(now - 27 * 86400000);
  insights();
  $("insights").showModal();
};
$("brands").onchange = $("from").onchange = insights;
$("home").onclick = () => {
  clear();
  back();
};
window.addEventListener("online", () => {
  if (!active) {
    boot();
    return;
  }
  warn();
  refresh();
});
window.addEventListener("offline", () =>
  warn("Offline. Keep your draft and reconnect."),
);

let active = false,
  checking = false;
$("filterBtn").onclick = () => {
  const f = $("filters");
  f.hidden = !f.hidden;
  $("filterBtn").setAttribute("aria-expanded", String(!f.hidden));
};
function lock(message = "") {
  active = false;
  clearInterval(timer);
  for (const dialog of document.querySelectorAll("dialog[open]"))
    dialog.close();
  $("workspace").hidden = true;
  $("entry").hidden = false;
  $("password").value = "";
  $("password").type = "password";
  put("reveal", "Show");
  put("error", message);
  if (message && !$("login").hidden) $("password").focus();
}
function enter() {
  if (active) return;
  $("entry").hidden = true;
  $("workspace").hidden = false;
  $("password").value = "";
  active = true;
  refresh();
  timer = setInterval(() => {
    if (!document.hidden) refresh();
  }, 2500);
}
document.addEventListener("visibilitychange", () => {
  if (active && !document.hidden) refresh();
});
$("reveal").onclick = () => {
  const e = $("password");
  e.type = e.type === "password" ? "text" : "password";
  put("reveal", e.type === "password" ? "Show" : "Hide");
  e.focus();
};
async function session(path = "/session", body) {
  const r = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!r.ok)
    throw Error(
      r.status === 401
        ? "Incorrect username or password. Try again."
        : r.status === 429
          ? "Too many attempts. Try again in a minute."
          : "Unable to reach the desk. Please retry.",
    );
  return r.json();
}
async function boot() {
  if (ticket) {
    enter();
    return;
  }
  if (checking) return;
  checking = true;
  $("retry").hidden = true;
  try {
    const state = await session();
    $("login").hidden =
      $("helpLogin").hidden =
      $("logout").hidden =
        !state.required;
    $("preview").hidden = state.required;
    put("accessMode", state.live ? "TMS sandbox" : "Local demo");
    if (state.required && state.authenticated) enter();
    else {
      lock();
      if (!state.required) {
        put("welcome", "Explore the desk");
        put(
          "help",
          "Six sample deliveries. Try a conversation or take over a case.",
        );
        put("policy", "Demo only · no external deliveries");
      } else $("password").focus();
    }
  } catch {
    $("login").hidden = $("helpLogin").hidden = $("preview").hidden = true;
    $("retry").hidden = false;
    lock("The desk is offline. Check that the server is running.");
  } finally {
    checking = false;
  }
}
$("retry").onclick = boot;
$("preview").onclick = enter;
$("login").onsubmit = async (e) => {
  e.preventDefault();
  if (checking) return;
  checking = true;
  $("signin").disabled = true;
  put("error", "Signing in…");
  try {
    await session("/session", {
      username: $("username").value.trim(),
      password: $("password").value,
    });
    $("password").value = "";
    if (!(await session()).authenticated)
      throw Error(
        "Session cookie blocked. Allow cookies and use the same address for the desk.",
      );
    // Start with a clean DOM after any prior session.
    location.reload();
  } catch (err) {
    put("error", err.message);
    $("password").focus();
    $("password").select();
  } finally {
    checking = false;
    $("signin").disabled = false;
  }
};
$("logout").onclick = async () => {
  $("logout").disabled = true;
  try {
    await session("/session/logout", {});
    lock();
    location.reload();
  } catch {
    warn("Could not sign out. Reconnect and retry.");
  } finally {
    $("logout").disabled = false;
  }
};
window.addEventListener("pageshow", (e) => {
  if (e.persisted && !ticket) location.reload();
});
boot();
