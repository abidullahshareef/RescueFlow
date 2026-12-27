const hosted =
  process.env.VERCEL === "1" && process.env.VERCEL_ENV !== "development";
const feedOnly = process.env.RF_FEED_ONLY === "1";
const url = URL.parse(
  feedOnly
    ? "https://unused.invalid"
    : process.env.API_ORIGIN || (hosted ? "" : "http://127.0.0.1:8100"),
);
if (
  !url ||
  !["http:", "https:"].includes(url.protocol) ||
  url.href !== url.origin + "/" ||
  (hosted &&
    (url.protocol !== "https:" ||
      /^(localhost\.?|127\..*|0\.0\.0\.0|\[::1\])$/.test(url.hostname) ||
      url.host === process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      url.host === process.env.VERCEL_URL))
) {
  throw new Error(
    "Set API_ORIGIN to the FastAPI origin without a path or credentials. Vercel requires a separate HTTPS host.",
  );
}
const backend = url.origin;
const revision =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "";
export default {
  devIndicators: false,
  poweredByHeader: false,
  experimental: { cpus: 2 },
  async rewrites() {
    if (feedOnly)
      return ["/", "/dashboard"].map((source) => ({
        source,
        destination: "/live",
      }));
    return [{ source: "/api/:path*", destination: backend + "/api/:path*" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...(/^[a-f0-9]{40}$/.test(revision)
            ? [{ key: "X-RescueFlow-Revision", value: revision }]
            : []),
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};
