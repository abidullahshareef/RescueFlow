"use client";

import { approvalSurface } from "./ui/ai-tool-approval";
import AIHandoff from "./ui/ai-handoff";
import ParticleButton from "./ui/particle-button";
import HoldButton from "./ui/hold-button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "./ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlarmClock,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Copy as CopyIcon,
  Languages,
  LockKeyhole,
  Pause,
  Play,
  ScanSearch,
  Search,
  SendHorizontal,
  ShieldCheck,
  UserRound,
  UserRoundCheck,
} from "lucide-react";
import { AlertDialog } from "radix-ui";
import {
  api,
  Action,
  BrandIcon,
  Dialog,
  Empty,
  Failure,
  human,
  Mark,
  problem,
  Connecting,
  Skeleton,
  stamp,
  Status,
  ThemeSwitch,
  time,
  useApp,
  useData,
} from "./ui";
import {
  customerCopy,
  languageNames,
  languages,
  locale,
  type Copy,
} from "./chatLocale";
import type { Detail, Message, Shipment } from "./types";
import "./chat.css";

type Thread = Detail & {
  stage?: string;
  proposal?: {
    kind: string;
    date?: string;
    slot?: string;
    address?: string;
    pincode?: string;
    landmark?: string;
  } | null;
};
type Page = { items: Shipment[]; total: number };
const terminal = (state: string) =>
  ["CLOSED", "OPTED_OUT", "RESOLVED"].includes(state);
const inboxUrl = (id: string) => "/conversations?id=" + encodeURIComponent(id);
const shipmentUrl = (awb: string) => "/shipments/" + encodeURIComponent(awb);

function useCase(path: string, customer: boolean) {
  const { invalidate } = useApp();
  const source = useData<Thread>(path, customer ? 4000 : 15000);
  const [updated, setUpdated] = useState<Thread>();
  const detail =
    updated && (!source.data || updated.version > source.data.version)
      ? updated
      : source.data;
  const [busy, setBusy] = useState("");
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  const clearError = () => {
    setError("");
    source.refresh();
  };
  const pending = useRef(
    new Map<string, { id: string; key: string; busy: boolean }>(),
  );
  // A lost acknowledgement is retried under the same message ID. STOP is independent.
  async function commit(
    action: "takeover" | "resume" | "messages",
    text = "",
    trigger: string = action,
  ) {
    const stop = customer && text.trim().toUpperCase() === "STOP";
    const channel = stop ? "stop" : "normal";
    const prior = pending.current.get(channel);
    if (!detail || prior?.busy || pending.current.get("stop")?.busy)
      return false;
    const key = JSON.stringify([action, text]);
    const request = {
      id: prior?.key === key ? prior.id : crypto.randomUUID(),
      key,
      busy: true,
    };
    pending.current.set(channel, request);
    setError("");
    if (stop) setStopping(true);
    else setBusy(trigger);
    try {
      const url = customer
        ? path
        : "/conversations/" + encodeURIComponent(detail.conversation_id);
      const next = await api<Thread>(url + "/" + action, {
        version: detail.version,
        ...(text ? { text, client_message_id: request.id } : {}),
      });
      setUpdated((old) => (old && old.version > next.version ? old : next));
      pending.current.delete(channel);
      if (!customer) invalidate();
      return true;
    } catch (e) {
      if (stop || !pending.current.has("stop")) setError(problem(e));
      return false;
    } finally {
      request.busy = false;
      if (stop) setStopping(false);
      else setBusy("");
      source.refresh();
    }
  }
  return {
    detail,
    busy,
    stopping,
    commit,
    error,
    stale: source.error,
    refresh: clearError,
  };
}

function MessageHistory({
  messages,
  language,
  customer = false,
  children,
}: {
  messages: Message[];
  language: string;
  customer?: boolean;
  children?: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const previous = useRef(messages.at(-1)?.id);
  const initial = useRef(new Set(messages.map((m) => m.id)));
  const [unread, setUnread] = useState(0);
  const copy = customerCopy(customer ? language : "English");
  function jump() {
    const node = viewport.current;
    if (node) node.scrollTop = node.scrollHeight;
    setUnread(0);
    follow.current = true;
  }
  useLayoutEffect(() => {
    const last = messages.at(-1)?.id;
    if (previous.current === last) return;
    const count =
      messages.length -
      messages.findIndex((m) => m.id === previous.current) -
      1;
    previous.current = last;
    if (
      follow.current ||
      messages.at(-1)?.sender === (customer ? "customer" : "operator")
    )
      jump();
    else setUnread((n) => n + count);
  }, [messages, customer]);
  useLayoutEffect(() => {
    jump();
    const resize = new ResizeObserver(() => {
      if (follow.current) jump();
    });
    resize.observe(viewport.current!);
    return () => resize.disconnect();
  }, []);
  return (
    <div className="chat-history">
      <div
        className="chat-scroll"
        tabIndex={0}
        ref={viewport}
        onScroll={(e) => {
          const n = e.currentTarget;
          follow.current = n.scrollHeight - n.scrollTop - n.clientHeight < 28;
          if (follow.current) setUnread(0);
        }}
      >
        <div
          role="log"
          aria-label={customer ? copy.support : "Case conversation"}
          aria-relevant="additions"
        >
          {messages.map((m) => {
            const fromCustomer = m.sender === "customer";
            const sender = fromCustomer
              ? customer
                ? copy.you
                : "Customer"
              : m.sender === "operator"
                ? copy.person
                : customer
                  ? copy.agent
                  : "Rescue agent";
            return (
              <article
                key={m.id}
                tabIndex={-1}
                id={"msg-" + m.id}
                className={
                  "chat-message " +
                  m.sender +
                  (initial.current.has(m.id) ? "" : " added")
                }
              >
                {!customer && (
                  <div className="chat-avatar">
                    {m.sender === "agent" ? <AudioLines /> : <UserRound />}
                  </div>
                )}
                <div>
                  {(!customer || !fromCustomer) && (
                    <div className="chat-from">
                      <strong>{sender}</strong>
                      <time dateTime={m.at}>{time(m.at)}</time>
                    </div>
                  )}
                  <div lang={locale(language)} className="chat-body">
                    {m.text}
                  </div>
                  {customer && fromCustomer && (
                    <div className="chat-saved">
                      <time dateTime={m.at}>{time(m.at)}</time> · {copy.saved}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
        {children}
      </div>
      {unread > 0 && (
        <button className="btn chat-jump" onClick={jump}>
          <ArrowDown />
          {copy.latest} ({unread})
        </button>
      )}
    </div>
  );
}

function flash(node: HTMLElement | null) {
  if (node && !matchMedia("(prefers-reduced-motion:reduce)").matches)
    node.animate(
      [
        { boxShadow: "0 0 0 3px var(--advice)" },
        { boxShadow: "0 0 0 8px transparent" },
      ],
      { duration: 1400 },
    );
}
function Composer({
  draft,
  update,
  locked,
  busy,
  onSend,
  copy,
  numeric = false,
}: {
  draft: string;
  update: (s: string) => void;
  locked: string;
  busy: boolean;
  onSend: () => void;
  copy?: Copy;
  numeric?: boolean;
}) {
  const label = locked || copy?.type || "Write a reply";
  const composing = useRef(false);
  return (
    <form
      className="chat-composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (!locked && !busy && draft.trim()) onSend();
      }}
    >
      {numeric ? (
        <InputOTP
          id="chat-input"
          aria-label={label}
          maxLength={6}
          autoComplete="off"
          pattern={REGEXP_ONLY_DIGITS}
          disabled={!!locked}
          readOnly={busy}
          value={draft}
          onChange={update}
        >
          <InputOTPGroup className="rf-pin">
            {Array.from({ length: 6 }, (_, i) => (
              <InputOTPSlot
                key={i}
                index={i}
                className="rounded-sm! border text-lg data-[active=true]:ring-2!"
              />
            ))}
          </InputOTPGroup>
        </InputOTP>
      ) : (
        <textarea
          id="chat-input"
          aria-label={label}
          placeholder={label}
          rows={1}
          maxLength={1600}
          value={draft}
          inputMode={numeric ? "numeric" : "text"}
          onChange={(e) => update(e.currentTarget.value)}
          disabled={!!locked}
          readOnly={busy}
          onCompositionStart={() => (composing.current = true)}
          onCompositionEnd={() => (composing.current = false)}
          onKeyDown={(e) => {
            if (
              e.key !== "Enter" ||
              e.shiftKey ||
              e.nativeEvent.isComposing ||
              composing.current ||
              matchMedia("(pointer: coarse)").matches
            )
              return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
        />
      )}
      {!copy && (
        <span>
          {locked ? (
            <>
              <LockKeyhole /> Read only
            </>
          ) : (
            "Shift + Enter for a new line"
          )}
        </span>
      )}
      <button
        className="icon"
        type="submit"
        disabled={busy || !draft.trim() || !!locked}
        aria-label={copy?.send || "Send reply"}
      >
        <SendHorizontal />
      </button>
    </form>
  );
}

export function Inbox() {
  const params = useSearchParams();
  const id = params.get("id");
  const awb = params.get("awb");
  const path = id
    ? "/conversations/" + encodeURIComponent(id)
    : awb
      ? shipmentUrl(awb)
      : "";
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [review, setReview] = useState(false);
  const [offset, setOffset] = useState(0);
  const list = useData<Page>(
    "/shipments?sort=cutoff&limit=20&offset=" +
      offset +
      "&search=" +
      encodeURIComponent(query.trim()) +
      (review ? "&state=HUMAN_REVIEW" : ""),
    15000,
  );
  if (path)
    return (
      <Case
        key={path}
        path={path}
        list={list.data}
        draft={drafts[path] || ""}
        update={(value) => setDrafts((all) => ({ ...all, [path]: value }))}
      />
    );
  return (
    <section className="chat-list">
      <h1>Inbox</h1>
      <div className="chat-filters">
        <label>
          <Search />
          <input
            type="search"
            placeholder="Search by AWB"
            aria-label="Search by AWB"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOffset(0);
            }}
          />
        </label>
        <button
          className="btn"
          aria-pressed={review}
          onClick={() => {
            setReview(!review);
            setOffset(0);
          }}
        >
          Needs review
        </button>
      </div>
      {list.error && <Failure message={list.error} retry={list.refresh} />}
      {!list.data && list.loading && <Skeleton />}
      {list.data && (
        <>
          <div className="chat-results">
            {list.data.items.map((s) => (
              <Link key={s.conversation_id} href={inboxUrl(s.conversation_id)}>
                <BrandIcon name={s.brand} />
                <span>
                  <strong>{s.brand}</strong>
                  <span className="mono">{s.awb}</span>
                </span>
                <span>
                  <strong>{s.review_reason || s.reason}</strong>
                  <span>
                    {s.language} · {s.owner || "Unassigned"}
                  </span>
                </span>
                <Status value={s.state} />
                <time dateTime={s.updated_at}>
                  {stamp(s.updated_at)} · {time(s.updated_at)} IST
                </time>
                <ChevronRight />
              </Link>
            ))}
          </div>
          {!list.data.items.length && (
            <Empty title="No matching conversations">
              {(query || review || offset > 0) && (
                <button
                  className="btn"
                  onClick={() => {
                    setReview(false);
                    setQuery("");
                    setOffset(0);
                  }}
                >
                  Clear filters
                </button>
              )}
            </Empty>
          )}
          <div className="chat-page">
            <span>{list.data.total} conversations</span>
            <button
              className="btn"
              disabled={!offset}
              onClick={() => setOffset(Math.max(0, offset - 20))}
            >
              Previous
            </button>
            <button
              className="btn"
              disabled={offset + 20 >= list.data.total}
              onClick={() => setOffset(offset + 20)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Case({
  path,
  list,
  draft,
  update,
}: {
  path: string;
  list?: Page;
  draft: string;
  update: (value: string) => void;
}) {
  const { user, toast } = useApp();
  const {
    detail: d,
    busy,
    commit,
    error,
    stale,
    refresh,
  } = useCase(path, false);
  const [resume, setResume] = useState<number | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  if (!d)
    return stale ? <Failure message={stale} retry={refresh} /> : <Skeleton />;
  const mine = !!user && d.owner === user.name;
  const canEdit =
    user &&
    user.role !== "viewer" &&
    !terminal(d.state) &&
    d.state !== "ACTION_PENDING";
  const readOnly = terminal(d.state)
    ? "Conversation closed"
    : !canEdit
      ? "Read only"
      : !mine
        ? d.owner
          ? "Assigned to " + d.owner
          : "Take over this case to reply"
        : "";
  const source = d.messages.filter((m) => m.sender === "customer").at(-1);
  const i =
    list?.items.findIndex((s) => s.conversation_id === d.conversation_id) ?? -1;
  const next = list?.items[i + 1] ?? list?.items[0];
  const reason = d.reason === "Address issue" ? "Address incomplete" : d.reason;
  const facts = (
    <div className="chat-facts">
      <h2>{reason}</h2>
      <div className="chat-record eyebrow">
        <ShieldCheck /> Carrier record
      </div>
      <dl>
        <div>
          <dt>Reported</dt>
          <dd>{time(d.created_at)} IST</dd>
        </div>
        <div>
          <dt>Payment</dt>
          <dd>{d.payment === "COD" ? "Cash on delivery" : d.payment}</dd>
        </div>
        <div>
          <dt>Result</dt>
          <dd>{d.outcome ? human(d.outcome) : "None recorded"}</dd>
        </div>
      </dl>
      <Link href={shipmentUrl(d.awb)}>
        Shipment details <ArrowUpRight />
      </Link>
      {user?.demo && (
        <Link
          target="_blank"
          rel="noopener"
          href={"/customer/" + encodeURIComponent(d.conversation_id)}
        >
          Customer view <ArrowUpRight />
        </Link>
      )}
    </div>
  );
  return (
    <section className="chat-case">
      <div className="chat-back">
        <Link aria-label="Back to inbox" href="/conversations">
          <ArrowLeft /> Inbox
        </Link>
        {i >= 0 && (
          <span className="mono">
            {i + 1} / {list?.items.length} on this page
          </span>
        )}
      </div>
      <div className="chat-pagetop">
        <BrandIcon name={d.brand} />
        <h1>{d.brand}</h1>
        <span className="mono">{d.awb}</span>
        <button
          aria-label="Copy shipment ID"
          type="button"
          className="icon"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(d.awb);
              toast("Shipment ID copied");
            } catch {
              toast("Unable to copy shipment ID", true);
            }
          }}
        >
          <CopyIcon />
        </button>
        <span className="chat-cutoff">
          <AlarmClock />
          Cutoff {d.cutoff ? time(d.cutoff) + " IST" : "unknown"}
        </span>
        {next && next.conversation_id !== d.conversation_id && (
          <Link className="btn" href={inboxUrl(next.conversation_id)}>
            Next case <ArrowRight />
          </Link>
        )}
      </div>
      <div className="chat-mobile">
        <h1>{reason}</h1>
        <div>
          <span className="chat-record">
            <ShieldCheck /> Carrier record
          </span>
          <button onClick={() => setShowDetails(true)}>View details</button>
        </div>
      </div>
      {showDetails && (
        <Dialog title="Case details" drawer close={() => setShowDetails(false)}>
          {facts}
        </Dialog>
      )}
      {stale && <Failure message={stale} retry={refresh} />}
      <div className="chat-work">
        <section className="chat-transcript">
          <div className="chat-sub">
            <h2>Conversation</h2>
            <span>{d.language}</span>
            <time>{stamp(d.updated_at)}</time>
          </div>
          <MessageHistory messages={d.messages} language={d.language}>
            {d.state === "HUMAN_REVIEW" ? (
              <div className="chat-pause">
                <Pause /> Automation paused for review
              </div>
            ) : (
              <Status value={d.state} />
            )}
          </MessageHistory>
          <div className={"chat-write" + (readOnly ? " read-only" : "")}>
            <Composer
              draft={draft}
              update={update}
              locked={readOnly}
              busy={!!busy}
              onSend={async () => {
                if (await commit("messages", draft.trim())) {
                  update("");
                  toast("Reply saved");
                }
              }}
            />
          </div>
        </section>
        <section className="chat-panel">
          {facts}
          {d.suggestion && source && (
            <aside key={source.id} className="chat-advice">
              <div>
                <ScanSearch />
                <span className="eyebrow">Suggested reply</span>
                <span>Not sent</span>
              </div>
              <strong>{d.review_reason || "Suggested reply"}</strong>
              <p>“{d.suggestion}”</p>
              <button
                onClick={() => {
                  const target = document.getElementById("msg-" + source.id);
                  target?.focus();
                  flash(target);
                  target?.scrollIntoView({ block: "nearest" });
                }}
              >
                <b>Context</b> Customer reply at {time(source.at)}{" "}
                <ArrowUpRight />
              </button>
              {!readOnly && (
                <button
                  disabled={!!draft || !!busy}
                  onClick={() => {
                    update(d.suggestion!);
                    flash(document.getElementById("chat-input"));
                    document.getElementById("chat-input")?.focus();
                  }}
                >
                  Use as draft
                </button>
              )}
            </aside>
          )}
          <div
            className={"chat-owner" + (canEdit && !d.owner ? " claimable" : "")}
          >
            <div>
              <h2>{terminal(d.state) ? human(d.state) : "Human review"}</h2>
              <span className={mine ? "owned" : ""}>
                {mine ? "Assigned to you" : d.owner || "Unassigned"}
              </span>
            </div>
            {!terminal(d.state) && d.state !== "ACTION_PENDING" && (
              <AIHandoff
                key={d.owner ?? "open"}
                team="Recovery desk"
                status={d.owner ? "joined" : "waiting"}
                position={0}
                waitHint="Waiting for an operator"
                message={d.review_reason || d.reason}
                shared={[d.awb, d.payment, d.reason]}
                agents={
                  d.owner
                    ? [
                        {
                          name: d.owner,
                          initials: d.owner.slice(0, 1),
                          tone: "bg-lime-200 text-black",
                        },
                      ]
                    : []
                }
                reply="Operator assigned. Automation paused."
              />
            )}
            {!terminal(d.state) && (
              <p>
                {d.state === "ACTION_PENDING"
                  ? "Waiting for carrier confirmation. Other actions are paused."
                  : !canEdit
                    ? "Your role has read-only access."
                    : mine
                      ? "Automation is paused. Review recent messages before resuming."
                      : d.owner
                        ? "Only the assigned operator can reply."
                        : "Taking over assigns this case to you. No message will be sent."}
              </p>
            )}
            {error && <Failure message={error} retry={refresh} />}
            {canEdit && !d.owner && (
              <ParticleButton
                className="btn primary"
                icon={<UserRoundCheck />}
                status={busy === "takeover" ? "pending" : "idle"}
                disabled={!!busy || !!stale}
                onClick={async () => {
                  if (await commit("takeover")) toast("Case assigned to you");
                }}
              >
                Take over case
              </ParticleButton>
            )}
            {canEdit && mine && (
              <Action
                disabled={!!busy || !!stale}
                onClick={() => setResume(d.version)}
              >
                Resume agent <Play />
              </Action>
            )}
          </div>
        </section>
      </div>
      {resume !== null && (
        <Dialog close={() => setResume(null)} title="Resume agent?">
          <p>
            Release this case and let the agent respond to the latest messages.
            Any unsent draft will be discarded.
          </p>
          <div className="chat-actions">
            <Action onClick={() => setResume(null)}>Cancel</Action>
            <HoldButton
              holdDuration={1200}
              aria-label="Resume agent"
              aria-description="Hold for 1.2 seconds to confirm."
              completeLabel="Resuming…"
              disabled={!!busy || d.version !== resume}
              className="btn primary"
              onHoldComplete={async () => {
                if (await commit("resume")) {
                  update("");
                  toast("Agent resumed");
                }
                setResume(null);
              }}
            >
              Hold to resume agent
            </HoldButton>
          </div>
          {d.version !== resume && (
            <p role="alert">
              This case changed. Close and review it before resuming.
            </p>
          )}
        </Dialog>
      )}
    </section>
  );
}

function prettyDay(text: string, language: string) {
  return /^\d{4}-\d\d-\d\d$/.test(text)
    ? new Date(text + "T12:00:00Z").toLocaleDateString(locale(language), {
        timeZone: "Asia/Kolkata",
        weekday: "long",
        day: "numeric",
        month: "long",
      })
    : text;
}

function ReplyChoices({
  d,
  copy,
  busy,
  choose,
  disabled,
}: {
  d: Thread;
  copy: Copy;
  busy: string;
  choose: (text: string) => void;
  disabled: boolean;
}) {
  const [destructive, setDestructive] = useState(false);
  const reviewing = d.stage === "confirm";
  const proposed = d.proposal;
  const timed = proposed?.kind === "reattempt";
  const label = timed ? copy.time : copy.review;
  const resolved = d.state === "RESOLVED";
  const waiting = d.state === "ACTION_PENDING";
  if (resolved || waiting)
    return (
      <div
        className={"chat-receipt" + (resolved ? " verified" : "")}
        role="status"
      >
        {resolved ? <CheckCircle2 /> : <Clock3 />}
        {resolved ? copy.verified : copy.status}
      </div>
    );
  if (!d.choices.length) return null;
  const controls = d.choices.map((text, i) => {
    const confirm = reviewing && i === 0;
    const dangerous = confirm && proposed?.kind === "rto";
    const assistance = i === d.choices.length - 1;
    return (
      <Action
        key={text}
        style={{ animationDelay: i * 35 + "ms" }}
        className={
          dangerous
            ? "danger"
            : confirm
              ? "primary"
              : assistance || reviewing
                ? "chat-tertiary"
                : "chat-choice"
        }
        busy={busy === text}
        disabled={disabled}
        onClick={() => (dangerous ? setDestructive(true) : choose(text))}
      >
        {!assistance && d.stage === "slot" && <Clock3 />}
        {!assistance && d.stage === "date" && <CalendarDays />}
        {prettyDay(text, d.language)}
        {busy !== text &&
          (confirm ? (
            <ArrowRight />
          ) : (
            !assistance && !reviewing && <ChevronRight />
          ))}
      </Action>
    );
  });
  return (
    <div
      key={d.version}
      className={
        "chat-choices" + (reviewing ? " is-review " + approvalSurface : "")
      }
      role="group"
      aria-label={copy.response}
    >
      {reviewing && (
        <>
          <span className="eyebrow">
            <Clock3 />
            {label}
          </span>
          {timed && proposed.date && (
            <>
              <h2>{prettyDay(proposed.date, d.language)}</h2>
              <p>{copy.unchanged}</p>
            </>
          )}
          {proposed?.kind === "address_update" && (
            <p>
              {[proposed.address, proposed.landmark, proposed.pincode]
                .filter(Boolean)
                .join(", ")}
            </p>
          )}
        </>
      )}
      {controls}
      {destructive && (
        <AlertDialog.Root open onOpenChange={setDestructive}>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="rf-scrim" />
            <AlertDialog.Content className="rf-dialog">
              <AlertDialog.Title>{copy.call}</AlertDialog.Title>
              <AlertDialog.Description>
                {d.brand} · {d.awb} — {d.messages.at(-1)?.text}
              </AlertDialog.Description>
              <div className="chat-actions">
                <AlertDialog.Cancel className="btn">
                  {copy.cancel}
                </AlertDialog.Cancel>
                <HoldButton
                  holdDuration={1200}
                  completeLabel={d.choices[0]}
                  className="btn danger"
                  disabled={disabled}
                  onHoldComplete={() => {
                    setDestructive(false);
                    choose(d.choices[0]);
                  }}
                >
                  Hold · {d.choices[0]}
                </HoldButton>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      )}
    </div>
  );
}

export function Customer({ id }: { id: string }) {
  const [access, setAccess] = useState<"pending" | "granted" | "invalid">(
    "pending",
  );
  // Keyed by conversation in Workspace. Reuse an in-flight exchange under StrictMode.
  const exchange = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    if (!exchange.current) {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      if (!fragment.has("token")) {
        setAccess("granted");
        return;
      }
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
      exchange.current = api("/config")
        .then(() =>
          api<{ conversation_id: string }>("/customer/session", {
            token: fragment.get("token"),
          }),
        )
        .then(
          (result) => result.conversation_id === id,
          () => false,
        );
    }
    let active = true;
    void exchange.current.then((allowed) => {
      if (active) setAccess(allowed ? "granted" : "invalid");
    });
    return () => {
      active = false;
    };
  }, [id]);
  if (access !== "granted")
    return (
      <main className="customer-content">
        {access === "pending" ? (
          <Connecting />
        ) : (
          <Failure message="We couldn’t verify this invitation. Request a new private link." />
        )}
      </main>
    );
  return <CustomerThread id={id} />;
}

function CustomerThread({ id }: { id: string }) {
  const {
    detail: d,
    error,
    busy,
    commit,
    stopping,
    stale,
    refresh,
  } = useCase("/customer/" + encodeURIComponent(id), true);
  const config = useData<{ demo: boolean }>("/config");
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (
      stale === "Verified invitation required" ||
      stale === "Record not found"
    )
      setExpired(true);
  }, [stale]);
  const [draft, setDraft] = useState("");
  const [validation, setValidation] = useState("");
  const copy = customerCopy(d?.language || "English");
  const closed = d && terminal(d.state);
  const blocked = !!busy || !!closed || stopping;
  const pending = d?.state === "ACTION_PENDING";
  function update(text: string) {
    setValidation("");
    setDraft(text);
  }
  async function send(text: string, typed = false) {
    setValidation("");
    if (
      typed &&
      d?.stage === "pin" &&
      /^\d+$/.test(text) &&
      !/^[1-9]\d{5}$/.test(text)
    ) {
      setValidation(copy.invalid);
      return;
    }
    const sent = await commit("messages", text, typed ? "composer" : text);
    if (sent && typed) setDraft("");
  }
  if (
    expired ||
    stale === "Verified invitation required" ||
    stale === "Record not found"
  )
    return (
      <main className="customer-content">
        <Failure message="This chat is unavailable. Request a new private link." />
      </main>
    );
  const heading =
    d?.proposal?.kind === "address_update" ||
    ["address", "pin", "landmark"].includes(d?.stage || "")
      ? copy.address
      : d?.proposal && d.proposal.kind !== "reattempt"
        ? copy.general
        : d?.stage === "date" ||
            d?.stage === "slot" ||
            d?.proposal?.kind === "reattempt" ||
            d?.reason === "Customer unreachable"
          ? copy.title
          : d?.reason === "Address issue"
            ? copy.address
            : copy.general;
  return (
    <main className="customer-chat" lang={locale(d?.language || "English")}>
      <div className="customer-bar">
        <header>
          <Mark />
          <div>
            <b>Dellivery</b>
            <span>{copy.support}</span>
          </div>
          {config.data?.demo && <small>Sandbox</small>}
          {d && !closed && (
            <label className="chat-lang">
              <b aria-hidden>
                {
                  (
                    {
                      English: "EN",
                      Hindi: "हिंदी",
                      Tamil: "தமிழ்",
                      Hinglish: "Hinglish",
                    } as Record<string, string>
                  )[d.language]
                }
              </b>
              <Languages />
              <select
                value={d.language}
                aria-label={copy.language}
                disabled={blocked || pending || d.state === "HUMAN_REVIEW"}
                onChange={(e) =>
                  send(
                    languageNames[e.target.value as keyof typeof languageNames],
                  )
                }
              >
                {languages.map((name) => (
                  <option key={name} value={name} lang={locale(name)}>
                    {languageNames[name]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ThemeSwitch />
        </header>
      </div>
      {!d ? (
        <section className="customer-content">
          {stale ? <Failure message={stale} retry={refresh} /> : <Skeleton />}
        </section>
      ) : (
        <section className="customer-content">
          {d.stage === "landmark" && (
            <p className="pin-confirmed" role="status">
              <CheckCircle2 />
              {(
                {
                  हिंदी: "इस पिन कोड पर डिलीवरी उपलब्ध है",
                  Hindi: "इस पिन कोड पर डिलीवरी उपलब्ध है",
                  Hinglish: "Is PIN par delivery available hai",
                  Tamil: "இந்த அஞ்சல் குறியீட்டில் விநியோகம் கிடைக்கும்",
                } as Record<string, string>
              )[d.language] ?? "Delivery available for this PIN"}
            </p>
          )}
          <div className="customer-order">
            <BrandIcon name={d.brand} />
            <strong>{d.brand}</strong>
            <span className="mono">{d.awb}</span>
            <time dateTime={d.created_at}>
              {new Date(d.created_at).toLocaleDateString(locale(d.language), {
                day: "numeric",
                month: "short",
                timeZone: "Asia/Kolkata",
              })}
            </time>
          </div>
          <h1>{heading}</h1>
          <MessageHistory
            key={d.language}
            customer
            messages={d.messages}
            language={d.language}
          >
            <ReplyChoices
              key={d.version}
              d={d}
              copy={copy}
              choose={(text) => send(text)}
              disabled={blocked || !!stale}
              busy={busy}
            />
            {d.state === "HUMAN_REVIEW" && (
              <div className="chat-human">
                <UserRound />
                {copy.human}
              </div>
            )}
            {!!busy && !stopping && !closed && (
              <div role="status" className="chat-processing">
                <i className="dot-matrix" aria-hidden />
                {copy.processing}
              </div>
            )}
          </MessageHistory>
          <footer>
            {validation && (
              <div role="alert" className="chat-validation">
                {validation}
              </div>
            )}
            {(error || stale) && (
              <div role="alert" className="chat-validation">
                {error || stale}
                <button type="button" onClick={refresh}>
                  {copy.retry}
                </button>
              </div>
            )}
            {closed ? (
              <div className="chat-closed" role="status">
                {d.state === "OPTED_OUT" ? copy.stopped : copy.closed}
              </div>
            ) : (
              <>
                <Composer
                  draft={draft}
                  update={update}
                  locked={pending ? copy.waiting : ""}
                  busy={blocked}
                  numeric={d.stage === "pin"}
                  copy={copy}
                  onSend={() => send(draft.trim(), true)}
                />
                <Action
                  className="chat-stop"
                  busy={stopping}
                  onClick={() => send("STOP")}
                >
                  {copy.stop}
                </Action>
              </>
            )}
          </footer>
        </section>
      )}
    </main>
  );
}
