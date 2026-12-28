"use client";
import { useId } from "react";
import AreaChart, { Area } from "./charts/area-chart";
import Grid from "./charts/grid";
import { ChartTooltip } from "./charts/tooltip";
export function Intake({
  data,
  mini = false,
}: {
  data: { at: string; total: number; rescued: number }[];
  mini?: boolean;
}) {
  const id = "hatch" + useId().replace(/[^a-zA-Z0-9]/g, "");
  if (data.length < 2) return null;
  return (
    <div className="rf-plot" style={{ height: mini ? 135 : 190 }}>
      <AreaChart
        style={{ height: "100%", aspectRatio: "auto" }}
        data={data.map((x) => ({
          date: new Date(x.at),
          Intake: x.total,
          Reattempts: x.rescued,
        }))}
        margin={{ top: 8, left: 5, bottom: 4, right: 5 }}
      >
        <defs>
          <pattern
            id={id}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(40)"
          >
            <path
              d="M0 0V6"
              stroke="var(--muted)"
              opacity=".45"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <Grid />
        <Area
          dataKey="Intake"
          fill={"url(#" + id + ")"}
          stroke="var(--muted)"
        />
        <Area
          dataKey="Reattempts"
          fill="var(--chart-confirmed)"
          stroke="var(--verified)"
        />
        <ChartTooltip />
      </AreaChart>
    </div>
  );
}
import BarChart from "./charts/bar-chart";
import Bar from "./charts/bar";
import SankeyChart from "./charts/sankey/sankey-chart";
import SankeyNode from "./charts/sankey/sankey-node";
import SankeyLink from "./charts/sankey/sankey-link";
import LiveLineChart from "./charts/live-line-chart";
import LiveLine from "./charts/live-line";
import { useState, useEffect } from "react";
export function BreakdownChart({ values }: { values: Record<string, number> }) {
  return (
    <BarChart
      className="rf-bar"
      orientation="horizontal"
      data={Object.entries(values)
        .sort((a, b) => b[1] - a[1])
        .map(([name, Reports]) => ({ name, Reports }))}
      xDataKey="name"
      margin={{ top: 6, bottom: 6, right: 5, left: 5 }}
    >
      <Bar dataKey="Reports" fill="var(--chart-confirmed)" />
      <ChartTooltip />
    </BarChart>
  );
}
const colors: Record<string, string> = {
  "Reattempt set": "var(--chart-confirmed)",
  Review: "var(--attention)",
  "Opted out": "var(--failure)",
  Other: "var(--field-edge)",
};
export function Outcomes({ o }: { o: import("./types").Overview }) {
  const [selected, filter] = useState("");
  const entries = Object.entries(o.language_outcomes ?? {});
  if (!entries.length) return null;
  const scoped = entries.filter(([name]) => !selected || name === selected);
  const rows = scoped.length ? scoped : entries;
  const outcomes = Object.keys(colors)
    .map((name) => ({
      name,
      value: rows.reduce((n, [, v]) => n + (v[name] ?? 0), 0),
    }))
    .filter((x) => x.value);
  const totals = rows.map(([, v]) =>
    Object.values(v).reduce((sum, n) => sum + n, 0),
  );
  const total = totals.reduce((a, b) => a + b, 0);
  const nodes = [
    { name: "Eligible" },
    ...rows.map(([name]) => ({ name })),
    ...outcomes.map(({ name }) => ({ name })),
  ];
  const links = rows.flatMap(([, v], i) => [
    { source: 0, target: i + 1, value: totals[i] },
    ...outcomes.flatMap(({ name }, j) =>
      v[name]
        ? [{ source: i + 1, target: rows.length + 1 + j, value: v[name] }]
        : [],
    ),
  ]);
  const color = (_: unknown, i: number) =>
    colors[nodes[i]?.name] ?? (i ? "#619988" : "#788c81");
  return (
    <section className="paper outcomes">
      <div className="flex-between">
        <h2>Recovery by language</h2>
        <select
          aria-label="Show recovery outcomes for"
          className="btn"
          value={scoped.length ? selected : ""}
          onChange={(e) => filter(e.currentTarget.value)}
        >
          <option value="">All languages</option>
          {entries.map(([name]) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <div className="flow-labels">
        <span>Eligible reports</span>
        <span>Language</span>
        <span>Outcome</span>
      </div>
      <SankeyChart
        key={selected}
        className="outcome-flow"
        data={{ nodes, links }}
        nodeWidth={9}
        nodePadding={18}
        margin={{ left: 6, right: 6, top: 6, bottom: 6 }}
      >
        <SankeyLink getNodeColor={color} />
        <SankeyNode showLabels={false} getNodeColor={color} />
      </SankeyChart>
      <div className="flow-key">
        <strong>{total.toLocaleString("en-IN")}</strong>
        <div>
          {rows.map(([name], i) => (
            <button
              key={name}
              onClick={() => filter(selected === name ? "" : name)}
              aria-pressed={selected === name}
            >
              {name} · {totals[i]}
            </button>
          ))}
        </div>
        <div>
          {outcomes.map(({ name, value }) => (
            <p key={name}>
              <i style={{ background: colors[name] }} />
              {name} · {value}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
export function HeartTrace({ now, age }: { now: number; age: number }) {
  const [points, set] = useState<{ time: number; value: number }[]>([]);
  useEffect(() => {
    if (Number.isFinite(age))
      set((p) => [...p.slice(-30), { time: now / 1000, value: age }]);
  }, [now, age]);
  return (
    <div
      className="heart-trace"
      title="Seconds since the last worker heartbeat"
    >
      {points.length > 1 && (
        <LiveLineChart
          data={points}
          value={age}
          style={{ height: 48 }}
          margin={{ top: 7, bottom: 7, left: 4, right: 6 }}
        >
          <LiveLine dataKey="value" stroke="currentColor" pulse={age < 60} />
        </LiveLineChart>
      )}
    </div>
  );
}
