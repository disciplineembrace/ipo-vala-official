import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { LangProvider } from "@/lib/i18n/context";
import { Header, Footer } from "@/components/layout";

export const metadata: Metadata = {
  title: "IPO VALA OFFICIAL — Research Before You Invest",
  description:
    "Evidence-based Indian IPO intelligence: Listing AI, Fundamental AI (100-point score), red flags, GMP (unofficial), subscription, allotment, listing tracker and accuracy dashboard for NSE/BSE mainboard & SME IPOs.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#16264A",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Noto+Sans+Gujarati:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="flex min-h-full flex-col">
        <LangProvider>
          <Suspense fallback={<div className="h-[64px]" />}>
            <Header />
          </Suspense>
          <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6">
            {children}
          </main>
          <Suspense fallback={null}>
            <Footer />
          </Suspense>
        </LangProvider>
      </body>
    </html>
  );
}
