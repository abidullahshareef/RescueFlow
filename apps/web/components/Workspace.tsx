"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRoot } from "./ui";
import LiveFeed from "./LiveFeed";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Command } from "cmdk";
import { Toast } from "radix-ui";
import {
  ArrowRight,
  Check,
  Ellipsis,
  Inbox as InboxIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings2,
  X,
  TriangleAlert,
} from "lucide-react";
import {
  Action,
  api,
  AppContext,
  BrandIcon,
  Connecting,
  Dialog,
  Failure,
  Mark,
  problem,
  Skeleton,
  ThemeSwitch,
  useApp,
  useData,
} from "./ui";
import { AnimatePresence, motion } from "motion/react";
import { Preview, Anchored, Pill } from "./Craft";
import { Mail, Lock, UserRound } from "lucide-react";
import Welcome from "./Welcome";
import {
  Bot,
  ChartColumn,
  ScrollText,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
} from "lucide-react";
import type { Shipment, User } from "./types";
import { Desk, Shipments } from "./Desk";
import { Agents, Analytics, AuditLog, Settings } from "./Operations";
import { Inbox, Customer } from "./Chat";

function leavePolicy() {
  return (
    !document.querySelector("[data-unsaved]") ||
    window.confirm("Discard unsaved policy edits and leave this page?")
  );
}
const links = [
  ["/dashboard", "Overview"],
  ["/shipments", "Shipments"],
  ["/conversations", "Inbox"],
  ["/agents", "Agents"],
  ["/analytics", "Analytics"],
  ["/settings/brands", "Brand settings"],
  ["/audit", "Audit log"],
];
let boot: Promise<{ demo: boolean; user: User | null }> | undefined;
function Session({
  done,
  demo,
}: {
  done: (user: User) => void;
  demo: boolean;
}) {
  const hosted = process.env.NEXT_PUBLIC_RF_BUNDLED === "1";
  const [strength, grade] = useState(0),
    [success, finish] = useState(false);
  const create = useSearchParams().get("create") === "1" && hosted;
  const [show, toggle] = useState(false),
    [busy, set] = useState(false),
    [error, err] = useState("");
  return (
    <main className="login-screen">
      <header className="flex-between">
        <Link href="/" className="word">
          <Mark />
          RescueFlow
        </Link>
        <ThemeSwitch />
      </header>
      <div className="auth-grid">
        <section className="paper">
          <p className="eyebrow">Delivery operations</p>
          {hosted && (
            <nav className="tabs" aria-label="Account access">
              {[false, true].map((v) => (
                <Link
                  key={String(v)}
                  href={v ? "/login?create=1" : "/login"}
                  aria-current={v === create ? "page" : undefined}
                >
                  {v === create && <Pill id="authmode" />}
                  {v ? "Create account" : "Sign in"}
                </Link>
              ))}
            </nav>
          )}
          <h1>{create ? "Create account" : "Sign in"}</h1>
          {hosted && (
            <p>
              Operator access to a shared workspace with synthetic shipments.
            </p>
          )}
          <form
            className="fields"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              set(true);
              err("");
              try {
                const u = await api<User>(
                  hosted
                    ? "/account/" + (create ? "sign-up" : "sign-in")
                    : demo
                      ? "/demo"
                      : "/login",
                  hosted
                    ? { name: "Operator", ...data }
                    : demo
                      ? { role: "operator" }
                      : data,
                );
                finish(true);
                await new Promise((r) => setTimeout(r, 320));
                done(u);
              } catch (e) {
                err(problem(e));
              } finally {
                set(false);
              }
            }}
          >
            <AnimatePresence>
              {create && (
                <motion.label
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                >
                  <UserRound />
                  Full name
                  <input
                    name="name"
                    required
                    maxLength={60}
                    autoComplete="name"
                  />
                </motion.label>
              )}
            </AnimatePresence>
            {(hosted || !demo) && (
              <>
                <label>
                  <Mail />
                  Email address
                  <input
                    required
                    name="email"
                    type="email"
                    autoComplete="username"
                  />
                </label>
                <label>
                  <Lock />
                  Password
                  <input
                    required
                    name="password"
                    onChange={(e) => {
                      const v = e.target.value;
                      grade(
                        v.length < 8
                          ? 0
                          : 1 +
                              Number(v.length >= 12) +
                              Number(/[0-9]/.test(v)) +
                              Number(/[^a-z0-9]/i.test(v)),
                      );
                    }}
                    minLength={8}
                    maxLength={128}
                    type={show ? "text" : "password"}
                    autoComplete={create ? "new-password" : "current-password"}
                    placeholder={create ? "At least 8 characters" : ""}
                  />
                </label>
                {create && (
                  <div className="strength" aria-label="Password strength">
                    {[1, 2, 3, 4].map((i) => (
                      <i key={i} data-on={i <= strength} />
                    ))}
                    <small>
                      {
                        [
                          "8 characters minimum",
                          "Basic",
                          "Fair",
                          "Good",
                          "Strong",
                        ][strength]
                      }
                    </small>
                  </div>
                )}
                <button
                  type="button"
                  className="switcher"
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                  {show ? "Hide" : "Show"} password
                </button>
              </>
            )}
            {error && <Failure message={error} />}
            <Action
              type="submit"
              busy={busy && !success}
              className="primary"
              disabled={success}
            >
              {success ? <Check /> : create ? <UserPlus /> : <LogIn />}
              {create
                ? "Create account"
                : demo && !hosted
                  ? "Open local workspace"
                  : "Sign in"}
            </Action>
          </form>
        </section>
        <Preview />
      </div>
    </main>
  );
}
function Finder({ close }: { close: () => void }) {
  const router = useRouter();
  const [query, set] = useState(""),
    [match, lookup] = useState("");
  useEffect(() => {
    const t = setTimeout(() => lookup(query.trim()), 180);
    return () => clearTimeout(t);
  }, [query]);
  const { data, error } = useData<{ items: Shipment[] }>(
    match ? "/shipments?limit=6&search=" + encodeURIComponent(match) : null,
  );
  function go(path: string) {
    if (!leavePolicy()) return;
    close();
    router.push(path);
  }
  return (
    <Dialog title="Search workspace" close={close}>
      <Command label="Search workspace" shouldFilter={false} loop>
        {match !== query.trim() && <i className="pulse" />}
        <Command.Input
          autoFocus
          placeholder="Search AWB or jump to a page"
          value={query}
          onValueChange={set}
        />
        <Command.List>
          {match === query.trim() &&
            data?.items.map((r) => (
              <Command.Item
                key={r.awb}
                value={r.awb}
                onSelect={() => go("/shipments/" + encodeURIComponent(r.awb))}
              >
                <BrandIcon name={r.brand} />
                {r.brand} <span className="mono">{r.awb}</span>
              </Command.Item>
            ))}
          {links
            .filter(([, name]) =>
              name.toLowerCase().includes(query.trim().toLowerCase()),
            )
            .map(([url, l]) => (
              <Command.Item key={url} onSelect={() => go(url)}>
                {l}
                <ArrowRight />
              </Command.Item>
            ))}
          <Command.Empty>
            {error ||
              (!data || match !== query.trim()
                ? "Searching…"
                : "No matching shipments or pages")}
          </Command.Empty>
        </Command.List>
      </Command>
    </Dialog>
  );
}
function Header({ logout }: { logout: () => void }) {
  const path = usePathname(),
    { user } = useApp();
  const [panel, open] = useState(""),
    [busy, setBusy] = useState(false);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    open("");
    const active = nav.current?.querySelector<HTMLElement>("[aria-current]");
    function position() {
      if (active && nav.current) {
        nav.current.style.setProperty("--start", active.offsetLeft + "px");
        nav.current.style.setProperty("--length", active.offsetWidth + "px");
      }
    }
    position();
    document.fonts.ready.then(position);
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [path]);
  function link([url, l]: string[]) {
    const Icon = [
      LayoutDashboard,
      Layers,
      InboxIcon,
      Bot,
      ChartColumn,
      Settings2,
      ScrollText,
    ][links.findIndex(([href]) => href === url)];
    return (
      <Link
        key={url}
        href={url}
        onClick={() => open("")}
        aria-current={
          path.startsWith(url) || (url === "/dashboard" && path === "/")
            ? "page"
            : undefined
        }
      >
        <Icon />
        {l}
      </Link>
    );
  }
  const active = path.split("/")[1] || "dashboard";
  return (
    <>
      <header className="top">
        <div className="top-inner">
          <Link href="/dashboard" className="word">
            <Mark />
            RescueFlow
          </Link>
          <nav aria-label="Workspace" className="desktop-nav" ref={nav}>
            {links.slice(0, 5).map(link)}
          </nav>
          <div className="tools">
            <button
              aria-label="Search"
              className="lookup"
              onClick={() => open("search")}
            >
              <Search />
              Search
            </button>

            <ThemeSwitch />
            <button
              aria-label="Settings and audit"
              className="icon gear"
              onClick={() => open("settings")}
            >
              <Settings2 />
            </button>
            <button
              className="icon person"
              aria-label="Account and navigation"
              onClick={() => open("menu")}
            >
              <span>
                {user?.name
                  .split(" ")
                  .map((s) => s[0])
                  .join("")
                  .slice(0, 2)}
              </span>
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <nav className="mobile-nav" aria-label="Quick navigation">
        {[LayoutDashboard, Layers, Search, InboxIcon, Ellipsis].map((I, i) => {
          const route = ["dashboard", "shipments", "", "conversations", ""][i],
            body = (
              <>
                <I />
                {["Desk", "Queue", "Search", "Inbox", "More"][i]}
              </>
            );
          return route ? (
            <Link
              key={i}
              aria-current={route === active ? "page" : undefined}
              href={"/" + route}
            >
              {body}
            </Link>
          ) : (
            <button key={i} onClick={() => open(i === 2 ? "search" : "menu")}>
              {body}
            </button>
          );
        })}
      </nav>
      {panel === "search" ? (
        <Finder close={() => open("")} />
      ) : (
        panel && (
          <Anchored
            anchor={panel === "menu" ? ".person" : ".gear"}
            title={panel === "settings" ? "Administration" : "Workspace"}
            close={() => open("")}
          >
            <p>
              {user?.name} · {user?.role}
              {user?.demo ? " · Simulated carrier" : ""}
            </p>
            <nav className="menu-links">
              {links.slice(panel === "settings" ? 5 : 0).map(link)}
            </nav>
            {user && (
              <Action
                busy={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await logout();
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <LogOut />
                Sign out
              </Action>
            )}
          </Anchored>
        )
      )}
    </>
  );
}
function Pages({ path }: { path: string }) {
  if (path === "/" || path === "/login" || path === "/dashboard")
    return <Desk />;
  if (path === "/shipments" || path.startsWith("/shipments/"))
    return <Shipments awb={decodeURIComponent(path.slice(11))} />;
  if (path === "/conversations") return <Inbox />;
  if (path === "/analytics") return <Analytics />;
  if (path === "/agents") return <Agents />;
  if (path === "/settings/brands") return <Settings />;
  if (path === "/audit") return <AuditLog />;
  return (
    <section className="rf-empty">
      <h1>Page not found</h1>
      <Link href="/dashboard">Return to desk</Link>
    </section>
  );
}
export default function Workspace() {
  const router = useRouter();
  // The prerendered catch-all route has no knowledge of the visiting customer URL.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const guard = (event: MouseEvent) => {
      const link = (event.target as Element)?.closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (
        !link ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        link.target ||
        link.pathname === location.pathname
      )
        return;
      if (!leavePolicy()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", guard, true);
    return () => document.removeEventListener("click", guard, true);
  }, []);
  const path = usePathname(),
    customer = path.startsWith("/customer/");
  const [session, setSession] = useState<{
      user: User | null;
      demo: boolean;
    }>(),
    [error, err] = useState(""),
    [revision, bump] = useState(0);
  const [notices, push] = useState<{ id: number; msg: string; bad: boolean }[]>(
      [],
    ),
    counter = useRef(0);
  const user = session?.user ?? null;
  const toast = useCallback((msg: string, bad = false) => {
    const n = { id: ++counter.current, msg, bad };
    push((ns) => [...ns.filter((x) => x.msg !== msg), n].slice(-3));
  }, []);
  const invalidate = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    if (customer) return;
    let live = true;
    boot ??= api<{ demo: boolean; user: User | null }>("/config");
    boot
      .then((c) => {
        if (live) setSession(c);
      })
      .catch((e) => err(problem(e)))
      .finally(() => {
        boot = undefined;
      });
    const expired = () => setSession((old) => old && { ...old, user: null });
    window.addEventListener("expired", expired);
    return () => {
      live = false;
      window.removeEventListener("expired", expired);
    };
  }, [customer]);
  useEffect(() => {
    if (!user || customer) return;
    let stream: EventSource | undefined;
    const sync = () => {
      if (document.hidden) {
        stream?.close();
        stream = undefined;
      } else if (!stream) {
        stream = new EventSource(apiRoot + "/events");
        stream.onmessage = invalidate;
      }
    };
    sync();
    const poll = setInterval(() => {
      if (!document.hidden) invalidate();
    }, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stream?.close();
      clearInterval(poll);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [user, customer, invalidate]);
  async function logout() {
    if (!leavePolicy()) return;
    try {
      await api("/logout", {});
      router.replace("/login");
      setSession((s) => s && { ...s, user: null });
    } catch (e) {
      toast(problem(e), true);
    }
  }
  if (path === "/") return <Welcome signed={!!user} />;
  if (!mounted)
    return (
      <main className="page">
        <Skeleton />
      </main>
    );
  return (
    <AppContext.Provider value={{ user, revision, invalidate, toast }}>
      <Toast.Provider swipeDirection="right">
        {customer ? (
          <Customer
            key={path}
            id={decodeURIComponent(path.slice("/customer/".length))}
          />
        ) : error ? (
          <main className="page">
            {process.env.NEXT_PUBLIC_RF_SANDBOX === "1" && <LiveFeed />}
            <Failure message={error} retry={() => location.reload()} />
          </main>
        ) : !session ? (
          <main className="page">
            <Connecting />
          </main>
        ) : !user ? (
          <Session
            demo={session.demo}
            key={path}
            done={(u) => {
              setSession({ ...session, user: u });
              if (path === "/login") router.replace("/dashboard");
            }}
          />
        ) : (
          <>
            <a className="skip" href="#work">
              Skip navigation
            </a>
            <Header logout={logout} />
            <main className="page" id="work">
              <Pages path={path} />
            </main>
          </>
        )}
        {notices.map((n) => (
          <Toast.Root
            key={n.id}
            className="notice"
            type="background"
            onOpenChange={(o) => {
              if (!o) push((ns) => ns.filter((x) => x.id !== n.id));
            }}
          >
            {n.bad ? <TriangleAlert /> : <Check />}
            <Toast.Title>{n.msg}</Toast.Title>
            <Toast.Close className="icon" aria-label="Dismiss">
              <X />
            </Toast.Close>
          </Toast.Root>
        ))}
        <Toast.Viewport className="toast-list" />
      </Toast.Provider>
    </AppContext.Provider>
  );
}
