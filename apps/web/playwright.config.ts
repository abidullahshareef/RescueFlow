import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 45000,
  workers: 1,
  retries: 0,
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        launchOptions: {
          executablePath:
            process.env.CHROMIUM_PATH === "bundled"
              ? undefined
              : process.env.CHROMIUM_PATH || "/usr/bin/chromium",
        },
      },
    },
    ...(["webkit", "firefox"] as const).map((browserName) => ({
      name: browserName,
      use: { browserName },
    })),
  ],
});
