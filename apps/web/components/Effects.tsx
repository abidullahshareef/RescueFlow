"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import SmoothTab from "./ui/smooth-tab";
import SpotlightCard from "./ui/SpotlightCard";
import { AnimatedBeam } from "./ui/animated-beam";
import { AnimatedList } from "./ui/animated-list";
import { PackageX, Cpu, MessageCircle, Truck } from "lucide-react";
const Grainient = dynamic(() => import("./ui/Grainient"), { ssr: false });
const MapLayer = dynamic(
  () => import("./ui/dotted-map").then((x) => x.DottedMap),
  { ssr: false },
);
const colors = ["#203e33", "#a3d65a", "#30644d", "#141f22"];
export function Backdrop() {
  const reduced = useReducedMotion();
  const [mounted, mount] = useState(false);
  useEffect(() => mount(true), []);
  return (
    <div aria-hidden className="shader">
      {mounted && !reduced && (
        <Grainient
          colors={colors}
          dpr={1}
          speed={0.24}
          grainAmount={0.18}
          interactive={false}
        />
      )}
    </div>
  );
}
export function MapDots() {
  return (
    <div className="dots-layer" aria-hidden>
      <MapLayer
        width={260}
        height={290}
        dotRadius={1.45}
        mapSamples={5000}
        dotColor="currentColor"
        markerColor="#c5fa72"
        markers={[
          { lat: 28.61, lng: 77.21, pulse: true, size: 4 },
          { lat: 12.97, lng: 77.59, size: 3, pulse: true },
          { lat: 17.39, lng: 78.49, size: 3, pulse: true },
          { lat: 19, lng: 72.88, size: 3, pulse: true },
        ]}
      />
    </div>
  );
}
export function Glow({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  return (
    <SpotlightCard
      className={className}
      style={
        {
          "--spotlight-card-surface": "var(--surface)",
          "--spotlight-card-shadow": "var(--shadow)",
          "--spotlight-card-border": "var(--divider)",
        } as React.CSSProperties
      }
      proximity={80}
      borderGlow={0.6}
      flare
      grain={0.15}
      ambient
      spotlightColor="rgba(175,228,99,.32)"
    >
      {children}
    </SpotlightCard>
  );
}
export function Tabs({
  names,
  label,
  value,
  onChange,
}: {
  names: string[];
  label: string;
  value: number;
  onChange: (i: number) => void;
}) {
  return (
    <SmoothTab
      className="rf-tabs"
      label={label}
      activeColor="bg-lime-300"
      activeTextColor="text-zinc-950"
      items={names.map((title, i) => ({ id: String(i), title }))}
      value={String(value)}
      onValueChange={(id) => onChange(Number(id))}
    />
  );
}
export function Flow({ stopped }: { stopped: boolean }) {
  const box = useRef<HTMLDivElement>(null),
    a = useRef<HTMLDivElement>(null),
    b = useRef<HTMLDivElement>(null),
    c = useRef<HTMLDivElement>(null),
    d = useRef<HTMLDivElement>(null);
  const refs = [a, b, c, d];
  return (
    <div ref={box} className="diagram">
      {[PackageX, Cpu, MessageCircle, Truck].map((I, i) => (
        <div key={i}>
          <div ref={refs[i]}>
            <I />
          </div>
          {
            [
              "Inbound NDR",
              "Policy engine",
              stopped ? "STOP" : "Customer consent",
              stopped ? "Blocked" : "Carrier ledger",
            ][i]
          }
        </div>
      ))}
      {refs.slice(1, stopped ? 3 : 4).map((r, i) => (
        <AnimatedBeam
          key={i}
          containerRef={box}
          fromRef={refs[i]}
          toRef={r}
          gradientStartColor="#87b941"
          gradientStopColor="#1b906e"
          duration={3}
          delay={i * 0.7}
        />
      ))}
    </div>
  );
}
export function Stream() {
  const [rows, set] = useState<
    { awb: string; brand: string; attempt_no: number }[]
  >([]);
  const [error, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    async function refresh() {
      try {
        const res = await fetch("/live/feed", {
          cache: "no-store",
          signal: ctrl.signal,
        });
        if (!res.ok) throw Error();
        const json = await res.json();
        set(json.rows.slice(0, 3).reverse());
        fail(!json.rows.length);
      } catch {
        if (!ctrl.signal.aborted) fail(true);
      }
    }
    refresh();
    const t = setInterval(refresh, 30000);
    return () => {
      clearInterval(t);
      ctrl.abort();
    };
  }, []);
  return (
    <div className="stream">
      {error ? (
        "No recent reports available"
      ) : !rows.length ? (
        "Loading recent reports…"
      ) : (
        <AnimatedList delay={650}>
          {rows.map((row) => (
            <div key={row.awb} className="stream-row">
              <Truck />
              <div>
                {row.brand}
                <code>{row.awb}</code>
              </div>
              <span>Attempt {row.attempt_no}</span>
            </div>
          ))}
        </AnimatedList>
      )}
    </div>
  );
}
