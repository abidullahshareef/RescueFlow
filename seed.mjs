if (process.env.TMS_KEY || process.env.NODE_ENV === "production")
  throw Error("Use seed only on local demo");
const { server } = await import("./server.mjs");
if (!server.listening) await new Promise((r) => server.once("listening", r));
server.close();
console.log("Demo initialized. Use Controls to reset.");
