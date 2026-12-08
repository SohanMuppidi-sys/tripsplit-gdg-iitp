import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TripSplit | NomadLedger Multi-Stop Trip & Settlement",
  description:
    "Collaborative group trip planner with multi-stop routes, join/leave time windows, and deterministic expense settlement.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
