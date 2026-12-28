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
          fill="var(--verified)"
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
      data={Object.entries(values)
        .sort((a, b) => b[1] - a[1])
        .map(([name, Reports]) => ({ name, Reports }))}
      xDataKey="name"
      margin={{ top: 6, bottom: 6, right: 5, left: 5 }}
    >
      <Bar dataKey="Reports" fill="var(--verified)" />
      <ChartTooltip />
    </BarChart>
  );
}
export function Outcomes({
  total,
  rescued,
}: {
  total: number;
  rescued: number;
}) {
  if (!total) return null;
  const outcomes = [
    { name: "Reattempt set", value: rescued },
    { name: "Other eligible", value: total - rescued },
  ].filter((x) => x.value > 0);
  return (
    <section className="paper outcomes">
      <h2>Recovery outcomes</h2>
      <SankeyChart
        className="outcome-flow"
        data={{
          nodes: [
            { name: "Eligible" },
            ...outcomes.map(({ name }) => ({ name })),
          ],
          links: outcomes.map(({ value }, i) => ({
            source: 0,
            target: i + 1,
            value,
          })),
        }}
      >
        <SankeyLink
          getNodeColor={(_, i) => ["#739b88", "#73b53e", "#d29458"][i]}
        />
        <SankeyNode
          showLabels={false}
          getNodeColor={(_, i) => ["#739b88", "#73b53e", "#d29458"][i]}
        />
      </SankeyChart>
      <div className="flex-between">
        <strong>{total} eligible</strong>
        <div>
          {outcomes.map((x) => (
            <p key={x.name}>
              {x.value} · {x.name}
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
