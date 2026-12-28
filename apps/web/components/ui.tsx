"use client";
import SwitchButton from "./ui/switch-button";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  Check,
  LoaderCircle,
  Moon,
  Sun,
  X,
  RefreshCw,
} from "lucide-react";
import { Dialog as Modal } from "radix-ui";
import type { User } from "./types";

export const apiRoot =
  process.env.NEXT_PUBLIC_RF_BUNDLED === "1" ? "/pilot/api/v1" : "/api/v1";
export const AppContext = createContext<{
  user: User | null;
  toast: (msg: string, bad?: boolean) => void;
  invalidate: () => void;
  revision: number;
}>({ user: null, toast: () => {}, invalidate: () => {}, revision: 0 });
export function useApp() {
  return useContext(AppContext);
}

// Only the initial read may retry when a sleeping API is starting.
// Never replay a password, one-use invitation or customer action.
async function readSession() {
  for (let i = 0; ; i++) {
    try {
      const response = await fetch(apiRoot + "/config", {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.timeout(30000),
      });
      const waking =
        [502, 503, 504].includes(response.status) ||
        (response.ok &&
          response.headers.get("content-type")?.includes("text/html"));
      if (!waking || i === 3) return response;
      await response.body?.cancel();
    } catch (error) {
      if (
        i === 3 ||
        !(
          error instanceof TypeError ||
          (error instanceof DOMException && error.name === "TimeoutError")
        )
      )
        throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000 * (i + 1)));
  }
}

export function Connecting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 3500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      {slow && (
        <p role="status">
          Connecting to RescueFlow. The first visit after a break can take a
          minute.
        </p>
      )}
      <Skeleton />
    </>
  );
}

export async function api<T>(
  path: string,
  body?: unknown,
  method?: string,
  signal?: AbortSignal,
): Promise<T> {
  const res =
    path === "/config" && !method && body === undefined && !signal
      ? await readSession()
      : await fetch(apiRoot + path, {
          method: method ?? (body !== undefined ? "POST" : "GET"),
          cache: "no-store",
          credentials: "same-origin",
          headers:
            body === undefined ? {} : { "Content-Type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: signal ?? AbortSignal.timeout(30000),
        });
  const result = await res.json().catch(() => null);
  if (!res.ok) {
    if (
      res.status === 401 &&
      !["/login", "/me"].includes(path) &&
      !path.startsWith("/customer/")
    )
      window.dispatchEvent(new Event("expired"));
    throw new Error(
      typeof result?.detail === "string"
        ? result.detail
        : res.status === 422
          ? "Check the supplied information."
          : "Request failed (" + res.status + "). Please retry.",
    );
  }
  if (res.status !== 204 && result === null)
    throw new Error("The server returned an unreadable response.");
  return result;
}

export function useData<T>(path: string | null, interval = 0) {
  const { revision } = useApp();
  const [version, reload] = useState(0);
  const refresh = useCallback(() => reload((v) => v + 1), []);
  const [result, set] = useState<{
    key: string | null;
    data?: T;
    error: string;
    loading: boolean;
  }>({ key: null, error: "", loading: false });
  useEffect(() => {
    if (!path) return;
    let live = true,
      running = false;
    const ctrl = new AbortController();
    const load = async () => {
      if (running) return;
      running = true;
      set((old) =>
        old.key === path
          ? { ...old, loading: true }
          : { key: path, error: "", loading: true },
      );
      try {
        const data = await api<T>(
          path,
          undefined,
          "GET",
          AbortSignal.any([ctrl.signal, AbortSignal.timeout(20000)]),
        );
        if (live) set({ key: path, data, error: "", loading: false });
      } catch (e) {
        if (live)
          set((old) => ({
            ...old,
            error: e instanceof Error ? e.message : "Unable to refresh",
            loading: false,
          }));
      } finally {
        running = false;
      }
    };
    void load();
    const timer = interval
      ? setInterval(() => {
          if (!document.hidden) void load();
        }, interval)
      : undefined;
    return () => {
      live = false;
      ctrl.abort();
      clearInterval(timer);
    };
  }, [path, version, revision, interval]);
  return {
    ...(result.key === path
      ? result
      : { key: path, data: undefined, error: "", loading: !!path }),
    refresh,
  };
}

export function ThemeSwitch() {
  const pendingTheme = useRef<string | null>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const media = matchMedia("(prefers-color-scheme: dark)");
    function update() {
      setDark(root.dataset.theme === "dark");
    }
    function system() {
      if (!document.cookie.includes("rf-theme=")) {
        root.dataset.theme = media.matches ? "dark" : "light";
        update();
      }
    }
    const observer = new MutationObserver(update);
    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    update();
    media.addEventListener("change", system);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", system);
    };
  }, []);
  return (
    <SwitchButton
      theme={dark ? "dark" : "light"}
      showLabel={false}
      type="button"
      className="icon theme-switch"
      title={dark ? "Precision Light" : "Obsidian Dark"}
      aria-label="Dark mode"
      aria-pressed={dark}
      onClick={(e) => {
        e.preventDefault();
        const root = document.documentElement;
        const next =
          (pendingTheme.current ?? root.dataset.theme) === "dark"
            ? "light"
            : "dark";
        pendingTheme.current = next;
        const apply = () => {
          if (pendingTheme.current !== next) return;
          pendingTheme.current = null;
          root.dataset.theme = next;
          setDark(next === "dark");
          document.cookie =
            "rf-theme=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax";
        };
        if (
          !document.startViewTransition ||
          matchMedia(
            "(prefers-reduced-motion: reduce), (forced-colors: active)",
          ).matches
        )
          return apply();
        const rect = e.currentTarget.getBoundingClientRect(),
          x = rect.left + rect.width / 2,
          y = rect.top + rect.height / 2;
        const r = Math.hypot(
          Math.max(x, innerWidth - x),
          Math.max(y, innerHeight - y),
        );
        root.style.setProperty("--origin", x + "px " + y + "px");
        root.style.setProperty("--extent", Math.ceil(r) + "px");
        document.startViewTransition(apply);
      }}
    />
  );
}

export function Action({
  busy = false,
  className = "",
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button
      {...props}
      className={"btn " + className}
      aria-busy={busy}
      disabled={disabled || busy}
    >
      {children}
      {busy && <LoaderCircle className="spin" />}
    </button>
  );
}
export function Mark() {
  return (
    <svg
      aria-hidden
      className="rf-mark"
      width="32"
      height="28"
      viewBox="0 0 32 28"
      fill="currentColor"
    >
      <path d="M0 1h9l8 13-8 13H0l8-13z" />
      <path d="M13 1h9l8 13-8 13h-9l8-13z" />
    </svg>
  );
}
const marks: Record<string, [string, string]> = {
  Orbit: ["#b95533", "◎"],
  Terrain: ["#456b84", "◬"],
  Arden: ["#576848", "▲"],
  Petal: ["#8666ab", "✿"],
  Sola: ["#865943", "S"],
  Zest: ["#aa4d46", "Z"],
};
export function BrandIcon({ name }: { name: string }) {
  const [color, symbol] = marks[name] ?? ["#596357", name.slice(0, 1)];
  return (
    <span aria-hidden className="rf-brand" style={{ background: color }}>
      {symbol}
    </span>
  );
}
export function Dialog({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const previous = useRef<HTMLElement | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  return (
    <Modal.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Modal.Portal>
        <Modal.Overlay className="rf-scrim" />
        <Modal.Content
          aria-describedby={undefined}
          className={"rf-dialog" + (drawer ? " rf-drawer" : "")}
          onTouchStart={(e) => {
            const t = e.touches[0];
            swipe.current =
              drawer &&
              e.touches.length === 1 &&
              !(e.target as Element).closest("button,a,input,select,textarea")
                ? { x: t.clientX, y: t.clientY }
                : null;
          }}
          onTouchCancel={() => {
            swipe.current = null;
          }}
          onTouchEnd={(e) => {
            const start = swipe.current,
              end = e.changedTouches[0];
            swipe.current = null;
            if (!start || !end || window.getSelection()?.toString()) return;
            const dx = end.clientX - start.x,
              dy = end.clientY - start.y;
            if (
              dx > Math.max(88, e.currentTarget.clientWidth * 0.27) &&
              Math.abs(dy) < dx * 0.35
            )
              close();
          }}
          onOpenAutoFocus={() => {
            previous.current = document.activeElement as HTMLElement;
          }}
          onCloseAutoFocus={(e) => {
            if (previous.current?.isConnected) {
              e.preventDefault();
              previous.current.focus();
            }
          }}
        >
          <div className="flex-between">
            <Modal.Title>{title}</Modal.Title>
            <Modal.Close aria-label="Close" className="icon">
              <X />
            </Modal.Close>
          </div>
          {children}
        </Modal.Content>
      </Modal.Portal>
    </Modal.Root>
  );
}
export function Failure({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="rf-failure">
      {message}
      {retry && (
        <button className="btn" onClick={retry}>
          <RefreshCw />
          Retry
        </button>
      )}
    </div>
  );
}
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="rf-loading" aria-label="Loading" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} />
      ))}
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <section className="rf-empty">
      <h3>{title}</h3>
      {children}
    </section>
  );
}
export function time(at: string | null) {
  return at
    ? new Date(at).toLocaleTimeString("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Unknown";
}
export function stamp(at: string) {
  return new Date(at).toLocaleDateString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}
export function human(text: string) {
  return text
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
}
export const problem = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed";
export function Status({ value }: { value: string }) {
  return (
    <span key={value} className="rf-status" data-state={value}>
      {["RESOLVED", "CONFIRMED"].includes(value) && <Check />}
      {human(value)}
    </span>
  );
}
