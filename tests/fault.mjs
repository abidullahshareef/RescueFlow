// Synthetic transport only. Terminate after the fake carrier commits.
import fs from "node:fs";
const root = process.env.TEST_ROOT;
globalThis.fetch = async (url, options) => {
  const file = root + "/commit";
  if (url.includes("/ndr?"))
    return Response.json({
      data: [
        {
          awb: "FIXTURE",
          brand: "Example",
          reason_code: "COD_NOT_READY",
          customer: { preferred_language: "en" },
          address: { city: "Delhi" },
        },
      ],
    });
  if (options.method === "POST") {
    fs.appendFileSync(file, options.headers["Idempotency-Key"] + "\n");
    process.exit(86);
  }
  const committed = fs.existsSync(file);
  return Response.json({
    awb: "FIXTURE",
    status: "NDR",
    address: {},
    payment_mode: committed ? "PREPAID_PENDING" : "COD",
    timeline: committed ? [{ event: "PAYMENT_LINK_SENT" }] : [],
  });
};
