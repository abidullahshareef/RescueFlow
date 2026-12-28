"use client";
import { Tabs, Flow, Stream, Glow, MapDots, Backdrop } from "./Effects";
import { NumberTicker } from "./ui/number-ticker";
import { BentoGrid } from "./ui/bento-grid";
import CardFlip from "./ui/card-flip";
import AIHandoff from "./ui/ai-handoff";
import AIToolApproval from "./ui/ai-tool-approval";
import { Intake } from "./Visuals";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion, MotionConfig } from "motion/react";
import NumberFlow from "@number-flow/react";
import {
  Check,
  Copy,
  Lock,
  ShieldCheck,
  Truck,
  MessagesSquare,
  ArrowRight,
  Radio,
  Clock3,
} from "lucide-react";
import Link from "next/link";
export function Roll({ value }: { value: number }) {
  return (
    <>
      <span className="rf-readable">{value}</span>
      <NumberFlow
        aria-hidden
        value={value}
        locales="en-IN"
        format={{ maximumFractionDigits: 2 }}
      />
    </>
  );
}
export function Pill({ id }: { id: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.i
      aria-hidden
      className="pill-glide"
      layoutId={id}
      transition={
        reduced
          ? { duration: 0 }
          : { type: "spring", stiffness: 400, damping: 30 }
      }
    />
  );
}
export function CopyId({ value }: { value: string }) {
  const [ok, set] = useState(false);
  useEffect(() => {
    if (!ok) return;
    const timer = setTimeout(() => set(false), 1800);
    return () => clearTimeout(timer);
  }, [ok]);
  return (
    <button
      className="copy-id"
      aria-label={"Copy " + value}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set(true);
        } catch {
          window.prompt("Copy this value", value);
        }
      }}
    >
      {ok ? <Check /> : <Copy />}
    </button>
  );
}
export function Surface({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    function scroll() {
      root.classList.toggle("scrolled", scrollY > 32);
    }
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    const media = matchMedia(
      "(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)",
    );
    function move(e: PointerEvent) {
      if (!media.matches) return;
      const n = (e.target as HTMLElement).closest<HTMLElement>(
        ".magnet,.spot,.states a,.stat-row>div",
      );
      if (!n) return;
      const b = n.getBoundingClientRect();
      const x = e.clientX - b.left,
        y = e.clientY - b.top;
      n.style.setProperty("--x", x + "px");
      n.style.setProperty("--y", y + "px");
      if (n.matches(".magnet")) {
        n.style.setProperty("--mx", (x / b.width - 0.5) * 16 + "px");
        n.style.setProperty("--my", (y / b.height - 0.5) * 12 + "px");
      }
    }
    function leave(e: PointerEvent) {
      const n = (e.target as HTMLElement).closest<HTMLElement>(".magnet");
      if (n && !n.contains(e.relatedTarget as Node)) {
        n.style.removeProperty("--mx");
        n.style.removeProperty("--my");
      }
    }
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerout", leave);
    return () => {
      window.removeEventListener("scroll", scroll);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
    };
  }, []);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
export function Courier({ step }: { step: number }) {
  const marker = useRef<SVGGElement>(null),
    pos = useRef(0);
  useEffect(() => {
    const path = document.querySelector<SVGPathElement>("#drive");
    if (!path) return;
    const length = path.getTotalLength(),
      to = [
        0,
        path
          .ownerSVGElement!.querySelector<SVGPathElement>("#leg")!
          .getTotalLength(),
        length,
      ][step],
      from = pos.current,
      start = performance.now(),
      skip = matchMedia("(prefers-reduced-motion:reduce)").matches;
    let frame = 0;
    function draw(t: number) {
      const p = skip ? 1 : Math.min(1, (t - start) / 900);
      pos.current = from + (to - from) * (1 - Math.pow(1 - p, 3));
      const point = path!.getPointAtLength(pos.current);
      path!.style.strokeDashoffset = String(1 - pos.current / length);
      marker.current?.setAttribute(
        "transform",
        "translate(" + point.x + " " + point.y + ")",
      );
      if (p < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [step]);
  return (
    <>
      <path
        id="leg"
        fill="none"
        d="M58 206 L146 181 Q157 178 154 165 L140 115 Q136 102 150 98 L254 68"
      />
      <g ref={marker} transform="translate(58 206)">
        <circle
          className="radar"
          r="22"
          fill="none"
          stroke="#c5fa72"
          strokeWidth="2"
        />
        <circle r="21" fill="#c5fa72" stroke="#102c24" strokeWidth="4" />
        <path
          d="M-9 -5L0 -10L9 -5V6L0 11L-9 6ZM-9 -5L0 0L9 -5M0 0V11"
          fill="none"
          stroke="#142f26"
          strokeWidth="2"
        />
      </g>
    </>
  );
}
const scripts = [
  [
    "English",
    "We missed you. What would you like to do?",
    "Tomorrow morning",
    "Update address",
    "Your morning request is ready for review.",
    "Please enter your new address.",
    "Messages stopped.",
  ],
  [
    "हिंदी",
    "डिलीवरी नहीं हो पाई। अब क्या करना चाहेंगे?",
    "कल सुबह",
    "पता बदलें",
    "कल सुबह का अनुरोध तैयार है।",
    "नया पता दर्ज करें।",
    "संदेश बंद कर दिए गए हैं।",
  ],
  [
    "Hinglish",
    "Delivery miss ho gayi. Ab kya karein?",
    "Kal subah",
    "Pata badlein",
    "Kal subah ki request ready hai.",
    "Naya address bhejein.",
    "Messages band kar diye.",
  ],
  [
    "தமிழ்",
    "விநியோகம் முடியவில்லை. அடுத்து என்ன செய்யலாம்?",
    "நாளை காலை",
    "முகவரி மாற்றம்",
    "காலை கோரிக்கை தயார்.",
    "புதிய முகவரியை உள்ளிடவும்.",
    "செய்திகள் நிறுத்தப்பட்டன.",
  ],
];
const states = ["Waiting for customer", "Action pending", "Resolved"];
export function Story({ signed }: { signed: boolean }) {
  const [lang, language] = useState(0),
    [choice, choose] = useState(0),
    [stage, set] = useState(0),
    [gate, advance] = useState(0),
    [owner, claim] = useState(""),
    [feed, update] = useState<{
      total: number;
      rows: { awb: string; brand: string }[];
    }>();
  const words = scripts[lang];
  useEffect(() => {
    const c = new AbortController();
    const refresh = () =>
      fetch("/live/feed", { cache: "no-store", signal: c.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((v) => {
          if (v?.rows) update(v);
        })
        .catch(() => {});
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      clearInterval(timer);
      c.abort();
    };
  }, []);
  const gates = ["Proposal", "Explicit consent", "Ledger readback"];
  return (
    <>
      <dl className="ribbon">
        {[
          [
            "Open sandbox reports",
            feed ? (
              <NumberTicker value={feed.total} className="text-inherit" />
            ) : (
              "—"
            ),
          ],
          [
            "Language options",
            <NumberTicker value={scripts.length} className="text-inherit" />,
          ],
          ["Replies after STOP", "0"],
          ["Confirmation source", "Carrier ledger"],
        ].map(([k, v]) => (
          <div key={String(k)}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <section id="languages" className="split-story">
        <div>
          <p className="eyebrow">Interactive example</p>
          <h2>
            One conversation,
            <br />
            four ways to reply.
          </h2>
          <Tabs
            label="Language"
            names={scripts.map((x) => x[0])}
            value={lang}
            onChange={language}
          />
          <Flow stopped={choice === 3} />
          <ol className="progress-list">
            {states.map((s, i) => (
              <li key={s} className={i <= stage ? "done" : ""}>
                {i < stage ? <Check /> : <span>0{i + 1}</span>}
                {choice === 3 && i === 2 ? "Suppressed" : s}
              </li>
            ))}
          </ol>
        </div>
        <div className="phone">
          <div className="flex-between">
            <strong>
              <MessagesSquare /> RescueFlow
            </strong>
            <button
              className="btn"
              onClick={() => {
                choose(0);
                set(0);
              }}
            >
              Reset
            </button>
          </div>
          <div key={lang} aria-live="polite">
            <p>{words[1]}</p>
            {choice > 0 && (
              <>
                <p className="mine">
                  {choice === 3 ? "STOP" : words[choice + 1]}
                </p>
                <p>{words[choice + 3]}</p>
              </>
            )}
            {stage === 2 && choice === 1 && (
              <p>
                <Check /> Reattempt confirmed · Example
              </p>
            )}
          </div>
          {!choice ? (
            <div className="controls">
              {[words[2], words[3], "STOP"].map((v, i) => (
                <button
                  key={i}
                  className="btn"
                  onClick={() => {
                    choose(i + 1);
                    set(i === 2 ? 2 : 1);
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          ) : (
            stage === 1 &&
            (choice === 1 ? (
              <AIToolApproval
                calls={[
                  {
                    id: "retry",
                    tool: "Reattempt",
                    title: "Confirm reattempt",
                    input: words[2],
                    state: "approval-requested",
                    requireConsent: true,
                  },
                ]}
                onRespond={(_, ok) => {
                  if (ok) set(2);
                  else {
                    choose(0);
                    set(0);
                  }
                }}
              />
            ) : (
              <button
                className="btn primary"
                onClick={() => {
                  if (choice === 2) {
                    choose(1);
                  } else set(2);
                }}
              >
                {choice === 2
                  ? "Use sample address & request morning"
                  : "Confirm reattempt"}
                <ArrowRight />
              </button>
            ))
          )}
        </div>
      </section>
      <section id="workflow">
        <BentoGrid className="story-grid max-w-none md:auto-rows-auto">
          <Glow className="spot">
            <p className="eyebrow">
              <ShieldCheck /> Decision checks
            </p>
            <CardFlip
              label="Flip sample shipment"
              className="w-full h-36"
              faceClassName="rounded-xl"
              front={
                <div className="case-face">
                  DLV82740193 · Attempt 01<strong>Failed COD delivery</strong>
                  Flip for carrier receipt ↗
                </div>
              }
              back={
                <div className="case-face receipt">
                  DLV82740193 · Attempt 02<strong>✓ Reattempt verified</strong>
                  Example receipt · Flip back
                </div>
              }
            />
            <h3>{gates[gate]}</h3>
            <p>
              {
                [
                  "Suggest a new window without changing the order.",
                  "Wait for a clear yes before requesting a change.",
                  "Check the carrier record before counting a rescue.",
                ][gate]
              }
            </p>
            <button className="btn" onClick={() => advance((gate + 1) % 3)}>
              {gate === 2 ? "Restart" : gates[gate + 1]}
              <ArrowRight />
            </button>
          </Glow>
          <Glow className="spot">
            <p className="eyebrow">
              <Radio /> Dellivery sandbox
            </p>
            <MapDots />
            {feed?.rows.slice(0, 3).map((r) => (
              <div className="preview-row" key={r.awb}>
                {r.brand}
                <code>{r.awb}</code>
                <CopyId value={r.awb} />
              </div>
            ))}
            <Link href="/live">
              View live feed <ArrowRight />
            </Link>
          </Glow>
          <Glow className="spot">
            <p className="eyebrow">
              <Lock /> Operator handoff
            </p>
            <AIHandoff
              message="An operator can review the address."
              team="Recovery team"
              waitHint="Choose an operator below"
              status={owner ? "joined" : "waiting"}
              position={1}
              agents={(owner ? [owner] : ["Mira", "Ravi"]).map((name) => ({
                name,
                initials: name[0],
                tone: "bg-lime-200 text-black",
              }))}
              reply="I’ll check the delivery instructions."
            />
            <h3>{owner ? owner + " owns the case" : "One case, one owner"}</h3>
            <div className="controls">
              {["Mira", "Ravi"].map((name) => (
                <button
                  className="btn"
                  disabled={!!owner}
                  key={name}
                  onClick={() => claim(name)}
                >
                  {owner === name ? <Check /> : owner ? <Lock /> : null}
                  {name}
                </button>
              ))}
              {owner && (
                <button className="btn" onClick={() => claim("")}>
                  Release
                </button>
              )}
            </div>
          </Glow>
          <Glow className="spot">
            <p className="eyebrow">
              <Clock3 /> Cutoff priority · Example
            </p>
            <h3>Review the tightest windows first.</h3>
            <Intake
              data={[8, 14, 9, 21, 18, 30, 24, 32, 37, 40].map((total, i) => ({
                total,
                rescued: Math.round(total * 0.6),
                at: new Date(Date.UTC(2026, 0, 1, i)).toISOString(),
              }))}
              mini
            />
            <small>Example intake by hour · reports and reattempts</small>
          </Glow>
        </BentoGrid>
      </section>
      <section className="split-story closing">
        <div>
          <p className="eyebrow">Recovery desk</p>
          <h2>
            From exception
            <br />
            to next attempt.
          </h2>
          <Link
            className="btn primary magnet"
            href={signed ? "/dashboard" : "/login?create=1"}
          >
            {signed ? "Open dashboard" : "Create account"}
            <ArrowRight />
          </Link>
        </div>
        <div>
          {[
            "Review the courier’s report and the time left before cutoff.",
            "Ask the customer in their preferred language.",
            "Resolve unclear replies with a human operator.",
            "Verify the new attempt and track delivery separately.",
          ].map((t, i) => (
            <motion.p
              key={i}
              style={{ top: 100 + i * 38 }}
              initial={{ rotateX: 12, scale: 0.93 }}
              whileInView={{ rotateX: 0, scale: 1 }}
              viewport={{ amount: 0.7 }}
            >
              <b>0{i + 1}</b>
              {t}
            </motion.p>
          ))}
        </div>
      </section>
    </>
  );
}
export function Preview() {
  return (
    <aside className="auth-art">
      <Backdrop />
      <MapDots />
      <p className="eyebrow">
        <Truck /> Dellivery sandbox
      </p>
      <h2>
        Follow the recovery
        <br />
        as it happens.
      </h2>
      <Stream />
    </aside>
  );
}
import { Popover } from "radix-ui";
import { Dialog } from "./ui";
export function Anchored({
  anchor,
  title,
  close,
  children,
}: {
  anchor: string;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const [wide, set] = useState(false);
  useEffect(() => {
    const q = matchMedia("(min-width:900px)");
    const check = () => set(q.matches);
    check();
    q.addEventListener("change", check);
    return () => q.removeEventListener("change", check);
  }, []);
  const target =
    typeof document !== "undefined"
      ? document.querySelector<HTMLElement>(anchor)
      : null;
  if (!wide || !target || !target.offsetWidth)
    return (
      <Dialog title={title} close={close}>
        {children}
      </Dialog>
    );
  return (
    <Popover.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Popover.Anchor virtualRef={{ current: target }} />
      <Popover.Portal>
        <Popover.Content
          className="float-menu"
          aria-label={title}
          sideOffset={10}
          collisionPadding={12}
          align="end"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            target.focus();
          }}
        >
          <h3>{title}</h3>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
