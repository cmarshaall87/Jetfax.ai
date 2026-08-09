import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: {
    default: "JetFax.ai — The Carfax for Aircraft",
    template: "%s · JetFax.ai",
  },
  description:
    "Enter a tail number and get a full safety, maintenance, and ownership history for any aircraft. Book or buy directly — no brokers. Fly informed.",
  keywords: [
    "aircraft history report",
    "carfax for planes",
    "tail number lookup",
    "private jet charter",
    "empty leg",
    "aircraft safety",
    "NTSB",
    "FAA registry",
  ],
  openGraph: {
    title: "JetFax.ai — The Carfax for Aircraft",
    description:
      "Full safety, maintenance, and ownership history for any tail number. Book or buy directly — no brokers.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
