import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DSTRS — Disaster Relay Operator Console",
  description: "TerminalPhone-based AI disaster relay (demo)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
