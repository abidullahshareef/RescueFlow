import type { Metadata } from "next";
import "@fontsource/newsreader/latin-500.css";
import "@fontsource/noto-sans-devanagari/devanagari-400.css";
import "@fontsource/noto-sans-tamil/tamil-400.css";
import "./global.css";
import "./craft.css";
import { Surface } from "../components/Craft";
export const metadata: Metadata = {
  title: "RescueFlow · Delivery operations",
  description:
    "Review delivery exceptions, coordinate customer conversations and track recovery.",
  robots: { index: false, follow: false },
};
const bootstrap = `try{let t=document.cookie.match(/(?:^|; )rf-theme=(light|dark)/)?.[1];document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}`;
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
      </head>
      <body>
        <Surface>{children}</Surface>
      </body>
    </html>
  );
}
