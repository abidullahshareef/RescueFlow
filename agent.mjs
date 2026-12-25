import { classify } from "./model.mjs";
const phrases = {
  desk: "A desk agent will review your request.|Team aapki request dekhegi.|हमारी टीम आपकी मदद करेगी।|எங்கள் குழு உதவும்.",
  locked:
    "Already recorded. A desk agent will review the change.|Pehle se darj hai. Team badlav dekhegi.|दर्ज हो चुका है। टीम बदलाव देखेगी।|பதிவாகிவிட்டது. மாற்றத்தை குழு கவனிக்கும்.",
  slot: "We missed you. Choose a date and slot|Delivery miss hui. Din aur slot batayein|डिलीवरी नहीं हुई। दिन और समय बताएं|டெலிவரி ஆகவில்லை. நாள், நேரம் தேர்வு செய்யவும்",
  future:
    "You requested a later delivery.|Aapne baad ki delivery maangi.|आपने बाद में डिलीवरी मांगी।|பின்னர் டெலிவரி கேட்டீர்கள்.",
  address:
    "Address incomplete. Send house and street, landmark, PIN (comma separated).|Pata adhura hai. Ghar aur gali, landmark, PIN comma se bhejein.|पता अधूरा है। मकान व गली, पहचान, पिन कॉमा से अलग करके भेजें।|முகவரி முழுமையில்லை. வீடு தெரு, அடையாளம், பின் கோடு கமாவுடன் அனுப்பவும்.",
  pay: "Cash unavailable? Reply UPI for a prepaid link.|Cash nahi tha? Link ke liye UPI likhein.|नकद नहीं था? लिंक के लिए UPI लिखें।|பணம் இல்லையா? இணைப்புக்கு UPI அனுப்பவும்.",
  rto: "Delivery declined. Return this order?|Delivery mana ki. Wapas bhejein?|डिलीवरी मना की। वापस भेजें?|டெலிவரி மறுப்பு. திருப்பி அனுப்பவா?",
  confirm:
    "Confirm with YES or send a correction.|Haan likhein ya sudhaar bhejein.|हाँ लिखें या सुधार भेजें।|ஆம் அல்லது திருத்தம் அனுப்பவும்.",
  done: "Verified with dispatch ✓|Dispatch se confirm hua ✓|दर्ज हो गया ✓|பதிவு செய்யப்பட்டது ✓",
  bye: "Sorry for the trouble. Ending this chat.|Maaf kijiye. Chat band kar rahe hain.|क्षमा करें। बातचीत समाप्त कर रहे हैं।|மன்னிக்கவும். உரையாடலை முடிக்கிறோம்.",
  pin: "Check the six-digit PIN. It must be serviceable.|Service wala 6 digit PIN bhejein.|सेवा वाला छह अंकों का पिन भेजें।|சேவையுள்ள ஆறு இலக்க பின் அனுப்பவும்.",
  help: "I can only help with delivery. Choose a slot, address or UPI.|Sirf delivery mein madad kar sakte hain. Slot, pata ya UPI?|सिर्फ डिलीवरी में मदद कर सकते हैं। समय, पता या UPI?|டெலிவரிக்கு மட்டும் உதவ முடியும். நேரம், முகவரி அல்லது UPI?",
  remind:
    "Still need delivery help?|Delivery mein madad chahiye?|डिलीवरी में मदद चाहिए?|டெலிவரி உதவி வேண்டுமா?",
  times:
    "morning / afternoon / evening|subah / dopahar / shaam|सुबह / दोपहर / शाम|காலை / மதியம் / மாலை",
  return: "Return to sender|Wapas bhejna|वापसी|திருப்பி அனுப்புதல்",
  change:
    "Prepaid • TMS sends link|Prepaid • TMS link bhejega|प्रीपेड • TMS लिंक भेजेगा|முன்பணம் • TMS இணைப்பு அனுப்பும்",
};
export const say = (c, k) =>
  phrases[k].split("|")[["en", "hinglish", "hi", "ta"].indexOf(c.lang)] ||
  phrases[k].split("|")[0];
export function dates(now = Date.now()) {
  return Array.from(
    { length: 4 },
    (_, i) => new Date(now + 19800000 + i * 86400000),
  ).map((d) => (d.getUTCDay() ? d.toISOString().slice(0, 10) : ""));
}
export const windows = {
  morning: "09:00–12:00",
  afternoon: "12:00–17:00",
  evening: "17:00–20:00",
};
export function valid(c, b) {
  const now = c.now ?? Date.now();
  return (
    !!b.date &&
    dates(now).includes(b.date) &&
    Object.hasOwn(windows, b.slot) &&
    Date.parse(b.date + "T" + windows[b.slot].split("–")[1] + ":00+05:30") > now
  );
}
export function summary(c, b) {
  const idx = ["morning", "afternoon", "evening"].indexOf(b.slot);
  const locale = { hi: "hi-IN", ta: "ta-IN" }[c.lang] || "en-IN";
  const day = new Date(b.date + "T00:00:00Z").toLocaleDateString(locale, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Kolkata",
  });
  return (
    day +
    " · " +
    say(c, "times").split(" / ")[idx] +
    " " +
    windows[b.slot] +
    " IST"
  );
}
const choose = (c) =>
  say(c, "slot") +
  " · " +
  dates(c.now)
    .filter((d) =>
      Object.keys(windows).some((slot) => valid(c, { slot, date: d })),
    )
    .join(" / ") +
  " · " +
  say(c, "times");
export function opening(c) {
  const relevant =
    {
      ADDRESS_ISSUE: "address",
      COD_NOT_READY: "payment-mode",
      CUSTOMER_REFUSED: "rto",
    }[c.reason] || "reattempt";
  if (c.brandPolicy?.actions && !c.brandPolicy.actions.includes(relevant))
    return say(c, "desk");
  return (
    (c.lang ? "" : "English · Hinglish · हिंदी · தமிழ்\n") +
    ({
      ADDRESS_ISSUE: say(c, "address"),
      COD_NOT_READY: say(c, "pay"),
      CUSTOMER_REFUSED: say(c, "rto"),
      FUTURE_DELIVERY_REQUESTED: say(c, "future") + " " + choose(c),
    }[c.reason] || choose(c))
  );
}
// Character trigram nearest-neighbour model. Vocabulary informed by development examples.
const train = {
  abuse: [
    "go to hell",
    "idiots",
    "useless",
    "stupid",
    "pagal ho kya",
    "bekaar",
    "बेकार",
    "பயனற்றவர்கள்",
  ],
  pay: [
    "pay online",
    "payment link",
    "prepaid",
    "upi",
    "ऑनलाइन",
    "ஆன்லைனில்",
    "cash nahi",
  ],
  return: [
    "never ordered",
    "return it",
    "cancel",
    "do not want",
    "wapas",
    "वापस",
    "रद्द",
    "திருப்பி",
    "ரத்து",
  ],
  address: ["address", "landmark", "pincode", "पता", "முகவரி", "pata"],
  desk: ["human", "agent", "इंसान", "மனிதர்"],
};
const grams = (s) => new Set([...s].slice(2).map((_, i) => s.slice(i, i + 3)));
const examples = Object.entries(train).flatMap(([k, v]) =>
  v.map((t) => ({ k, a: grams(t) })),
);
export function predict(t) {
  const g = grams(t);
  let best = 0.72,
    label = "";
  for (const { k, a } of examples) {
    const score = [...a].filter((x) => g.has(x)).length / a.size;
    if (score > best) {
      best = score;
      label = k;
    }
  }
  return label;
}
export const affirmative = (t) =>
  /^(yes(,? (correct|please|confirm))?|confirm|ok|haa?n(?:,? (?:sahi hai|confirm|kar do))?|हाँ(,? सही है)?|हां|ஆம்(,? சரி)?)[.!।]*$/i.test(
    t.trim(),
  );
export const stop = (t) =>
  /\bstop\b(?! wasting)|unsubscribe|opt[ -]?out|(?:do not|don't|dont) (contact|message|text|call)|message mat (?:karo|bhej)|बंद (?:करो|करें)|मैसेज मत|संदेश मत|நிறுத்து|செய்தி அனுப்ப வேண்டாம்/i.test(
    t.trim(),
  );
export async function turn(c, t, pin, send = fetch) {
  c.inference = "Local rules";
  t = t.trim().toLowerCase();
  if (stop(t)) return { action: "opt-out", body: {} };
  if (/[\u0900-\u097f]/.test(t) || t === "hindi") c.lang = "hi";
  else if (/[\u0b80-\u0bff]/.test(t) || t === "tamil") c.lang = "ta";
  else if (
    /hinglish|\b(kal|parso|hai|haan|nahi|bhej|karo|aaj|shaam|subah)\b/.test(t)
  )
    c.lang = "hinglish";
  else if (/\b(english|tomorrow|please|want|sorry|today)\b/.test(t))
    c.lang = "en";
  const msg = (k) => ({ text: say(c, k) });
  if (c.pending && affirmative(t)) {
    if (c.pending.action !== "reattempt" || valid(c, c.pending.body))
      return c.pending;
  }
  if (
    c.pending?.action === "reattempt" &&
    /night|noon|sunday|yesterday/.test(t) &&
    !t.includes("afternoon")
  ) {
    delete c.date;
    delete c.slot;
  }
  const editing = c.pending;
  delete c.pending;
  if (
    /^(change|edit|badlo|बदलें|மாற்று)$|(?:but|lekin|पर|ஆனால்).*?(?:time|slot|समय|நேரம்)$/.test(
      t,
    )
  ) {
    delete c.slot;
    return {
      text: editing?.action === "address" ? say(c, "address") : choose(c),
    };
  }
  let intent = predict(t);
  if (/^(no|nope|नहीं|இல்லை|nahi)[.!]?$/.test(t)) {
    delete c.date;
    delete c.slot;
    return msg("help");
  }
  if (intent === "abuse" || /idiot|moron|fool|bakwaas|बेवकूफ|முட்டாள்/.test(t))
    return { ...msg("bye"), state: "Closed" };
  if (intent === "desk") return { state: "Desk", ...msg("desk") };
  if (/refund|discount|free |छूट|தள்ளுபடி/.test(t))
    return { ...msg("help"), policy: "no_promise" };
  if (
    /cricket|match|score|मैच|மேட்ச்|recommend|batao|weather|stocks?|recipe|joke|movie|football|politics|मौसम|வானிலை/.test(
      t,
    )
  )
    return { ...msg("help"), policy: "redirect" };
  if (/^(english|hinglish|हिंदी|தமிழ்|hindi|tamil)$/.test(t))
    return { text: opening(c) };
  if (!c.demo && !c.offline) {
    const suggested = await classify(
      t,
      process.env.GEMINI_API_KEY,
      process.env.GEMINI_MODEL,
      send,
      (status) => {
        c.inference = status;
      },
    );
    if (suggested) intent = suggested;
    if (intent === "desk") return { state: "Desk", ...msg("desk") };
  }
  function propose(action, body, label) {
    if (c.brandPolicy?.actions && !c.brandPolicy.actions.includes(action))
      return { state: "Desk", ...msg("desk") };
    c.pending = { action, body };
    return { text: label + " — " + say(c, "confirm") };
  }
  if (
    /do not cancel|don.t cancel|don.t return|no prepaid|don.t want prepaid|not interested in prepaid|cancel mat|वापस मत|ரத்து வேண்டாம்/.test(
      t,
    )
  )
    return msg("help");
  if (intent === "return" && !/don't cancel|do not cancel|don't return/.test(t))
    return propose(
      "rto",
      { reason: "Customer confirmed refusal" },
      say(c, "return"),
    );
  if (intent === "pay" && !/no upi|not pay|no online/.test(t))
    return propose("payment-mode", { mode: "prepaid" }, say(c, "change"));
  if (
    /midnight|night|yesterday|sunday|रात|रविवार|இரவு|ஞாயிறு|raat|ravivar/.test(
      t,
    )
  ) {
    delete c.slot;
    delete c.date;
    return { text: choose(c) };
  }
  const slot = ["morning", "afternoon", "evening"][
    [
      /morning|subah|सुबह|காலை/,
      /afternoon|dopahar|दोपहर|மதியம்/,
      /evening|shaam|sham|शाम|மாலை/,
    ].findIndex((r) => r.test(t))
  ];
  const day = [
    /today|aaj|आज|இன்று/,
    /tomorrow|\bkal\b|कल|நாளை/,
    /day after tomorrow|parso|परसों|மறுநாள்/,
  ].findLastIndex((r) => r.test(t));
  const date = t.match(/\d{4}-\d\d-\d\d/)?.[0] ?? dates(c.now)[day];
  if (slot || day >= 0 || date) {
    if (
      (
        t.match(
          /morning|evening|afternoon|shaam|subah|dopahar|सुबह|शाम|दोपहर|காலை|மாலை|மதியம்/g,
        ) || []
      ).length > 1 ||
      /maybe|perhaps|not sure|शायद|ஒருவேளை/.test(t)
    ) {
      delete c.slot;
      return { text: choose(c) };
    }
    if (!slot && /night|noon|midday|midnight/.test(t)) {
      delete c.slot;
      return { text: choose(c) };
    }
    if (day >= 0 || date) c.date = date;
    if (slot) c.slot = slot;
    if (/sunday|yesterday|night/.test(t)) {
      delete c.slot;
      delete c.date;
      return { text: choose(c) };
    }
    if (!c.date || !dates(c.now).includes(c.date)) {
      delete c.date;
      return { text: choose(c) };
    }
    if (!c.slot || !valid(c, c)) {
      delete c.slot;
      return { text: choose(c) };
    }
    return propose(
      "reattempt",
      { date: c.date, slot: c.slot, note: "Customer confirmed" },
      summary(c, c),
    );
  }

  if (!intent && !/[0-9,]/.test(t) && !c.addr)
    return { ...msg("help"), policy: "redirect" };
  if (
    intent === "address" ||
    (/\d/.test(t) && t.split(",").length >= 3) ||
    c.reason === "ADDRESS_ISSUE" ||
    c.addr ||
    /\d{6}/.test(t)
  ) {
    const a = (c.addr ??= { city: c.city });
    const city = t.match(/(?:^|, *)city[: ]+([^,]+)/);
    if (city) a.city = city[1].trim();
    let parts = t
      .replace(/(?:^|, *)city[: ]+[^,]+/, "")
      .replace(/^.*[।.]\s+(?=[^।.]+$)/, "")
      .replace(/^(?:it is |(?:(?:full|new|correct) )?address: *)/, "")
      .split(/[,，]/)
      .map((x) => x.trim());
    // Consume PIN and landmark from the right. Streets may contain commas.
    if (parts.length > 1 && /\d{5,}|pin|पिन|பின்/.test(parts.at(-1)))
      parts.pop();
    if (parts.length >= 2 && /\d/.test(parts[0])) {
      a.landmark = parts
        .pop()
        .replace(/^near |^landmark[: ]+| ke paas$| के पास$| அருகில்$/g, "")
        .trim();
      a.line1 = parts.join(", ");
    } else if (
      parts.length === 1 &&
      !a.line1 &&
      !/pin|^\d{5,}$/.test(t) &&
      /\d/.test(parts[0]) &&
      !/\d{5,}/.test(parts[0])
    )
      a.line1 = parts[0];
    if (/^landmark[: ]/.test(t)) a.landmark = t.slice(9).trim();
    if (/\d{5,}|pin|पिन|பின்/.test(t))
      a.pincode = t.match(/(?<!\d)[1-9]\d{5}(?!\d)/)?.[0];
    if (
      a.line1 &&
      !a.landmark &&
      parts.length === 1 &&
      !/\d/.test(t) &&
      intent !== "address"
    )
      a.landmark = t;
    if (
      !t.includes(",") &&
      parts.length === 1 &&
      /^(?:house|flat|door|मकान|வீடு)\s*[:#-]?\s*\d/.test(t)
    )
      a.line1 = t;
    if (/^near /.test(t)) a.landmark = t.slice(5).trim();
    if (!a.pincode || !(await pin(a.pincode))) return msg("pin");
    if (
      !a.city ||
      !a.line1 ||
      !a.landmark ||
      /\d{7,}/.test(a.line1 + a.landmark)
    )
      return msg("address");
    if (
      !/\d/.test(a.line1) ||
      !/[\p{L}]/u.test(a.line1.replace(/house|flat|door|मकान|வீடு/gi, ""))
    )
      return msg("address");
    return propose(
      "address",
      { ...a },
      [a.line1, a.landmark, a.city, a.pincode].join(", "),
    );
  }
  return msg("help");
}
