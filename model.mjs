// Only categorical features can leave this process. No free-form input fields.
export function features(t) {
  const patterns = {
    hindi: /[\u0900-\u097f]/,
    tamil: /[\u0b80-\u0bff]/,
    hinglish: /\b(haan|nahi|kal|shaam|subah)\b/,
    slot: /morning|evening|afternoon|shaam|subah|सुबह|शाम|காலை|மாலை/,
    cash: /cash|cod|नकद|பணம்/,
    unavailable: /short|no |not |nahi|नहीं|இல்லை/,
    digital:
      /card|gpay|paytm|digital|netbanking|bhim|upi|online|prepaid|ऑनलाइन|ஆன்லைனில்/,
    person: /representative|supervisor|manager|executive|support team/,
    dispute:
      /didn't order|not mine|not my order|wrong person|never ordered|cancel|return it|रद्द|ரத்து/,
    location: /flat|street|building|house|address|landmark|पता|முகவரி/,
    correction: /change|wrong|correct|update/,
    question: /\?/,
  };
  return Object.keys(patterns).filter((key) => patterns[key].test(t));
}
export const providerState = { last: "Not called", successes: 0, failures: 0 };
export async function classify(
  t,
  key,
  model,
  send = fetch,
  audit = (status) => {},
) {
  const record = (status, ok = false) => {
    providerState.last = status;
    if (ok) providerState.successes++;
    else providerState.failures++;
    audit(status);
    return "";
  };
  const labels = ["pay", "desk", "return", "address", "unknown"],
    flags = features(t);
  if (!key || !model || !flags.length) return "";
  try {
    const call = () =>
      send("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        signal: AbortSignal.timeout(12500),
        redirect: "error",
        headers: {
          "x-goog-api-key": key,
          "Content-Type": "application/json",
          "Api-Revision": "2026-05-20",
        },
        body: JSON.stringify({
          model,
          store: false,
          generation_config:
            model === "gemini-3.8-flash"
              ? { thinking_level: "low" }
              : undefined,
          input:
            "Classify a failed delivery reply. Map payment alternatives to pay, requests for a person to desk, disputed orders to return, location corrections to address. Prefer unknown if ambiguous. Infer language only from language flags. For pay use payment, for return use refusal. Flag uncertainty. Observed flags: " +
            flags.join(", "),
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                intent: { type: "string", enum: labels },
                language: {
                  type: "string",
                  enum: ["en", "hi", "ta", "hinglish", "unknown"],
                },
                changes: {
                  type: "array",
                  items: {
                    type: "string",
                    enum: ["address", "payment", "slot", "refusal"],
                  },
                },
                ambiguous: { type: "boolean" },
              },
              required: ["intent", "language", "changes", "ambiguous"],
            },
          },
        }),
      });
    let r = await call();
    if (r.status === 503) {
      await new Promise((res) => setTimeout(res, 1000 + Math.random() * 400));
      r = await call();
    }
    if (!r.ok) return record("Local fallback · Gemini HTTP " + r.status);
    const data = await r.json();
    if (data.status && data.status !== "completed")
      return record("Local fallback · incomplete response");
    const raw =
      data.output_text ??
      data.steps?.at(-1)?.content?.at(-1)?.text ??
      data.outputs?.at(-1)?.text;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      Object.keys(parsed).length !== 4 ||
      !["en", "hi", "ta", "hinglish", "unknown"].includes(parsed.language) ||
      typeof parsed.ambiguous !== "boolean" ||
      !Array.isArray(parsed.changes) ||
      !parsed.changes.every((change) =>
        ["address", "payment", "slot", "refusal"].includes(change),
      ) ||
      !labels.includes(parsed.intent)
    )
      return record("Local fallback · invalid model output");
    const permitted = {
      pay: ["digital"],
      desk: ["person"],
      return: ["dispute"],
      address: ["location", "correction"],
      unknown: [],
    };
    if (parsed.ambiguous || parsed.intent === "unknown") {
      record("Gemini uncertain · local rules", true);
      return "";
    }
    if (!permitted[parsed.intent].some((flag) => flags.includes(flag)))
      return record("Local fallback · unsupported intent");
    if (
      parsed.intent !== "desk" &&
      !parsed.changes.includes(
        { pay: "payment", address: "address", return: "refusal" }[
          parsed.intent
        ],
      )
    )
      return record("Local fallback · conflicting fields");
    record("Gemini · " + parsed.intent, true);
    return parsed.intent;
  } catch (e) {
    if (e?.name === "TimeoutError")
      return record("Local fallback · Gemini timed out");
    if (e instanceof SyntaxError)
      return record("Local fallback · invalid Gemini JSON");
    return record("Local fallback · Gemini connection failed");
  }
}
