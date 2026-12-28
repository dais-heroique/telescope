import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Providers } from "@/components/providers";
import { VisitCounter } from "@/components/analytics";

export const metadata: Metadata = {
  title: { default: "Conforva, logiciel de prospection immobilière", template: "%s · Conforva" },
  description:
    "Logiciel de prospection immobilière et foncière : cadastre, ventes DVF, DPE, PLU et propriétaires sur une carte, avec CRM et courriers.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f8f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1510" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh antialiased">
        <Providers>{children}</Providers>
        <VisitCounter />
      </body>
    </html>
  );
}
