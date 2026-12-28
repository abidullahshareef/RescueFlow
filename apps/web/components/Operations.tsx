"use client";
import { BreakdownChart, Outcomes, HeartTrace } from "./Visuals";
import { Glow } from "./Effects";
import ParticleButton from "./ui/particle-button";
import HoldButton from "./ui/hold-button";
import { Pill, CopyId, Roll } from "./Craft";
import { useState, useEffect } from "react";
import { ArrowUpRight, Check, Clock, Save, Search } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import Link from "next/link";
import {
  Action,
  api,
  BrandIcon,
  Dialog,
  Empty,
  Failure,
  human,
  problem,
  Skeleton,
  stamp,
  Status,
  time,
  useApp,
  useData,
} from "./ui";
import type { Audit, Brand, Monitor, Overview } from "./types";
import { Chart, OverviewControls, rate, Stats } from "./Desk";
function Heading({
  name,
  children,
}: {
  name: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="title-row">
      <div>
        <p className="eyebrow">
          Operations &nbsp; / &nbsp; {stamp(new Date().toISOString())}
        </p>
        <h1>{name}</h1>
      </div>
      {children}
    </div>
  );
}
function Events({ items }: { items: Audit[] }) {
  return items.length ? (
    <ol className="events">
      {items.map((item) => (
        <li key={item.id}>
          <time>
            {stamp(item.at).slice(0, 6)} · {time(item.at)}
          </time>
          <div>
            <strong>{item.title}</strong>
            <p>{item.detail}</p>
          </div>
          <span className="actor">
            {item.actor}
            <CopyId value={String(item.id)} />
          </span>
          {item.awb && (
            <Link
              href={"/shipments/" + encodeURIComponent(item.awb)}
              className="mono"
            >
              {item.awb} <ArrowUpRight />
            </Link>
          )}
        </li>
      ))}
    </ol>
  ) : (
    <Empty title="No matching events" />
  );
}
export function Feed({ recent = false }: { recent?: boolean }) {
  const { data, error, refresh } = useData<Audit[]>("/audit");
  const [term, set] = useState(""),
    [page, go] = useState(0);
  const [kind, pick] = useState(0);
  const filtered = data
    ?.filter(
      (a) =>
        [
          true,
          /agent/i.test(a.actor),
          !/agent|system/i.test(a.actor),
          /policy|brand/i.test(a.title),
          /intake|created|received/i.test(a.title),
        ][kind],
    )
    .filter((a) =>
      [a.actor, a.title, a.awb, a.detail, a.id, stamp(a.at)]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    );
  return (
    <section className="block">
      {recent ? (
        <div className="flex-between">
          <h2>Recent activity</h2>
          <Link href="/audit">
            Audit log <ArrowUpRight />
          </Link>
        </div>
      ) : (
        <>
          <div className="tabs">
            {[
              "All",
              "Agent decisions",
              "Operator actions",
              "Policy updates",
              "Intake",
            ].map((v, i) => (
              <button
                key={i}
                aria-pressed={kind === i}
                onClick={() => {
                  pick(i);
                  go(0);
                }}
              >
                {kind === i && <Pill id="audit" />}
                {v}
              </button>
            ))}
          </div>
          <label className="searchbox">
            <Search />
            <input
              value={term}
              aria-label="Filter events"
              onChange={(e) => {
                set(e.target.value);
                go(0);
              }}
              placeholder="Search actor, shipment or event"
            />
          </label>
          <p className="muted">
            Latest {data?.length ?? "…"} events · Indian Standard Time
          </p>
        </>
      )}
      {error && <Failure message={error} retry={refresh} />}
      {filtered ? (
        <>
          <Events
            items={
              recent
                ? filtered.slice(0, 5)
                : filtered.slice(page * 20, page * 20 + 20)
            }
          />
          {!recent && filtered.length > 20 && (
            <div className="flex-between pager">
              <button
                className="btn"
                disabled={!page}
                onClick={() => go(page - 1)}
              >
                Previous
              </button>
              {page + 1} / {Math.ceil(filtered.length / 20)}
              <button
                className="btn"
                disabled={(page + 1) * 20 >= filtered.length}
                onClick={() => go(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        !error && <Skeleton />
      )}
    </section>
  );
}
export function AuditLog() {
  return (
    <>
      <Heading name="Audit log" />
      <Feed />
    </>
  );
}
function Heart({ at }: { at: string | null }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const age = at
    ? Math.max(0, Math.floor((now - Date.parse(at)) / 1000))
    : Infinity;
  return (
    <div
      className="heart"
      style={{ color: age < 60 ? "var(--verified)" : "var(--attention)" }}
    >
      {at && <HeartTrace now={now} age={age} />}
      {at ? "Last seen " + age + "s ago" : "Waiting for heartbeat"}
    </div>
  );
}
export function Agents() {
  const { data: d, error, refresh } = useData<Monitor>("/agents", 15000);
  return (
    <>
      <Heading name="Agent monitor">
        <button className="btn" onClick={refresh}>
          Refresh
        </button>
      </Heading>
      {error && <Failure message={error} retry={refresh} />}
      {d ? (
        <>
          <section className="paper block monitor">
            <h2>Worker heartbeat</h2>
            <Heart at={d.worker_at} />
            <p>
              <Clock />{" "}
              {d.worker_at
                ? stamp(d.worker_at) + " · " + time(d.worker_at) + " IST"
                : "No heartbeat recorded"}
            </p>
            <strong>
              {d.worker_at && Date.now() - Date.parse(d.worker_at) < 60000
                ? "Seen in the last minute"
                : "Check worker availability"}
            </strong>
          </section>
          <section className="block">
            <h2>Conversation states</h2>
            <div className="states">
              {Object.entries(d.states).map(([k, v]) => (
                <Glow key={k} className="state-card">
                  <Link href={"/shipments?state=" + k}>
                    <Status value={k} />
                    <strong>
                      <Roll value={v} />
                    </strong>
                    <ArrowUpRight />
                  </Link>
                </Glow>
              ))}
            </div>
          </section>
          <section className="block">
            <h2>Carrier operations</h2>
            {d.operations.length ? (
              <ol className="events">
                {d.operations.map((op) => (
                  <li key={op.id}>
                    <time>
                      {stamp(op.at).slice(0, 6)} · {time(op.at)}
                    </time>
                    <div>
                      <strong>{human(op.kind)}</strong>
                      <p>{op.detail}</p>
                      <small className="mono">{op.id}</small>
                    </div>
                    <Status value={op.status} />
                    <Link
                      className="mono"
                      href={"/shipments/" + encodeURIComponent(op.awb)}
                    >
                      {op.awb}
                      <ArrowUpRight />
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty title="No operations recorded" />
            )}
          </section>
          <section className="block">
            <h2>Agent decisions</h2>
            <Events items={d.runs} />
          </section>
        </>
      ) : (
        !error && <Skeleton />
      )}
    </>
  );
}
function Breakdown({
  name,
  values,
}: {
  name: string;
  values: Record<string, number>;
}) {
  const total = Object.values(values).reduce((a, b) => a + b, 0);
  return (
    <section>
      <h2>{name}</h2>
      {total > 0 && <BreakdownChart values={values} />}
      {total ? (
        Object.entries(values)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => (
            <div className="breakdown" key={k}>
              <div className="flex-between">
                <span>{k}</span>
                <span className="mono">
                  {v} · {rate(v, total)}
                </span>
              </div>
              <span className="track">
                <i key={v} style={{ width: (v / (total || 1)) * 100 + "%" }} />
              </span>
            </div>
          ))
      ) : (
        <Empty title="No data" />
      )}
    </section>
  );
}
export function Analytics() {
  const [cost, price] = useState(100),
    [share, percent] = useState(50);
  const [brand, setBrand] = useState(""),
    [hours, setHours] = useState("24");
  const {
    data: o,
    error,
    refresh,
  } = useData<Overview>(
    "/overview?hours=" + hours + "&brand=" + encodeURIComponent(brand),
    60000,
  );
  return (
    <>
      <Heading name="Recovery analytics">
        <OverviewControls {...{ brand, setBrand, hours, setHours }} />
      </Heading>
      {error && <Failure message={error} retry={refresh} />}
      {o ? (
        <>
          <section className="paper report">
            <Chart o={o} />
          </section>
          <p className="muted">
            Through {stamp(o.as_of)}, {time(o.as_of)} IST · Each eligible case
            counts once. A scheduled reattempt does not confirm delivery.
          </p>
          <Stats o={o} />
          <Outcomes o={o} />
          <div className="two-col block">
            <Breakdown name="Failure reasons" values={o.reasons} />
            <Breakdown name="Languages" values={o.languages} />
          </div>
          <section className="block">
            <h2>Brand performance</h2>
            <table>
              <thead>
                <tr>
                  <th>Brand</th>
                  <th>Cases</th>
                  <th>Rescued</th>
                  <th>Rate</th>
                </tr>
              </thead>
              <tbody>
                {o.brands.map((b) => (
                  <tr key={b.name}>
                    <td>
                      <span className="brand-cell">
                        <BrandIcon name={b.name} />
                        <Link
                          href={
                            "/shipments?brand=" + encodeURIComponent(b.name)
                          }
                        >
                          {b.name} <ArrowUpRight />
                        </Link>
                      </span>
                    </td>
                    <td>{b.total}</td>
                    <td>{b.rescued}</td>
                    <td>
                      {rate(b.rescued, b.total)}
                      <span className="track">
                        <i
                          style={{
                            width: (b.rescued / (b.total || 1)) * 100 + "%",
                          }}
                        />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="block">
            <h2>Modelled return savings</h2>
            <p>
              Scenario only. Confirmed reattempts do not guarantee delivery.
            </p>
            <div className="model">
              <label>
                Return cost (₹)
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={cost}
                  onChange={(e) =>
                    price(Math.min(100000, Math.max(0, Number(e.target.value))))
                  }
                />
              </label>
              <label>
                Assumed returns avoided · {share}%
                <input
                  type="range"
                  value={share}
                  onChange={(e) => percent(Number(e.target.value))}
                />
              </label>
              <output>
                Estimated savings
                <br />₹
                <Roll value={Math.round((cost * share * o.rescued) / 100)} />
              </output>
            </div>{" "}
          </section>
        </>
      ) : (
        !error && <Skeleton />
      )}
    </>
  );
}
const valid = z.object({
  tone: z.enum(["formal", "friendly", "concise"]),
  languages: z.array(z.string()).min(1),
  actions: z.array(z.string()),
  reminder: z.boolean(),
});
function Editor({ brand, done }: { brand: Brand; done: (b: Brand) => void }) {
  const { user, toast, invalidate } = useApp();
  const [error, err] = useState(""),
    [confirm, ask] = useState(false),
    [busy, set] = useState(false);
  const {
    register,
    getValues,
    reset,
    formState: { isDirty, defaultValues },
  } = useForm<Brand>({ defaultValues: brand });
  const readOnly = user?.role !== "admin";
  // Never silently rebase an unsaved draft onto someone else's revision.
  const revision = defaultValues?.version ?? brand.version;
  const conflict = isDirty && brand.version > revision;
  useEffect(() => {
    if (!isDirty && brand.version > revision) reset(brand);
    if (conflict) ask(false);
  }, [brand, isDirty, revision, reset, conflict]);
  useEffect(() => {
    if (!isDirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [isDirty]);
  async function save() {
    set(true);
    err("");
    try {
      const policy = valid.parse(getValues());
      const b = await api<Brand>(
        "/brands/" + encodeURIComponent(brand.name),
        { ...brand, ...policy, version: revision },
        "PUT",
      );
      reset(b);
      invalidate();
      toast("Policy saved for " + brand.name);
      done(b);
    } catch (e) {
      err(
        e instanceof z.ZodError
          ? "Choose at least one language and a valid tone."
          : problem(e),
      );
    } finally {
      set(false);
      ask(false);
    }
  }
  return (
    <div className="policy" data-unsaved={isDirty || undefined}>
      <div className="brand-cell">
        <BrandIcon name={brand.name} />
        <h2>{brand.name}</h2>
      </div>
      <p className="muted">
        Policy revision {revision}
        {readOnly ? " · Only administrators can edit policies." : ""}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(true);
        }}
      >
        <fieldset disabled={readOnly || busy}>
          <label>
            Tone
            <select {...register("tone")}>
              <option value="formal">Formal</option>
              <option value="friendly">Friendly</option>
              <option value="concise">Concise</option>
            </select>
          </label>
          {(["languages", "actions"] as const).map((k) => (
            <fieldset key={k}>
              <legend>
                {k === "languages" ? "Enabled languages" : "Permitted actions"}
              </legend>
              {(k === "languages"
                ? ["English", "Hindi", "Hinglish", "Tamil"]
                : ["reattempt", "address_update", "prepaid", "rto"]
              ).map((v) => (
                <label key={v}>
                  <input type="checkbox" value={v} {...register(k)} />
                  {k === "languages"
                    ? v
                    : v === "rto"
                      ? "Return to origin"
                      : human(v)}
                </label>
              ))}
            </fieldset>
          ))}
          <label>
            <input type="checkbox" {...register("reminder")} />
            Allow one unanswered-message reminder
          </label>
          <p className="muted">
            Stop requests always take precedence over brand settings.
          </p>
          {conflict && (
            <Failure message="Someone saved a newer policy. Your edits are still here. Discard edits to load the latest version." />
          )}
          {error && <Failure message={error} />}
          {!readOnly && (
            <div className="controls policy-save">
              {isDirty && <b>Unsaved changes</b>}
              <ParticleButton
                type="submit"
                className="btn primary"
                icon={<Save />}
                disabled={!isDirty || conflict || busy}
                status={busy ? "pending" : "idle"}
              >
                Save policy
              </ParticleButton>
              <HoldButton
                holdDuration={1200}
                type="button"
                className="btn"
                aria-label="Discard edits"
                aria-description="Hold for 1.2 seconds to discard your edits."
                completeLabel="Discarded"
                disabled={!isDirty || busy}
                onHoldComplete={() => {
                  reset(brand);
                  err("");
                }}
              >
                Hold to discard edits
              </HoldButton>
            </div>
          )}
        </fieldset>
      </form>
      {confirm && (
        <Dialog
          title="Apply policy changes?"
          close={() => {
            if (!busy) ask(false);
          }}
        >
          <p>
            This will change which actions and languages are available to{" "}
            {brand.name} customers.
          </p>
          <div className="controls">
            <button className="btn" disabled={busy} onClick={() => ask(false)}>
              Cancel
            </button>
            <Action
              className="primary"
              disabled={conflict}
              busy={busy}
              onClick={save}
            >
              Apply changes
            </Action>
          </div>
        </Dialog>
      )}
    </div>
  );
}
export function Settings() {
  const { data, error, refresh } = useData<Brand[]>("/brands");
  return (
    <>
      <Heading name="Brand settings" />
      {error && <Failure message={error} retry={refresh} />}
      {data?.length ? (
        data.map((b, i) => (
          <Glow key={b.name} className="policy-card">
            <details className="paper policy-group" open={i === 0}>
              <summary>{b.name}</summary>
              <Editor brand={b} done={() => refresh()} />
            </details>
          </Glow>
        ))
      ) : data ? (
        <Empty title="No brands configured" />
      ) : (
        !error && <Skeleton />
      )}
    </>
  );
}
