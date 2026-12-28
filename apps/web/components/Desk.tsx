"use client";
import { Intake as IntakeChart } from "./Visuals";
import { Glow, Tabs } from "./Effects";
import Magnet from "./ui/Magnet";
import { Timeline } from "./ui/timeline";
import { Gauge } from "./charts/gauge";
import { LineSparkline } from "./charts/sparkline";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { Roll, Anchored, Pill } from "./Craft";
import { motion } from "motion/react";
import {
  Check,
  MessageSquare,
  CheckCircle2,
  Timer,
  TriangleAlert,
} from "lucide-react";
import LiveFeed from "./LiveFeed";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlarmClock,
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  Plus,
  ListFilter,
  Search,
  Table2,
  X,
} from "lucide-react";
import {
  Action,
  api,
  BrandIcon,
  Dialog,
  Empty,
  Failure,
  human,
  Skeleton,
  stamp,
  Status,
  time,
  useApp,
  useData,
  problem,
} from "./ui";
import type { Brand, Detail, Overview, Shipment } from "./types";
import { Feed } from "./Operations";

export type QueueData = {
  items: Shipment[];
  total: number;
  claimed: number;
  unassigned: number;
  urgent: number;
  uncertain: number;
};
export function Select({
  label,
  value,
  options,
  change,
  icon,
}: {
  label: string;
  value: string;
  options: [string, string][];
  change: (v: string) => void;
  icon?: ReactNode;
}) {
  return (
    <label className="rf-select btn">
      {options.find(([k]) => k === value)?.[1] || label}
      {icon || <ChevronDown />}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export const brandOptions = (b: Brand[] = []): [string, string][] => [
  ["", "All brands"],
  ...b.map(({ name }): [string, string] => [name, name]),
];
export const rate = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "N/A";
function Digits({ value }: { value: string }) {
  return (
    <span className="digits" role="img" aria-label={"Rescue rate " + value}>
      {Number.isFinite(parseFloat(value)) ? (
        <>
          <Roll value={parseFloat(value)} />%
        </>
      ) : (
        value
      )}{" "}
    </span>
  );
}
export function Chart({ o }: { o: Overview }) {
  const [selected, choose] = useState<number | null>(null),
    [table, show] = useState(false);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(max-width:640px)");
    const resize = () => {
      setSmall(mq.matches);
      choose(null);
    };
    resize();
    mq.addEventListener("change", resize);
    return () => mq.removeEventListener("change", resize);
  }, []);
  const bs = small
    ? o.buckets
        .filter((_, i) => !(i % 2))
        .map((b, i) => ({
          ...b,
          total: b.total + (o.buckets[i * 2 + 1]?.total || 0),
          rescued: b.rescued + (o.buckets[i * 2 + 1]?.rescued || 0),
        }))
    : o.buckets;
  const max = Math.max(2, ...bs.map((b) => b.total)),
    top = Math.ceil(max / 2) * 2;
  const val = selected == null ? null : bs[selected];
  const multi =
    bs.length && Date.parse(o.as_of) - Date.parse(bs[0].at) > 86400000;
  const describe = (date: string) =>
    multi ? stamp(date).slice(0, 6) + " " + time(date) : time(date);
  return (
    <section className="trend">
      <div className="flex-between">
        <span className="eyebrow">Rescue rate</span>
        <div className="legend">
          <i />
          Reattempt set
          <i />
          Total intake
        </div>
        <button
          type="button"
          onClick={() => show(true)}
          className="icon"
          aria-label="View intake data"
        >
          <Table2 />
        </button>
      </div>
      <div className="metric">
        <Digits value={rate(o.rescued, o.total)} />
        <div>
          <strong>
            {o.rescued.toLocaleString()} of {o.total.toLocaleString()} eligible
            cases
          </strong>
          <span>Confirmed reattempts by intake time</span>
        </div>
      </div>
      {o.total ? (
        <div className="plot">
          <div className="y-axis">
            {[top, top / 2, 0].map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <div className="intake-view">
            <IntakeChart data={bs} />
            <div className="bars" onMouseLeave={() => choose(null)}>
              {bs.map((b, i) => (
                <button
                  key={i}
                  aria-label={
                    describe(b.at) +
                    " IST, " +
                    b.rescued +
                    " of " +
                    b.total +
                    " reattempts"
                  }
                  tabIndex={i === (selected ?? 0) ? 0 : -1}
                  onFocus={() => choose(i)}
                  onBlur={() => choose(null)}
                  onClick={() => choose(i)}
                  onMouseEnter={() => choose(i)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      choose(null);
                      return;
                    }
                    const j = (
                      {
                        ArrowLeft: i - 1,
                        ArrowRight: i + 1,
                        Home: 0,
                        End: bs.length - 1,
                      } as Record<string, number>
                    )[e.key];
                    if (j !== undefined) {
                      e.preventDefault();
                      (
                        e.currentTarget.parentElement?.children[
                          Math.min(bs.length - 1, Math.max(0, j))
                        ] as HTMLElement
                      )?.focus();
                    }
                  }}
                >
                  <span
                    className="bar-outer"
                    key={b.at + b.total}
                    style={{
                      animationDelay: i * 12 + "ms",
                      height: (b.total / top) * 100 + "%",
                    }}
                  >
                    <span
                      style={{
                        height: (b.rescued / (b.total || 1)) * 100 + "%",
                      }}
                    />
                  </span>
                </button>
              ))}
              {val && (
                <div
                  role="tooltip"
                  className="plot-tip"
                  style={{
                    left:
                      "clamp(0px, " +
                      ((selected! + 0.5) * 100) / bs.length +
                      "% - 72px, 100% - 144px)",
                  }}
                >
                  <strong>{describe(val.at)} IST</strong>
                  <div>
                    {val.rescued} of {val.total} set
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="x-axis">
            {[0, 1, 2, 3, 4].map((i) => {
              const at = bs[Math.floor((i * bs.length) / 4)]?.at || o.as_of;
              return (
                <span key={i}>{multi ? stamp(at).slice(0, 6) : time(at)}</span>
              );
            })}
          </div>
        </div>
      ) : (
        <Empty title="No eligible cases in this period" />
      )}
      {table && (
        <Dialog title="Intake by interval" close={() => show(false)}>
          <table>
            <thead>
              <tr>
                <th>From · IST</th>
                <th>Set</th>
                <th>Eligible</th>
                <th>Rate</th>
              </tr>
            </thead>
            <tbody>
              {bs.map((b) => (
                <tr key={b.at}>
                  <td>{describe(b.at)}</td>
                  <td>{b.rescued}</td>
                  <td>{b.total}</td>
                  <td>{rate(b.rescued, b.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Dialog>
      )}
    </section>
  );
}
export function OverviewControls({
  brand,
  setBrand,
  hours,
  setHours,
}: {
  brand: string;
  setBrand: (s: string) => void;
  hours: string;
  setHours: (s: string) => void;
}) {
  const { data } = useData<Brand[]>("/brands");
  return (
    <div className="controls">
      <Select
        label="Brand"
        value={brand}
        options={brandOptions(data)}
        change={setBrand}
      />
      <Select
        label="Period"
        value={hours}
        change={setHours}
        icon={<CalendarDays />}
        options={["8", "24", "168", "720"].map((v, i) => [
          v,
          ["Last 8 hours", "Last 24 hours", "Last 7 days", "Last 30 days"][i],
        ])}
      />
    </div>
  );
}
export function Stats({ o }: { o: Overview }) {
  return (
    <dl className="stat-row">
      {[
        ["Contacted", o.contacted],
        ["Resolved", o.resolved],
        [
          "Average resolution",
          o.average_minutes === null ? "N/A" : o.average_minutes + " min",
        ],
        ["Failed operations", o.failed],
      ].map(([l, v], i) => (
        <Glow key={l} className="metric">
          <dt>
            {
              [
                <MessageSquare key="m" />,
                <CheckCircle2 key="c" />,
                <Timer key="t" />,
                <TriangleAlert key="a" />,
              ][i]
            }
            {l}
          </dt>
          <dd>
            {typeof v === "number" ? (
              <Roll value={v} />
            ) : i === 2 && o.average_minutes !== null ? (
              <>
                <Roll value={o.average_minutes} /> min
              </>
            ) : (
              v
            )}
          </dd>
          {(() => {
            const key = (
              ["contacted", "resolved", "average_minutes", "failed"] as const
            )[i];
            const data = o.buckets.flatMap((b) => {
              const value = b[key];
              return typeof value === "number" ? [{ value }] : [];
            });
            return data.length > 1 ? (
              <div title={l + " by intake time"}>
                <LineSparkline
                  width={105}
                  height={28}
                  data={data}
                  dataKey="value"
                  color={
                    i === 3 && o.failed
                      ? "var(--attention)"
                      : "var(--chart-confirmed)"
                  }
                />
              </div>
            ) : null;
          })()}
        </Glow>
      ))}
    </dl>
  );
}
export function Desk() {
  const { revision } = useApp();
  const [brand, setBrand] = useState(""),
    [hours, setHours] = useState("8");
  const overview = useData<Overview>(
    "/overview?hours=" + hours + "&brand=" + encodeURIComponent(brand),
    60000,
  );
  const review = useData<QueueData>(
    "/shipments?state=HUMAN_REVIEW&sort=cutoff&owner=unassigned&limit=1&brand=" +
      encodeURIComponent(brand),
    60000,
  );
  const o = overview.data,
    q = review.data,
    first = q?.items[0],
    count = q ? q.claimed + q.unassigned : 0;
  const diff = first?.cutoff
    ? Math.ceil((Date.parse(first.cutoff) - Date.now()) / 60000)
    : null;
  return (
    <>
      <div className="title-row">
        <div>
          <p className="eyebrow">
            Operations &nbsp; / &nbsp;{" "}
            {stamp(o?.as_of || new Date().toISOString())}
          </p>
          <h1>Recovery desk</h1>
        </div>
        <div className="title-controls">
          <p className="mono">
            <i key={revision} className="pulse" /> Updated{" "}
            {time(o?.as_of ?? null)} IST
          </p>
          <OverviewControls {...{ brand, setBrand, hours, setHours }} />
        </div>
      </div>
      {process.env.NEXT_PUBLIC_RF_SANDBOX === "1" && (
        <>
          <LiveFeed canCreate />
          <p className="eyebrow">Simulation · Recovery metrics</p>
        </>
      )}
      {(overview.error || review.error) && (
        <Failure
          message={overview.error || review.error}
          retry={() => {
            overview.refresh();
            review.refresh();
          }}
        />
      )}
      <section className="summary paper">
        {o ? <Chart o={o} /> : <Skeleton />}
        {q ? (
          <Glow className="attention">
            <p className="eyebrow">
              {diff !== null && diff <= 30 ? (
                <i className="pulse urgent" />
              ) : (
                <Clock3 />
              )}{" "}
              Human review
            </p>
            <h2>
              {count === 1 ? "1 case needs" : count + " cases need"} review
            </h2>
            <p>
              {first
                ? diff === null
                  ? "Cutoff unknown"
                  : diff > 0
                    ? "Next unassigned cutoff in " + diff + " min."
                    : "Next case is past cutoff."
                : count
                  ? "All cases are assigned."
                  : "No open cases for this scope."}
            </p>
            <dl className="facts">
              <div>
                <dt>High priority</dt>
                <dd>
                  <Roll value={q.urgent} />
                </dd>
              </div>
              <div>
                <dt>Awaiting assignment</dt>
                <dd>
                  <Roll value={q.unassigned} />
                </dd>
              </div>
              <div>
                <dt>Carrier result unclear</dt>
                <dd>
                  <Roll value={q.uncertain} />
                </dd>
              </div>
            </dl>
            {count > 0 && (
              <div className="assignment-share" title="Share awaiting assignment">
                <Gauge
                  orientation="linear"
                  minWidth={0}
                  linearHeight={22}
                  value={(100 * q.unassigned) / count}
                  totalNotches={45}
                  activeFill="var(--attention)"
                />
              </div>
            )}
            <Magnet padding={70} tilt={4} exclusive>
              <Link
                className="btn primary"
                href={
                  first
                    ? "/conversations?id=" + first.conversation_id
                    : "/shipments"
                }
              >
                {first ? "Review next case" : "View shipments"}
                <ArrowUpRight />
              </Link>
            </Magnet>
          </Glow>
        ) : (
          <Skeleton />
        )}
      </section>
      <Queue key={brand} review brand={brand} />
      {o && <Stats o={o} />}
      <Feed recent />
    </>
  );
}
export function Shipments({ awb }: { awb?: string }) {
  return <Queue selected={awb} />;
}
const states = [
  "HUMAN_REVIEW",
  "WAITING_FOR_CUSTOMER",
  "ACTIVE",
  "REMINDER_SENT",
  "ACTION_PENDING",
  "RESOLVED",
  "OPTED_OUT",
  "CLOSED",
  "FAILED",
];
function Queue({
  review = false,
  brand = "",
  selected,
}: {
  review?: boolean;
  brand?: string;
  selected?: string;
}) {
  const { user } = useApp();
  const [creating, create] = useState(false);
  const params = useSearchParams();
  const [query, setQuery] = useState(""),
    [term, search] = useState(""),
    [filters, openFilters] = useState(false);
  const brands = useData<Brand[]>("/brands");
  const [scope, filter] = useState<Record<string, string>>({
    brand: review ? brand : params.get("brand") || "",
    state: review ? "HUMAN_REVIEW" : params.get("state") || "",
  });
  const [sort, order] = useState("cutoff"),
    [owner, selectOwner] = useState(""),
    [offset, page] = useState(0);
  const limit = review ? 6 : 10;
  const normalizedQuery = query.trim();
  useEffect(() => {
    // Initial render and whitespace-only edits must not reset a paged queue.
    if (normalizedQuery === term) return;
    const t = setTimeout(() => {
      search(normalizedQuery);
      page(0);
    }, 225);
    return () => clearTimeout(t);
  }, [normalizedQuery, term]);
  const qs = new URLSearchParams({
    ...scope,
    owner,
    sort,
    search: term,
    limit: String(limit),
    offset: String(offset),
  });
  if (!qs.get("date")) qs.delete("date");
  const { data, error, refresh } = useData<QueueData>("/shipments?" + qs);
  const [focus, setFocus] = useState("");
  const current = selected || focus;
  const clear = () => {
    setQuery("");
    search("");
    filter({ brand, state: review ? "HUMAN_REVIEW" : "" });
    selectOwner("");
    page(0);
  };
  const applied = Object.entries(scope).filter(
    ([k, v]) => v && !(review && ["state", "brand"].includes(k)),
  );
  const sortControl = (
    <Select
      label="Sort by"
      value={sort}
      change={(v) => {
        order(v);
        page(0);
      }}
      options={[
        ["cutoff", "Cutoff first"],
        ["newest", "Newest"],
        ["oldest", "Oldest"],
      ]}
      icon={<ArrowDownUp />}
    />
  );
  const choices: Record<string, string[]> = {
    brand: brands.data?.map((b) => b.name) || [],
    reason: [
      "Address issue",
      "Customer unreachable",
      "Customer denied",
      "Refused delivery",
    ],
    state: states,
    language: ["English", "Hindi", "Hinglish", "Tamil"],
    priority: ["high", "normal"],
  };
  function choose(awb: string) {
    if (review) setFocus(awb);
    else
      window.history.pushState(
        { inspecting: true },
        "",
        "/shipments/" + encodeURIComponent(awb) + window.location.search,
      );
  }
  return (
    <section className={"rf-queue " + (review ? "review" : "all-shipments")}>
      <div className="flex-between queue-title">
        {review ? (
          <h2>
            Review queue <small className="mono">{data?.total ?? ""}</small>
          </h2>
        ) : (
          <div>
            <p className="eyebrow">Delivery operations</p>
            <h1>Shipments</h1>
          </div>
        )}
        <div className="controls">
          <button
            className="btn filters-origin"
            onClick={() => openFilters(true)}
          >
            Filters {applied.length ? "(" + applied.length + ")" : ""}
            <ListFilter />
          </button>
          {sortControl}
          {!review && user?.role === "admin" && (
            <button
              className="btn primary create-case"
              onClick={() => create(true)}
            >
              New case
              <Plus />
            </button>
          )}
        </div>
      </div>
      {creating && (
        <Intake
          choices={choices}
          error={brands.error}
          refresh={brands.refresh}
          close={() => create(false)}
          done={(awb) => {
            create(false);
            choose(awb);
          }}
        />
      )}
      {!review && (
        <div className="flex-between search-row">
          <label className="searchbox">
            <Search />
            <input
              placeholder="Find by AWB"
              aria-label="Find by AWB"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                className="icon"
                aria-label="Clear search"
                onClick={() => setQuery("")}
              >
                <X />
              </button>
            )}
          </label>
          <span className="muted">{data ? data.total + " results" : ""}</span>
        </div>
      )}
      {applied.length > 0 && (
        <div className="filter-tags">
          {applied.map(([k, v]) => (
            <button
              className="chip"
              key={k}
              onClick={() => {
                filter({ ...scope, [k]: "" });
                page(0);
              }}
            >
              {k === "state" ? human(v) : v}
              <X />
            </button>
          ))}
          <button onClick={clear}>Clear all</button>
        </div>
      )}
      {review && (
        <div className="segments">
          <Tabs
            label="Assignment"
            names={[
              "All cases " + (data ? data.claimed + data.unassigned : ""),
              "Unassigned " + (data?.unassigned ?? ""),
              "Claimed " + (data?.claimed ?? ""),
            ]}
            value={["", "unassigned", "claimed"].indexOf(owner)}
            onChange={(i) => {
              selectOwner(["", "unassigned", "claimed"][i]);
              page(0);
            }}
          />
        </div>
      )}
      {error && <Failure message={error} retry={refresh} />}
      {!data && !error && <Skeleton rows={limit} />}
      {data && data.items.length === 0 && (
        <Empty title="No shipments match this view">
          <button className="btn" onClick={clear}>
            Reset filters
          </button>
        </Empty>
      )}
      {data && !!data.items.length && (
        <div className="table-wrap">
          <table className="queue-table">
            <thead>
              <tr>
                {[
                  "Brand",
                  "Shipment",
                  "Delivery issue",
                  review ? "Review reason" : "State",
                  "Language",
                  "Owner",
                  "Cutoff · IST",
                  "",
                ].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <motion.tr
                  layout="position"
                  key={s.awb}
                  className={current === s.awb ? "selected" : ""}
                  onClick={(e) => {
                    if (
                      !(e.target as HTMLElement).closest("button") &&
                      !window.getSelection()?.toString()
                    )
                      choose(s.awb);
                  }}
                >
                  <td>
                    <span className="brand-cell">
                      <BrandIcon name={s.brand} />
                      {s.brand}
                    </span>
                  </td>
                  <td className="mono">
                    <button
                      className="awb-link"
                      onClick={(e) => {
                        // WebKit does not focus clicked buttons by default. Restore this row on close.
                        e.currentTarget.focus({ preventScroll: true });
                        choose(s.awb);
                      }}
                    >
                      {s.awb}
                    </button>
                  </td>
                  <td>{s.reason}</td>
                  <td>
                    {review ? (
                      s.review_reason || "Review needed"
                    ) : (
                      <Status value={s.state} />
                    )}
                  </td>
                  <td>{s.language}</td>
                  <td className="muted">{s.owner || "Unassigned"}</td>
                  <td>
                    <span
                      className={
                        "deadline mono " + (s.priority === "high" ? "hot" : "")
                      }
                    >
                      {s.priority === "high" && <AlarmClock />}
                      {time(s.cutoff)}
                    </span>
                  </td>
                  <td>
                    <ChevronRight />
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <div className="flex-between pager">
          <span className="mono">
            {data.total ? offset + 1 : 0} – {offset + data.items.length} of{" "}
            {data.total}
          </span>
          <div>
            <button
              className="icon"
              aria-label="Previous page"
              disabled={!offset}
              onClick={() => page(offset - limit)}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon"
              aria-label="Next page"
              disabled={offset + limit >= data.total}
              onClick={() => page(offset + limit)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
      {filters && (
        <Anchored
          anchor=".filters-origin"
          title="Filter shipments"
          close={() => openFilters(false)}
        >
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              filter({
                ...scope,
                ...(Object.fromEntries(new FormData(e.currentTarget)) as Record<
                  string,
                  string
                >),
              });
              page(0);
              openFilters(false);
            }}
          >
            {Object.entries(choices)
              .filter(([k]) => !review || !["brand", "state"].includes(k))
              .map(([k, opts]) => (
                <label key={k}>
                  {human(k)}
                  <select name={k} defaultValue={scope[k] || ""}>
                    <option value="">All</option>
                    {opts.map((v) => (
                      <option key={v} value={v}>
                        {k === "state" || k === "priority" ? human(v) : v}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            <label>
              Intake date · IST
              <input type="date" name="date" defaultValue={scope.date} />
            </label>
            <div className="flex-between">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  clear();
                  openFilters(false);
                }}
              >
                Reset
              </button>
              <button className="btn primary">
                Apply filters
                <ArrowRight />
              </button>
            </div>
          </form>
        </Anchored>
      )}
      {current && (
        <Inspector
          awb={current}
          close={() =>
            review
              ? setFocus("")
              : window.history.state?.inspecting
                ? window.history.back()
                : window.history.replaceState(null, "", "/shipments")
          }
        />
      )}
    </section>
  );
}
function Inspector({ awb, close }: { awb: string; close: () => void }) {
  const { toast, user } = useApp();
  const [copied, copy] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => copy(false), 1600);
    return () => clearTimeout(id);
  }, [copied]);
  const {
    data: d,
    error,
    refresh,
  } = useData<Detail>("/shipments/" + encodeURIComponent(awb));
  return (
    <Dialog title="Shipment detail" close={close} drawer>
      {error && <Failure message={error} retry={refresh} />}
      {!d && !error && <Skeleton />}
      {d && (
        <div className="inspector">
          <h2 className="brand-cell">
            <BrandIcon name={d.brand} />
            {d.brand}
          </h2>
          <button
            className="copy mono"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(d.awb);
                copy(true);
                toast("Shipment ID copied");
              } catch (e) {
                toast(problem(e), true);
              }
            }}
          >
            {d.awb} {copied ? <Check /> : <Copy />}
          </button>
          <Status value={d.state} />
          <dl className="facts">
            {Object.entries({
              Exception: d.reason,
              Customer: d.customer,
              Language: d.language,
              Payment: d.payment,
              "Review owner": d.owner || "Unassigned",
              "Cutoff · IST": time(d.cutoff),
              Outcome: d.outcome ? human(d.outcome) : "None recorded",
            }).map(([l, v]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3>Case history</h3>
          <Timeline
            data={d.timeline.map((event) => ({
              title: stamp(event.at).slice(0, 6) + " · " + time(event.at),
              content: (
                <>
                  <strong>{event.title}</strong>
                  <p>{event.detail}</p>
                </>
              ),
            }))}
          />
          {d.operations.length > 0 && (
            <>
              <h3>Carrier operations</h3>
              {d.operations.map((r) => (
                <p key={r.id}>
                  {human(r.kind)} · {r.status} · {r.detail}
                </p>
              ))}
            </>
          )}
          <div className="inspector-actions">
            <Link
              className="btn primary"
              href={"/conversations?id=" + d.conversation_id}
            >
              Open conversation
              <ArrowUpRight />
            </Link>
            {user?.demo && (
              <Link className="btn" href={"/customer/" + d.conversation_id}>
                Customer view
                <ArrowRight />
              </Link>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Intake({
  choices,
  close,
  done,
  error,
  refresh,
}: {
  choices: Record<string, string[]>;
  close: () => void;
  done: (awb: string) => void;
  error: string;
  refresh: () => void;
}) {
  const { invalidate } = useApp();
  const [busy, setBusy] = useState(false),
    [failure, fail] = useState("");
  const pending = useRef(false),
    attempt = useRef({ key: "", id: "" });
  const [dirty, edit] = useState(false),
    [discard, confirm] = useState(false);
  const fields = {
    brand: "Brand",
    reason: "Delivery issue",
    language: "Customer language",
    payment: "Payment",
    priority: "Priority",
  };
  const options: Record<string, string[]> = {
    ...choices,
    payment: ["COD", "PREPAID"],
    priority: ["normal", "high"],
  };
  function cancel() {
    if (!pending.current) {
      if (dirty) confirm(true);
      else close();
    }
  }
  return (
    <Dialog title="New case" close={cancel}>
      {error ? (
        <Failure message={error} retry={refresh} />
      ) : !options.brand.length ? (
        <Skeleton />
      ) : (
        <form
          className="fields intake"
          onChange={() => {
            edit(true);
            confirm(false);
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending.current || discard) return;
            pending.current = true;
            setBusy(true);
            fail("");
            try {
              const input = Object.fromEntries(new FormData(e.currentTarget));
              const key = JSON.stringify(input);
              if (attempt.current.key !== key)
                attempt.current = {
                  key,
                  id: crypto.getRandomValues(new Uint32Array(4)).join("-"),
                };
              const result = await api<Detail>("/events/ndr", {
                ...input,
                awb: String(input.awb).toUpperCase(),
                source_id: attempt.current.id,
              });
              invalidate();
              done(result.awb);
            } catch (e) {
              fail(problem(e));
            } finally {
              pending.current = false;
              setBusy(false);
            }
          }}
        >
          <label>
            Shipment AWB <Check aria-hidden className="valid-awb" />
            <input
              name="awb"
              onBlur={(e) => {
                e.currentTarget.value = e.currentTarget.value.toUpperCase();
              }}
              autoComplete="off"
              required
              pattern="[A-Za-z0-9]{6,40}"
              title="6 to 40 letters or digits"
              placeholder="6–40 letters or digits"
              disabled={busy}
            />
          </label>
          {Object.entries(fields).map(([name, label]) => (
            <label key={name}>
              {label}
              <select required name={name} disabled={busy}>
                {options[name].map((v) => (
                  <option value={v} key={v}>
                    {name === "priority" ? human(v) : v}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <p>Creates a case and opens a customer conversation.</p>
          {failure && <Failure message={failure} />}
          {discard ? (
            <div className="flex-between">
              <button
                className="btn"
                type="button"
                onClick={() => confirm(false)}
              >
                Keep editing
              </button>
              <button type="button" className="btn danger" onClick={close}>
                Discard case
              </button>
            </div>
          ) : (
            <Action busy={busy} className="primary">
              Create case
              <ArrowRight />
            </Action>
          )}
        </form>
      )}
    </Dialog>
  );
}
