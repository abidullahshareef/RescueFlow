import { classify, providerState } from "../model.mjs";
if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL)
  throw Error("Configure Gemini secrets on the host first");
const intent = await classify(
  "Can I use a card?",
  process.env.GEMINI_API_KEY,
  process.env.GEMINI_MODEL,
);
console.log(providerState.last);
if (intent !== "pay") process.exitCode = 1;
