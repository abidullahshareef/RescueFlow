"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiRoot } from "./ui";
import LiveFeed from "./LiveFeed";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
import type { Role, Shipment, User } from "./types";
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
const openDemo = async () => api<User>("/demo", { role: "admin" });
let boot: Promise<{ demo: boolean; user: User | null }> | undefined;
function Session({
  demo,
  done,
}: {
  demo: boolean;
  done: (user: User) => void;
}) {
  const [error, err] = useState(""),
    [busy, set] = useState("");
  async function login(body: object, role?: Role) {
    set(role || "login");
    err("");
    try {
      const u = await api<User>(role ? "/demo" : "/login", body);
      sessionStorage.removeItem("signed-out");
      done(u);
    } catch (e) {
      err(problem(e));
    } finally {
      set("");
    }
  }
  return (
    <div className="login-screen">
      <header className="flex-between">
        <span className="word">
          <Mark />
          RescueFlow
        </span>
        <ThemeSwitch />
      </header>
      <section className="paper">
        <p className="eyebrow">Delivery operations</p>
        <h1>{demo ? "Demo workspace" : "Sign in"}</h1>
        {demo ? (
          <>
            <p>
              Explore a local workspace with simulated shipments and carrier
              actions.
            </p>
            {(["admin", "operator", "viewer"] as Role[]).map((role) => (
              <Action
                key={role}
                className={role === "admin" ? "primary" : ""}
                disabled={!!busy}
                busy={busy === role}
                onClick={() => login({ role }, role)}
              >
                Continue as {role}
                <ArrowRight />
              </Action>
            ))}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void login(Object.fromEntries(new FormData(e.currentTarget)));
            }}
            className="fields"
          >
            <label>
              Work email
              <input
                required
                name="email"
                type="email"
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <input
                required
                name="password"
                type="password"
                autoComplete="current-password"
              />
            </label>
            <Action busy={!!busy} className="primary">
              Sign in
              <ArrowRight />
            </Action>
          </form>
        )}
        {error && <Failure message={error} />}
      </section>
    </div>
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
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !e.isComposing &&
        !document.querySelector("[role=dialog]") &&
        !(e.target as HTMLElement)?.closest("input,textarea,[contenteditable]")
      ) {
        e.preventDefault();
        open("search");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function link([url, l]: string[]) {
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
            <button className="lookup" onClick={() => open("search")}>
              <Search />
              Search <kbd>⌘ K</kbd>
            </button>
            {user?.demo && <span className="demo">Demo</span>}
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
          <Dialog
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
          </Dialog>
        )
      )}
    </>
  );
}
function Pages({ path }: { path: string }) {
  if (path === "/" || path === "/dashboard") return <Desk />;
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
    boot ??= api<{ demo: boolean; user: User | null }>("/config").then(
      async (c) =>
        c.demo && !c.user && !sessionStorage.getItem("signed-out")
          ? { ...c, user: await openDemo() }
          : c,
    );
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
      sessionStorage.setItem("signed-out", "1");
      setSession((s) => s && { ...s, user: null });
    } catch (e) {
      toast(problem(e), true);
    }
  }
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
            done={(u) => setSession({ ...session, user: u })}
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
