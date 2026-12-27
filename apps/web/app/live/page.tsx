import { Mark, ThemeSwitch } from "../../components/ui";
import LiveFeed from "../../components/LiveFeed";
import { notFound } from "next/navigation";
export default function Live() {
  if (process.env.NEXT_PUBLIC_RF_SANDBOX !== "1") notFound();
  return (
    <main style={{ width: "100%", padding: "32px var(--pad)" }}>
      <header className="flex-between">
        <a className="word" href="/">
          <Mark />
          RescueFlow
        </a>
        <div className="controls">
          <a href="/dashboard">Dashboard</a>
          <ThemeSwitch />
        </div>
      </header>
      <h1 style={{ marginTop: 48 }}>Live carrier feed</h1>
      <LiveFeed />
    </main>
  );
}
