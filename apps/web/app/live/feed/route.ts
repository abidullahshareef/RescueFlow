import { cookies } from "next/headers";
import { unstable_cache } from "next/cache";

const base = "https://d2fx6o52qv8n2b.cloudfront.net/v1/";
async function call(path: string, key?: string, body?: object, id?: string) {
  for (let i = 0; ; i++) {
    const r = await fetch(base + path, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(7500),
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
        ...(id ? { "Idempotency-Key": id } : {}),
      },
      body: body && JSON.stringify(body),
    });
    if (r.ok) return r.json();
    if (r.status < 500 || i || !key) throw r.status;
    await new Promise((r) => setTimeout(r, 500));
  }
}
// Only provision a synthetic tenant, never connect this public view to a production key.
const tenant = unstable_cache(
  async () => {
    const t = await call("sandbox/tenants", undefined, {
      name: "RescueFlow Vercel sandbox",
    });
    if (!t.api_key) throw 503;
    return String(t.api_key);
  },
  ["rf-dellivery-sandbox-v1"],
  { revalidate: false },
);
let opening: Promise<string> | undefined;
function key() {
  return (
    process.env.DELLIVERY_SANDBOX_KEY ||
    (opening ??= tenant().catch((e) => {
      opening = undefined;
      throw e;
    }))
  );
}
type Row = {
  awb: string;
  brand: string;
  attempt_no: number;
  attempted_at: string;
  reason_code: string;
  payment_mode: string;
};
async function feed() {
  const token = await key();
  const page = (p: number) =>
    call("ndr?status=open&page=" + p + "&per_page=50", token);
  const first = await page(1);
  const last = Math.max(1, Math.ceil(first.total / 50));
  const end = last === 1 ? first : await page(last);
  const prev =
    last > 1 && end.data.length < 10
      ? (last === 2 ? first : await page(last - 1)).data
      : [];
  const rows = prev
    .concat(end.data)
    .slice(-10)
    .reverse()
    .map(
      ({
        awb,
        brand,
        attempt_no,
        attempted_at,
        reason_code,
        payment_mode,
      }: Row) => ({
        awb,
        brand,
        attempt_no,
        attempted_at,
        reason_code,
        payment_mode,
      }),
    );
  return {
    total: end.total,
    rows,
    at: Date.now(),
    source: "Dellivery sandbox",
  };
}
let cached: ReturnType<typeof feed> | undefined,
  until = 0,
  nextWrite = 0;
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const error = (e: unknown) =>
  json({ error: "Provider unavailable" }, e === 429 ? 429 : 503);
export async function GET() {
  if (process.env.NEXT_PUBLIC_RF_SANDBOX !== "1") return json({}, 404);
  try {
    if (!cached || Date.now() > until) {
      until = Date.now() + 12000;
      cached = feed();
    }
    return json(await cached);
  } catch (e) {
    cached = undefined;
    return error(e);
  }
}
export async function POST(req: Request) {
  if (process.env.NEXT_PUBLIC_RF_SANDBOX !== "1") return json({}, 404);
  const id = req.headers.get("X-Request-ID") || "";
  const origin = req.headers.get("origin");
  if (
    !origin ||
    new URL(req.url).origin !== origin ||
    !/^[-a-f0-9]{36}$/.test(id)
  )
    return json({}, 403);
  if (process.env.NEXT_PUBLIC_RF_BUNDLED === "1") {
    const token = (await cookies()).get("__Host-rf")?.value;
    if (!token) return json({}, 401);
    try {
      const r = await fetch(
        "https://ep-spring-forest-br4bhk1k.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth/get-session",
        {
          headers: {
            cookie:
              "__Secure-neon-auth.session_token=" + encodeURIComponent(token),
          },
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (!r.ok || !(await r.json())?.user) return json({}, 401);
    } catch {
      return json({}, 503);
    }
  }
  if (Date.now() < nextWrite) return json({}, 429);
  nextWrite = Date.now() + 15000;
  try {
    const { awb } = await call(
      "sandbox/ndr",
      await key(),
      {
        reason_code: "CUSTOMER_NOT_REACHABLE",
        language: "english",
        customer_name: "Test User",
      },
      id,
    );
    cached = undefined;
    return json({ awb });
  } catch (e) {
    return error(e);
  }
}
