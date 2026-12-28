"use client";
import SplitText from "./ui/SplitText";
import Magnet from "./ui/Magnet";
import { BorderBeam } from "./ui/border-beam";
import { Backdrop, Tabs } from "./Effects";
import Link from "next/link";
import { Courier, Pill, Story } from "./Craft";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  PackageX,
  MessagesSquare,
  Truck,
  ArrowUpRight,
  MapPin,
  PackageCheck,
  Route,
} from "lucide-react";
import { Mark, ThemeSwitch } from "./ui";
const steps = [
  {
    title: "Missed delivery",
    text: "The courier couldn’t reach the recipient. The shipment moves into the recovery queue.",
    icon: PackageX,
    tag: "Attempt 01",
  },
  {
    title: "Customer reply",
    text: "The recipient confirms the address and asks for a new delivery window.",
    icon: MessagesSquare,
    tag: "Tomorrow · 2–5 pm",
  },
  {
    title: "Reattempt booked",
    text: "The carrier confirms a second attempt. Final delivery is tracked separately.",
    icon: PackageCheck,
    tag: "Attempt 02",
  },
];
export default function Welcome({ signed }: { signed: boolean }) {
  const [step, set] = useState(0),
    s = steps[step],
    Icon = s.icon;
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (paused || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    const id = setTimeout(() => set((n) => (n + 1) % 3), 6500);
    return () => clearTimeout(id);
  }, [paused, step]);
  return (
    <main className="welcome">
      <header className="flex-between">
        <span className="word">
          <Mark />
          RescueFlow
        </span>
        <nav className="jump">
          <a href="#workflow">Workflow</a>
          <a href="#languages">Multilingual AI</a>
          <Link href="/live">Live feed</Link>
        </nav>
        <div className="welcome-actions">
          <ThemeSwitch />
          <Link className="btn" href={signed ? "/dashboard" : "/login"}>
            {signed ? "Dashboard" : "Sign in"}
            <ArrowUpRight />
          </Link>
        </div>
      </header>
      <div className="journey">
        <Backdrop />
        <div className="intro">
          <p className="eyebrow">
            <Route /> Delivery recovery
          </p>
          <SplitText
            tag="h1"
            text="Give every parcel a second chance."
            splitType="words"
            delay={65}
            duration={0.72}
            textAlign="left"
            trigger="load"
          />
          <p>
            See why deliveries failed, talk to customers and schedule the next
            attempt from one recovery desk.
          </p>
          <div className="welcome-actions">
            <Magnet padding={100} tilt={6} exclusive>
              <Link
                className="btn primary"
                href={signed ? "/dashboard" : "/login?create=1"}
              >
                {signed ? "Open dashboard" : "Create account"}
                <ArrowRight />
              </Link>
            </Magnet>
            <Link className="btn" href="/live">
              <i className="pulse" /> View live feed
              <ArrowUpRight />
            </Link>
          </div>
        </div>
        <section
          className="route-map"
          onMouseEnter={() => pause(true)}
          onMouseLeave={() => pause(false)}
          onFocus={() => pause(true)}
          onBlur={() => pause(false)}
          aria-label="Interactive shipment example"
        >
          <div className="flex-between">
            <span>
              <Truck /> Example shipment
            </span>
            <code>RF 0248</code>
          </div>
          <svg viewBox="0 0 520 292" className="map-art" aria-hidden="true">
            <defs>
              <pattern
                id="blocks"
                width="105"
                height="78"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-16)"
              >
                <rect
                  x="4"
                  y="4"
                  width="97"
                  height="70"
                  fill="#23483c"
                  rx="9"
                />
                <path d="M54 4V74M4 39H54" stroke="#17392f" strokeWidth="4" />
              </pattern>
            </defs>
            <rect width="520" height="292" fill="url(#blocks)" />
            <path
              d="M-22 242 Q165 125 253 208 T548 154"
              stroke="#35685f"
              strokeWidth="26"
              fill="none"
            />
            <path
              d="M58 206 L146 181 Q157 178 154 165 L140 115 Q136 102 150 98 L254 68 L292 197 Q295 207 306 204 L454 160"
              stroke="#91ae99"
              strokeDasharray="5 7"
              strokeWidth="3"
              fill="none"
            />
            <path
              id="drive"
              d="M58 206 L146 181 Q157 178 154 165 L140 115 Q136 102 150 98 L254 68 L292 197 Q295 207 306 204 L454 160"
              fill="none"
              stroke="#c5fa72"
              strokeWidth="5"
              strokeLinecap="round"
              pathLength="1"
              className="drive"
            />
            {[
              [58, 206],
              [254, 68],
              [454, 160],
            ].map(([x, y], i) => (
              <g key={i} transform={"translate(" + x + " " + y + ")"}>
                <circle
                  r={i === step ? 23 : 10}
                  fill="#c5fa72"
                  stroke="#102c24"
                  strokeWidth="4"
                />
              </g>
            ))}
            <Courier step={step} />
          </svg>
          <div className="route-status" key={step} aria-live="polite">
            <div className="flex-between">
              <span>
                <Icon /> {s.title}
              </span>
              <small>{s.tag}</small>
            </div>
            <p>{s.text}</p>
          </div>
          <BorderBeam
            size={165}
            duration={8}
            colorFrom="#cdf977"
            colorTo="#6edbbb"
          />
          <div className="stepper">
            <Tabs
              names={["01", "02", "03"]}
              value={step}
              onChange={set}
              label="Shipment stage"
            />
            <button onClick={() => set((step + 1) % 3)}>
              {step === 2 ? "Replay" : "Next step"}
              <ArrowRight />
            </button>
          </div>
          <div
            key={step}
            className="autobar"
            style={{ animationPlayState: paused ? "paused" : "running" }}
          />
        </section>
      </div>
      <Story signed={signed} />
      <footer>
        <span>
          <MapPin /> Dellivery sandbox · Synthetic shipment data
        </span>
        <Link
          className="btn magnet"
          href={signed ? "/dashboard" : "/login?create=1"}
        >
          {signed ? "Open recovery desk" : "Start a recovery"}
          <ArrowUpRight />
        </Link>
      </footer>
    </main>
  );
}
