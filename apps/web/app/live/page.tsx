import LiveFeed from "../../components/LiveFeed";
import { notFound } from "next/navigation";
export default function Live() {
  if (process.env.NEXT_PUBLIC_RF_SANDBOX !== "1") notFound();
  return (
    <main style={{ maxWidth: 1120, margin: "32px auto", padding: "0 16px" }}>
      <a href="/dashboard">← RescueFlow / Recovery desk</a>
      <LiveFeed />
    </main>
  );
}
