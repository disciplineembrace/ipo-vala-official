"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/context";
import { Disclaimer } from "@/components/ui";

/* ---------- Brand logo mark (recreated from the uploaded badge:
   blue-ringed white circle, ascending bars + arrow, green tip) ---------- */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="24" cy="24" r="22.5" fill="#ffffff" stroke="#1D4FD8" strokeWidth="3" />
      <rect x="11" y="28" width="6" height="10" rx="1.5" fill="#16264A" />
      <rect x="20" y="23" width="6" height="15" rx="1.5" fill="#1D4FD8" />
      <rect x="29" y="18" width="6" height="20" rx="1.5" fill="#1D4FD8" />
      <path
        d="M12 26 L20 17 L27 12.5"
        stroke="#1D4FD8"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path d="M28 13.5 L33.5 8.5 L34 15.5 Z" fill="#1D4FD8" />
      <path
        d="M31 24 L36 19.5 L40 24.5 L36 29 Z"
        fill="none"
      />
      <path
        d="M33 26.5 L37.5 21.5"
        stroke="#16A34A"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M36 20 L40.5 18.5 L39 23.5 Z" fill="#16A34A" />
    </svg>
  );
}

export function BrandLock({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={38} />
      <span className="leading-tight">
        <span
          className={`block text-[17px] font-extrabold tracking-tight ${dark ? "text-white" : "text-[#16264A]"}`}
        >
          IPO VALA <span className="text-[#1D4FD8]">OFFICIAL</span>
        </span>
        <span
          className={`block text-[9px] font-bold tracking-[0.22em] ${dark ? "text-slate-400" : "text-[#1D4FD8]"}`}
        >
          FAST · FACTS · TRUST
        </span>
      </span>
    </span>
  );
}

const PRIMARY_NAV: {
  href: string;
  key:
    | "nav_home"
    | "nav_calendar"
    | "nav_mainboard"
    | "nav_sme"
    | "nav_gmp"
    | "nav_subscription"
    | "nav_analysis"
    | "nav_allotment";
}[] = [
  { href: "/", key: "nav_home" },
  { href: "/calendar", key: "nav_calendar" },
  { href: "/mainboard", key: "nav_mainboard" },
  { href: "/sme", key: "nav_sme" },
  { href: "/gmp", key: "nav_gmp" },
  { href: "/subscription", key: "nav_subscription" },
  { href: "/analysis", key: "nav_analysis" },
  { href: "/allotment", key: "nav_allotment" },
];

const MORE_NAV: {
  href: string;
  key:
    | "nav_listing_ai"
    | "nav_fundamental_ai"
    | "nav_tracker"
    | "nav_database"
    | "nav_accuracy"
    | "nav_admin"
    | "nav_ai_settings";
}[] = [
  { href: "/listing-ai", key: "nav_listing_ai" },
  { href: "/fundamental-ai", key: "nav_fundamental_ai" },
  { href: "/tracker", key: "nav_tracker" },
  { href: "/database", key: "nav_database" },
  { href: "/accuracy", key: "nav_accuracy" },
  { href: "/admin", key: "nav_admin" },
  { href: "/admin/ai", key: "nav_ai_settings" },
];

const ALL_NAV = [...PRIMARY_NAV, ...MORE_NAV];

export function Header() {
  const { t, lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const pathname = usePathname();
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node))
        setMoreOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 px-2 pt-2 sm:px-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2 shadow-sm backdrop-blur sm:px-4">
        <Link href="/" aria-label="IPO VALA OFFICIAL home">
          <BrandLock />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-0.5 xl:flex">
          {PRIMARY_NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-md px-2.5 py-1.5 text-[13px] font-semibold transition-colors ${
                isActive(n.href)
                  ? "bg-[#1D4FD8]/10 text-[#1D4FD8]"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#16264A]"
              }`}
            >
              {t(n.key)}
            </Link>
          ))}
          <div className="relative" ref={moreRef}>
            <button
              onClick={() => setMoreOpen(!moreOpen)}
              className={`rounded-md px-2.5 py-1.5 text-[13px] font-semibold transition-colors ${
                MORE_NAV.some((n) => isActive(n.href))
                  ? "bg-[#1D4FD8]/10 text-[#1D4FD8]"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#16264A]"
              }`}
            >
              {MORE_NAV.some((n) => isActive(n.href))
                ? "● "
                : ""}
              More ▾
            </button>
            {moreOpen && (
              <div className="absolute right-0 top-full mt-1 w-56 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                {MORE_NAV.map((n) => (
                  <Link
                    key={n.href}
                    href={n.href}
                    onClick={() => setMoreOpen(false)}
                    className={`block px-4 py-2 text-[13px] font-semibold ${
                      isActive(n.href)
                        ? "bg-[#1D4FD8]/10 text-[#1D4FD8]"
                        : "text-slate-600 hover:bg-slate-50 hover:text-[#16264A]"
                    }`}
                  >
                    {t(n.key)}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setLang(lang === "en" ? "gu" : "en")}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
            aria-label="Toggle language"
          >
            {t("lang_toggle")}
          </button>
          <Link
            href="/calendar"
            className="cta-green hidden rounded-lg px-4 py-2 text-[13px] font-bold text-white shadow-sm transition sm:inline-block"
          >
            {t("cta_get_started")}
          </Link>
          <button
            onClick={() => setOpen(!open)}
            className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-600 xl:hidden"
            aria-label="Menu"
          >
            {open ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Mobile nav */}
      {open && (
        <nav className="mx-auto mt-1 max-w-7xl rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:hidden">
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {ALL_NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className={`rounded-lg px-2.5 py-2 text-[13px] font-semibold ${
                  isActive(n.href)
                    ? "bg-[#1D4FD8] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t(n.key)}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-10 bg-[#0D1730] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          <div>
            <BrandLock dark />
            <p className="mt-2 text-xs">{t("footer_line")}</p>
            <p className="mt-2 text-[11px] text-slate-400">
              Sources: SEBI · NSE · BSE · RHP/DRHP filings · annual reports ·
              dated press &amp; tracker reports. Unofficial GMP clearly labelled.
            </p>
          </div>
          <div className="text-xs">
            <div className="font-bold text-white">Data policy</div>
            <ul className="mt-2 space-y-1 text-[11px]">
              <li>· Every finding labelled VERIFIED / PARTIALLY VERIFIED / UNVERIFIED / DATA UNAVAILABLE</li>
              <li>· Predictions stored before listing; outcomes measured at 30/90/180/365 days</li>
              <li>· Missing data shown as missing — never estimated or invented</li>
              <li>· Demo data permanently labelled DEMO</li>
            </ul>
          </div>
          <div className="text-xs">
            <div className="font-bold text-white">મહત્વની નોંધ</div>
            <p className="mt-2 text-[11px] leading-relaxed">
              આ પ્લેટફોર્મ રિસર્ચ માટે છે, સલાહ માટે નહીં. રોકાણ પહેલાં RHP વાંચો
              અને SEBI-નોંધાયેલ એડવાઇઝરની સલાહ લો. કોઈ પણ સંજોગોમાં વળતરની ગેરંટી
              નથી.
            </p>
          </div>
        </div>
        <div className="mt-6 border-t border-slate-800 pt-4">
          <Disclaimer compact />
        </div>
      </div>
    </footer>
  );
}
