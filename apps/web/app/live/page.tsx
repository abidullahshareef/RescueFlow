import LiveFeed from "../../components/LiveFeed";
import { notFound } from "next/navigation";
export default function Live() {
  if (process.env.NEXT_PUBLIC_RF_SANDBOX !== "1") notFound();
  return (
    <main style={{ width: "100%", padding: "32px var(--pad)" }}>
      <a href="/dashboard">← RescueFlow</a>
      <LiveFeed />
    </main>
  );
}
