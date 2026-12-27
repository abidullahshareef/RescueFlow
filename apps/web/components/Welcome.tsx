"use client";
import Link from "next/link";
import { useState } from "react";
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
  return (
    <main className="welcome">
      <header className="flex-between">
        <span className="word">
          <Mark />
          RescueFlow
        </span>
        <div className="welcome-actions">
          <ThemeSwitch />
          <Link className="btn" href={signed ? "/dashboard" : "/login"}>
            {signed ? "Dashboard" : "Sign in"}
            <ArrowUpRight />
          </Link>
        </div>
      </header>
      <div className="journey">
        <div className="intro">
          <p className="eyebrow">
            <Route /> Delivery recovery
          </p>
          <h1>
            Give every parcel
            <br />a second chance.
          </h1>
          <p>
            See why deliveries failed, talk to customers and schedule the next
            attempt from one recovery desk.
          </p>
          <div className="welcome-actions">
            <Link
              className="btn primary"
              href={signed ? "/dashboard" : "/login?create=1"}
            >
              {signed ? "Open dashboard" : "Create account"}
              <ArrowRight />
            </Link>
            <Link className="btn" href="/live">
              View live feed
              <ArrowUpRight />
            </Link>
          </div>
        </div>
        <section
          className="route-map"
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
                {i === step && (
                  <path
                    d="M-9 -5L0 -10L9 -5V6L0 11L-9 6ZM-9 -5L0 0L9 -5M0 0V11"
                    fill="none"
                    stroke="#142f26"
                    strokeWidth="2"
                  />
                )}
              </g>
            ))}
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
          <div className="stepper">
            {steps.map((item, i) => (
              <button
                key={i}
                onClick={() => set(i)}
                aria-pressed={step === i}
                aria-label={item.title}
              >
                0{i + 1}
              </button>
            ))}
            <button onClick={() => set((step + 1) % 3)}>
              {step === 2 ? "Replay" : "Next step"}
              <ArrowRight />
            </button>
          </div>
        </section>
      </div>
      <footer>
        <MapPin /> Dellivery sandbox · Synthetic shipment data
      </footer>
    </main>
  );
}
