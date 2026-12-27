"use client";
import { useEffect, useState, useRef } from "react";
import {
  RefreshCw,
  Plus,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  LogIn,
} from "lucide-react";
import styles from "./LiveFeed.module.css";
type Feed = {
  total: number;
  at: number;
  rows: {
    awb: string;
    brand: string;
    attempt_no: number;
    attempted_at: string;
    reason_code: string;
    payment_mode: string;
  }[];
};
const time = (d: number | string) =>
  new Date(d).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" });
export default function LiveFeed({
  canCreate = false,
}: { canCreate?: boolean } = {}) {
  const [copied, copy] = useState("");
  const [data, set] = useState<Feed>(),
    [busy, working] = useState(false),
    [err, error] = useState(""),
    [created, mark] = useState(""),
    [more, expand] = useState(false);
  const lock = useRef(false),
    id = useRef("");
  async function sync(create = false) {
    if (lock.current) return;
    lock.current = true;
    working(true);
    error("");
    try {
      if (create) {
        id.current ||= crypto.randomUUID();
        const post = await fetch("/live/feed", {
          method: "POST",
          headers: { "X-Request-ID": id.current },
        });
        if (!post.ok) throw post.status;
        mark((await post.json()).awb);
        id.current = "";
      }
      const r = await fetch("/live/feed", { cache: "no-store" });
      if (!r.ok) throw r.status;
      set(await r.json());
    } catch (e) {
      error(
        e === 429
          ? "Rate limited. Wait 30 seconds before retrying."
          : "Sync failed. Displayed records may be stale. Retry shortly.",
      );
    } finally {
      lock.current = false;
      working(false);
    }
  }
  useEffect(() => {
    sync();
    const timer = setInterval(() => {
      if (!document.hidden) sync();
    }, 30000);
    return () => clearInterval(timer);
  }, []);
  return (
    <section className={styles.feed} aria-label="Dellivery sandbox">
      <header>
        <div>
          <p className="eyebrow">Dellivery TMS · Sandbox</p>
          <h2>
            {data
              ? data.total.toLocaleString("en-IN") + " open delivery failures"
              : "Delivery failures"}
          </h2>
        </div>
        <div>
          <button disabled={busy} onClick={() => sync()}>
            <RefreshCw size={15} />
            Refresh
          </button>
          {canCreate ? (
            <button disabled={busy} onClick={() => sync(true)}>
              <Plus size={16} />
              Create test failure
            </button>
          ) : (
            <a className="btn" href="/login">
              <LogIn /> Sign in
            </a>
          )}
        </div>
      </header>
      <p role="status">
        {err ||
          (busy
            ? "Syncing with Dellivery…"
            : data
              ? "Synced " + time(data.at) + " IST · Refreshes every 30s"
              : "Connecting…")}{" "}
        · Synthetic shipments
      </p>
      {created && (
        <p role="status">
          {data?.rows.some((r) => r.awb === created)
            ? "Verified in provider feed"
            : "Submitted to provider"}{" "}
          · {created}
        </p>
      )}
      {data?.rows.slice(0, more ? 10 : 3).map((r) => (
        <div className={styles.row} key={r.awb}>
          <b>{r.brand}</b>
          <button
            aria-label={"Copy tracking number " + r.awb}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(r.awb);
                copy(r.awb);
                setTimeout(() => copy(""), 1800);
              } catch {
                error("Select and copy the tracking number manually.");
              }
            }}
          >
            <code>{r.awb}</code>
            {copied === r.awb ? <Check /> : <Copy />}
          </button>
          <span>{r.reason_code.toLowerCase().replaceAll("_", " ")}</span>
          <span>
            {r.payment_mode} · Attempt {r.attempt_no}
          </span>
          <span>
            {new Date(r.attempted_at).toLocaleDateString("en-GB", {
              timeZone: "Asia/Kolkata",
              day: "numeric",
              month: "short",
            })}{" "}
            · {time(r.attempted_at)} IST
          </span>
        </div>
      ))}
      {data && data.rows.length > 3 && (
        <button onClick={() => expand(!more)}>
          {more ? <ChevronUp /> : <ChevronDown />}
          {more ? "Show fewer" : "Show latest " + data.rows.length}
        </button>
      )}
    </section>
  );
}
