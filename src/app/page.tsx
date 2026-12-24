"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import {
  Card,
  SectionTitle,
  StatusPill,
  Td,
  Th,
  Loading,
  DemoBadge,
  Disclaimer,
} from "@/components/ui";
import { LogoMark } from "@/components/layout";
import { fmtCr, fmtDate, fmtDateShort, fmtPct, fmtRs, pctColor, fmtX } from "@/lib/format";

interface IpoRow {
  slug: string;
  name: string;
  board: string;
  sector: string;
  status: string;
  isDemo: boolean;
  openDate: string | null;
  closeDate: string | null;
  listingDate: string | null;
  priceLow: number | null;
  priceHigh: number | null;
  issuePrice: number | null;
  lotSize: number | null;
  issueSizeCr: number | null;
  gmp: number | null;
  gmpPct: number | null;
  subTotal: number | null;
  subQib: number | null;
  subNii: number | null;
  subRetail: number | null;
  listingPrice: number | null;
  listingGainPct: number | null;
  prediction: {
    probPositive: number | null;
    expReturnLow: number | null;
    expReturnHigh: number | null;
    riskLevel: string | null;
    confidence: number | null;
  } | null;
}

/* Small inline icons for the feature strip & "Why" panel. */
function Icon({ d, className = "" }: { d: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-5 w-5 shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function mean(xs: (number | null | undefined)[]): number | null {
  const v = xs.filter((x): x is number => typeof x === "number" && isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export default function Home() {
  const { t } = useI18n();
  const [open, setOpen] = useState<IpoRow[] | null>(null);
  const [upcoming, setUpcoming] = useState<IpoRow[]>([]);
  const [recent, setRecent] = useState<IpoRow[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/ipos?status=OPEN").then((r) => r.json()),
      fetch("/api/ipos?status=UPCOMING").then((r) => r.json()),
      fetch("/api/ipos?status=LISTED").then((r) => r.json()),
    ])
      .then(([o, u, l]) => {
        setOpen(o.ipos ?? []);
        setUpcoming(u.ipos ?? []);
        setRecent((l.ipos ?? []).slice(0, 6));
      })
      .catch(() => setErr("Could not load IPO data."));
  }, []);

  const openList = open ?? [];
  const focus = openList[0] ?? upcoming[0] ?? null;
  const avgGmpPct = mean(openList.map((i) => i.gmpPct));
  const avgSub = mean(openList.map((i) => i.subTotal));
  const avgGain = mean((recent ?? []).map((i) => i.listingGainPct));

  return (
    <div className="space-y-8">
      {/* ============ Hero ============ */}
      <section className="card-shadow overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="grid gap-8 p-6 sm:p-10 lg:grid-cols-2 lg:gap-6">
          {/* Left: copy */}
          <div className="flex flex-col justify-center">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-[#1D4FD8]/25 bg-[#1D4FD8]/5 px-3 py-1 text-[11px] font-bold tracking-widest text-[#1D4FD8]">
              NSE · BSE · MAINBOARD · SME
            </div>
            <h1 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-[#16264A] sm:text-[2.6rem]">
              {t("hero_title")}
            </h1>
            <p className="mt-3 text-lg font-bold text-[#1D4FD8]">{t("hero_tag")}</p>
            <p className="gu mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-[15px]">
              {t("hero_sub")}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/calendar"
                className="rounded-lg bg-[#1D4FD8] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1A46C4]"
              >
                {t("hero_cta_primary")}
              </Link>
              <Link
                href="/allotment"
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#16264A] shadow-sm transition hover:bg-slate-50"
              >
                {t("hero_cta_secondary")} →
              </Link>
            </div>
          </div>

          {/* Right: live dashboard mockup (real data from the platform DB) */}
          <div className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="card-shadow rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#C8102E]/70" />
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    <span className="h-2 w-2 rounded-full bg-green-500" />
                  </span>
                  <span className="text-xs font-bold text-[#16264A]">{t("dash_title")}</span>
                </div>
                <Link
                  href={focus ? `/analysis/${focus.slug}` : "/analysis"}
                  className="rounded bg-[#1D4FD8]/10 px-2 py-0.5 text-[10px] font-bold text-[#1D4FD8] hover:bg-[#1D4FD8]/20"
                >
                  {t("dash_view_report")}
                </Link>
              </div>
              <div className="p-4">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { v: openList.length ? String(openList.length) : "—", l: "Open now" },
                    {
                      v: avgGmpPct != null ? fmtPct(avgGmpPct) : "—",
                      l: "Avg GMP*",
                      warn: true,
                    },
                    { v: avgSub != null ? fmtX(avgSub) : "—", l: "Avg subscription" },
                    {
                      v: avgGain != null ? fmtPct(avgGain) : "—",
                      l: "Avg listing gain",
                      green: true,
                    },
                  ].map((s, i) => (
                    <div key={i} className="rounded-lg border border-slate-100 bg-slate-50/60 p-2">
                      <div
                        className={`text-sm font-extrabold sm:text-base ${s.warn ? "text-[#C8102E]" : s.green ? "text-green-600" : "text-[#16264A]"} ${s.v === "—" ? "!text-slate-300" : ""}`}
                      >
                        {s.v}
                      </div>
                      <div className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-slate-500">
                        {s.l}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Subscription multiples across open IPOs — real recorded values */}
                <div className="mt-3 rounded-lg border border-slate-100 p-2.5">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Subscription across open IPOs
                  </div>
                  {openList.length ? (
                    <div className="space-y-1.5">
                      {openList.slice(0, 4).map((i) => {
                        const pct = Math.min(100, ((i.subTotal ?? 0) / 10) * 100);
                        return (
                          <div key={i.slug}>
                            <div className="flex justify-between text-[10px] font-semibold text-slate-600">
                              <span className="truncate pr-2">{i.name}</span>
                              <span className="tabular-nums">{fmtX(i.subTotal)}</span>
                            </div>
                            <div className="mt-0.5 h-1.5 w-full rounded bg-slate-100">
                              <div
                                className="h-1.5 rounded bg-[#1D4FD8]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="py-3 text-center text-[11px] text-slate-400">{t("no_data")}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Floating card: Live Ticker */}
            {focus && (
              <div className="card-shadow absolute -left-5 -top-7 hidden w-44 rounded-xl border border-slate-200 bg-white/95 p-3 backdrop-blur md:block">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[10px] font-bold text-[#C8102E]">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#C8102E]" />
                    {t("dash_live_ticker")}
                  </span>
                  <span className="rounded bg-[#C8102E] px-1.5 py-0.5 text-[8px] font-extrabold text-white">
                    LIVE
                  </span>
                </div>
                <div className="mt-1 truncate text-xs font-extrabold text-[#16264A]">
                  {focus.name}
                </div>
                <div className="text-[10px] text-slate-500">
                  {t("dash_sub_date")} {fmtDateShort(focus.openDate)}
                </div>
              </div>
            )}

            {/* Floating card: Current GMP */}
            {focus?.gmp != null && (
              <div className="card-shadow absolute -bottom-4 -left-6 hidden w-40 rounded-xl border border-slate-200 bg-white/95 p-3 backdrop-blur md:block">
                <div className="text-[10px] font-bold text-slate-500">{t("dash_current_gmp")}</div>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="text-base font-extrabold text-[#16264A]">
                    {fmtRs(focus.gmp, 0)}
                  </span>
                  {focus.gmpPct != null && (
                    <span className="text-xs font-bold text-green-600">
                      ↑ {fmtPct(focus.gmpPct)}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[8px] font-extrabold tracking-wide text-[#C8102E]">
                  UNOFFICIAL
                </div>
              </div>
            )}

            {/* Floating card: Subscription split */}
            {focus?.subRetail != null && (
              <div className="card-shadow absolute -bottom-8 -right-4 hidden w-48 rounded-xl border border-slate-200 bg-white/95 p-3 backdrop-blur md:block">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-500">{t("dash_subscription")}</span>
                  <span className="text-[10px] font-extrabold text-[#16264A]">
                    {fmtX(focus.subTotal)}
                  </span>
                </div>
                <div className="mt-1.5 space-y-1">
                  {[
                    { l: "Retail", v: focus.subRetail, c: "bg-[#1D4FD8]" },
                    { l: "QIB", v: focus.subQib, c: "bg-green-500" },
                    { l: "NII", v: focus.subNii, c: "bg-[#16264A]" },
                  ]
                    .filter((r) => r.v != null)
                    .map((r) => (
                      <div key={r.l}>
                        <div className="flex justify-between text-[9px] font-semibold text-slate-500">
                          <span>{r.l}</span>
                          <span className="tabular-nums">{fmtX(r.v)}</span>
                        </div>
                        <div className="mt-0.5 h-1 w-full rounded bg-slate-100">
                          <div
                            className={`h-1 rounded ${r.c}`}
                            style={{ width: `${Math.min(100, ((r.v ?? 0) / 10) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {err && <Disclaimer />}

      {/* ============ Feature strip ============ */}
      <section className="card-shadow grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: <Icon d="M13 2 3 14h7l-1 8 11-13h-8l1-7z" className="text-[#1D4FD8]" />,
            label: t("strip_trust"),
          },
          {
            icon: (
              <Icon
                d="M9 12l2 2 4-4 M12 22c5.5-2 8-6.5 8-11V5l-8-3-8 3v6c0 4.5 2.5 9 8 11z"
                className="text-green-600"
              />
            ),
            label: t("strip_data"),
          },
          {
            icon: (
              <Icon d="M12 8v4l3 3 M21 12a9 9 0 1 1-9-9" className="text-green-600" />
            ),
            label: t("strip_gmp"),
          },
          {
            icon: (
              <Icon
                d="M8 2v4 M16 2v4 M3 10h18 M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"
                className="text-[#1D4FD8]"
              />
            ),
            label: t("strip_allot"),
          },
        ].map((f, i) => (
          <div key={i} className="flex items-center gap-2.5 px-1 py-1.5">
            {f.icon}
            <span className="text-[13px] font-bold text-[#16264A]">{f.label}</span>
          </div>
        ))}
      </section>

      {/* ============ Active & upcoming IPO cards + Why panel ============ */}
      <section>
        <SectionTitle title={t("home_active")} sub={t("home_active_sub")} />
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Cards */}
          <div className="grid gap-3 sm:grid-cols-2 xl:col-span-2 xl:grid-cols-3">
            {open === null ? (
              <Card className="p-6 sm:col-span-2 xl:col-span-3">
                <Loading />
              </Card>
            ) : [...openList, ...upcoming].length === 0 ? (
              <Card className="p-6 text-sm text-slate-500 sm:col-span-2 xl:col-span-3">
                {t("no_data")}
              </Card>
            ) : (
              [...openList, ...upcoming].slice(0, 6).map((i) => (
                <Link
                  key={i.slug}
                  href={`/analysis/${i.slug}`}
                  className="card-shadow group rounded-xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-[#1D4FD8]/40"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1D4FD8]/10 text-sm font-extrabold text-[#1D4FD8]">
                      {i.name.slice(0, 1)}
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-[#16264A] group-hover:text-[#1D4FD8]">
                          {i.name}
                        </span>
                        {i.isDemo && <DemoBadge />}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">
                        {t("table_sub")}: {fmtDateShort(i.openDate)} · {i.board}
                      </span>
                    </span>
                  </div>
                  <div className="mt-3 space-y-1.5 text-[12px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{t("price_band")}</span>
                      <span className="font-bold text-[#16264A]">
                        {fmtRs(i.priceLow, 0)} – {fmtRs(i.priceHigh, 0)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">{t("lot_size")}</span>
                      <span className="font-bold text-[#16264A]">
                        {i.lotSize != null ? i.lotSize.toLocaleString("en-IN") : "—"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">{t("gmp_status")}</span>
                      {i.gmpPct != null ? (
                        <span className="flex items-center gap-1">
                          <span className="font-extrabold text-green-600">
                            ↑ {fmtPct(i.gmpPct)}
                          </span>
                          <span className="text-[8px] font-extrabold text-[#C8102E]">
                            UNOFFICIAL
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <StatusPill status={i.status} />
                    <span className="text-[11px] font-semibold text-[#1D4FD8] group-hover:underline">
                      {t("view_analysis")} →
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>

          {/* Why IPO VALA? */}
          <Card className="h-fit p-5 xl:sticky xl:top-24">
            <h3 className="text-lg font-extrabold text-[#16264A]">{t("why_title")}</h3>
            <div className="mt-4 space-y-4">
              {[
                {
                  icon: <Icon d="M12 8v4l3 3 M21 12a9 9 0 1 1-9-9" className="text-[#1D4FD8]" />,
                  tt: t("why_fast_t"),
                  bb: t("why_fast_b"),
                },
                {
                  icon: (
                    <Icon
                      d="M9 12l2 2 4-4 M12 22c5.5-2 8-6.5 8-11V5l-8-3-8 3v6c0 4.5 2.5 9 8 11z"
                      className="text-green-600"
                    />
                  ),
                  tt: t("why_fact_t"),
                  bb: t("why_fact_b"),
                },
                {
                  icon: (
                    <Icon
                      d="M9 12l2 2 4-4 m5.5 2.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z"
                      className="text-green-600"
                    />
                  ),
                  tt: t("why_trust_t"),
                  bb: t("why_trust_b"),
                },
              ].map((w, i) => (
                <div key={i} className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-slate-50">
                    {w.icon}
                  </span>
                  <span>
                    <span className="block text-sm font-extrabold text-[#16264A]">{w.tt}</span>
                    <span className="gu mt-0.5 block text-xs leading-relaxed text-slate-600">
                      {w.bb}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <Link
              href="/analysis"
              className="mt-5 block rounded-lg bg-[#1D4FD8] py-2 text-center text-sm font-bold text-white transition hover:bg-[#1A46C4]"
            >
              {t("view_report")}
            </Link>
          </Card>
        </div>
      </section>

      {/* ============ Recently listed ============ */}
      <section>
        <SectionTitle title={t("section_recent")} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {recent === null ? (
            <Loading />
          ) : recent.length === 0 ? (
            <Card className="p-4 text-sm text-slate-500">{t("no_data")}</Card>
          ) : (
            recent.map((i) => (
              <Card key={i.slug} className="p-4 transition hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/analysis/${i.slug}`}
                    className="text-sm font-bold text-[#16264A] hover:text-[#1D4FD8] hover:underline"
                  >
                    {i.name}
                  </Link>
                  <span className={`text-sm font-extrabold ${pctColor(i.listingGainPct)}`}>
                    {i.listingGainPct != null ? fmtPct(i.listingGainPct) : "pending"}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  Listed {fmtDate(i.listingDate)} · {i.board}
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                  <span>Issue {fmtRs(i.issuePrice ?? i.priceHigh, 0)}</span>
                  <span>· List {fmtRs(i.listingPrice, 2)}</span>
                </div>
              </Card>
            ))
          )}
        </div>
      </section>

      {/* ============ How it works ============ */}
      <section>
        <SectionTitle title={t("section_how")} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { t: t("how_1_title"), b: t("how_1_body") },
            { t: t("how_2_title"), b: t("how_2_body") },
            { t: t("how_3_title"), b: t("how_3_body") },
            { t: t("how_4_title"), b: t("how_4_body") },
          ].map((h, i) => (
            <Card key={i} className="p-4">
              <div className="text-sm font-extrabold text-[#16264A]">{h.t}</div>
              <p className="gu mt-1.5 text-xs leading-relaxed text-slate-600">{h.b}</p>
            </Card>
          ))}
        </div>
      </section>

      <Disclaimer />
    </div>
  );
}
