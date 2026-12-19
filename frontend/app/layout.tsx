import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: {
    default: "SQL Copilot",
    template: "%s | SQL Copilot"
  },
  description: "A professional workspace for natural-language SQL, schema exploration, planning, and optimization.",
  icons: {
    icon: [
      { url: "/favicon.svg?v=3", type: "image/svg+xml" },
      { url: "/icon.svg?v=3", type: "image/svg+xml" }
    ],
    shortcut: "/favicon.svg?v=3",
    apple: "/favicon.svg?v=3"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
