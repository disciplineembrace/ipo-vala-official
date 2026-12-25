"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, Th, Td, DemoBadge } from "@/components/ui";
import { fmtCr, fmtDate, fmtRs, fmtX, fmtPct } from "@/lib/format";

interface Row {
  slug: string;
  name: string;
  exchange: string;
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
  issueSizeCr: number | null;
  pe: number | null;
  subTotal: number | null;
  gmp: number | null;
  gmpPct: number | null;
  listingPrice: number | null;
  listingGainPct: number | null;
  scoreTotal: number | null;
  scoreVerdict: string | null;
}

const CSV_COLS: [string, (r: Row) => string | number | null][] = [
  ["name", (r) => r.name],
  ["slug", (r) => r.slug],
  ["board", (r) => r.board],
  ["sector", (r) => r.sector],
  ["status", (r) => r.status],
  ["is_demo", (r) => (r.isDemo ? "DEMO" : "RESEARCH")],
  ["open_date", (r) => (r.openDate ? r.openDate.slice(0, 10) : "")],
  ["close_date", (r) => (r.closeDate ? r.closeDate.slice(0, 10) : "")],
  ["listing_date", (r) => (r.listingDate ? r.listingDate.slice(0, 10) : "")],
  ["price_band", (r) => (r.priceLow != null ? `${r.priceLow}-${r.priceHigh}` : "")],
  ["issue_price", (r) => r.issuePrice ?? ""],
  ["issue_size_cr", (r) => r.issueSizeCr ?? ""],
  ["pe", (r) => r.pe ?? ""],
  ["subscription_x", (r) => r.subTotal ?? ""],
  ["gmp_rs", (r) => r.gmp ?? ""],
  ["fundamental_score", (r) => r.scoreTotal ?? ""],
  ["verdict", (r) => r.scoreVerdict ?? ""],
  ["listing_price", (r) => r.listingPrice ?? ""],
  ["listing_gain_pct", (r) => r.listingGainPct ?? ""],
];

export default function DatabasePage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [board, setBoard] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/ipos?includeDemo=1")
      .then((r) => r.json())
      .then((d) => setRows(d.ipos ?? []))
      .catch(() => setRows([]));
  }, []);

  const filtered = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) => {
      if (board && r.board !== board) return false;
      if (status && r.status !== status) return false;
      if (q && !(r.name + " " + r.sector).toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [rows, q, board, status]);

  const downloadCsv = () => {
    const header = CSV_COLS.map(([h]) => h).join(",");
    const lines = filtered.map((r) =>
      CSV_COLS.map(([, f]) => {
        const v = f(r);
        if (v == null) return "";
        const s = String(v);
        return s.includes(",") ? `"${s}"` : s;
      }).join(",")
    );
    const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ipo-vala-database-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <SectionTitle title={t("database_title")} sub={t("database_sub")} />

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Search
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="name or sector…" className="mt-1 w-56 rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Board
            <select value={board} onChange={(e) => setBoard(e.target.value)} className="mt-1 rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal">
              <option value="">All</option>
              <option value="MAINBOARD">Mainboard</option>
              <option value="SME">SME</option>
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal">
              <option value="">All</option>
              <option value="UPCOMING">Upcoming</option>
              <option value="OPEN">Open</option>
              <option value="CLOSED">Closed</option>
              <option value="LISTED">Listed</option>
            </select>
          </label>
          <button onClick={downloadCsv} className="rounded bg-[#16264A] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#22355F]">
            Download CSV ({filtered.length} rows)
          </button>
        </div>

        {rows === null ? (
          <Loading />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-[13px]">
              <thead>
                <tr>
                  <Th>IPO</Th><Th>Board</Th><Th>Sector</Th><Th>Dates</Th><Th>Price / Issue</Th>
                  <Th>Size</Th><Th>P/E</Th><Th>Sub</Th><Th>GMP</Th><Th>Score</Th><Th>List gain</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.slug} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/analysis/${r.slug}`} className="font-bold text-[#16264A] hover:underline">{r.name}</Link>
                      {r.isDemo && <span className="ml-1"><DemoBadge /></span>}
                    </Td>
                    <Td className="text-[11px]">{r.board}</Td>
                    <Td className="text-[11px]">{r.sector}</Td>
                    <Td className="whitespace-nowrap text-[11px]">{fmtDate(r.openDate)} → {fmtDate(r.listingDate)}</Td>
                    <Td className="text-[12px]">{fmtRs(r.issuePrice ?? r.priceHigh, 0)}</Td>
                    <Td className="text-[12px]">{fmtCr(r.issueSizeCr)}</Td>
                    <Td className="text-[12px]">{r.pe != null ? r.pe.toFixed(1) : "—"}</Td>
                    <Td className="text-[12px]">{fmtX(r.subTotal)}</Td>
                    <Td className="text-[12px]">{r.gmp != null ? fmtRs(r.gmp, 0) : "—"}</Td>
                    <Td className="text-[12px] font-bold">{r.scoreTotal != null ? r.scoreTotal.toFixed(0) : "—"}</Td>
                    <Td className={`text-[12px] font-bold ${r.listingGainPct != null && r.listingGainPct >= 0 ? "text-green-700" : r.listingGainPct != null ? "text-[#C8102E]" : ""}`}>
                      {r.listingGainPct != null ? fmtPct(r.listingGainPct, 1) : "—"}
                    </Td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={11} className="py-6 text-center text-slate-500">{t("no_data")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <p className="text-xs leading-relaxed text-slate-600">
          The historical database stores only data captured from original sources (exchanges, RHP filings, annual
          reports) or clearly labelled DEMO rows used for engine testing. GMP values are unofficial by definition and
          are shown for research context, never as a guarantee. Every export includes the DEMO/RESEARCH flag so demo
          rows can be excluded from any downstream analysis.
        </p>
      </Card>
    </div>
  );
}
