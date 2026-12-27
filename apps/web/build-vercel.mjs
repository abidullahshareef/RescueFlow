import { execFileSync } from "node:child_process";
// Limit the public sandbox to the existing interview deployment.
const project = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const pilot =
  (!project || project === "rescueflow-theta.vercel.app") &&
  process.env.RESCUE_PRIVATE !== "1";
let demo = false;
if (pilot && process.env.API_ORIGIN) {
  await import("./next.config.mjs");
  const response = await fetch(
    new URL("/api/v1/config", process.env.API_ORIGIN),
    { redirect: "error", signal: AbortSignal.timeout(100000) },
  );
  if (response.ok) {
    const config = await response.json();
    demo = config.demo === true && config.user === null;
  }
}
if (pilot && !process.env.API_ORIGIN) {
  process.env.NEXT_PUBLIC_RF_BUNDLED = "1";
  demo = true;
}
if (!demo)
  execFileSync(process.execPath, ["check-deployment.mjs", "--backend"], {
    stdio: "inherit",
  });
process.env.NEXT_PUBLIC_RF_SANDBOX = demo ? "1" : "0";
execFileSync("npm", ["run", "build"], { stdio: "inherit" });
