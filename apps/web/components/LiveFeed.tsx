"use client";
import { AnimatePresence, motion } from "motion/react";
import { Roll } from "./Craft";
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
  const [posting, postState] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => copy(""), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const lock = useRef(false),
    id = useRef("");
  async function sync(create = false) {
    if (lock.current) return;
    lock.current = true;
    working(true);
    postState(create);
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
      postState(false);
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
            {data ? (
              <>
                <Roll value={data.total} /> open delivery failures
              </>
            ) : (
              "Delivery failures"
            )}
          </h2>
        </div>
        <div>
          <button disabled={busy} onClick={() => sync()}>
            <RefreshCw className={busy ? "spin" : ""} size={15} />
            <svg
              key={data?.at}
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 20 20"
            >
              <circle
                className="countdown"
                cx="10"
                cy="10"
                r="8"
                pathLength="1"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
            Refresh
          </button>
          {canCreate ? (
            <button disabled={busy} onClick={() => sync(true)}>
              <Plus size={16} />
              {posting ? "Creating in Dellivery…" : "Create test failure"}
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
      <AnimatePresence initial={false}>
        {data?.rows.slice(0, more ? 10 : 3).map((r, i) => (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, delay: i * 0.025 }}
            className={styles.row + " feed-row"}
            style={{ animationDelay: i * 35 + "ms" }}
            data-new={created === r.awb}
            key={r.awb}
          >
            <b>{r.brand}</b>
            <button
              aria-label={"Copy tracking number " + r.awb}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(r.awb);
                  copy(r.awb);
                } catch {
                  error("Select and copy the tracking number manually.");
                }
              }}
            >
              <code>{r.awb}</code>
              {copied === r.awb ? (
                <>
                  <Check />
                  <small>Copied!</small>
                </>
              ) : (
                <Copy />
              )}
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
          </motion.div>
        ))}
      </AnimatePresence>
      {data && data.rows.length > 3 && (
        <button onClick={() => expand(!more)}>
          {more ? <ChevronUp /> : <ChevronDown />}
          {more ? "Show fewer" : "Show latest " + data.rows.length}
        </button>
      )}
    </section>
  );
}
