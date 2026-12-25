"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import {
  Card,
  StatusPill,
  Td,
  Th,
  Loading,
  DemoBadge,
  VerdictBadge,
  GmpBadge,
} from "@/components/ui";
import { fmtCr, fmtDateShort, fmtPct, fmtRs, fmtX, pctColor } from "@/lib/format";

export interface IpoRow {
  slug: string;
  name: string;
  exchange: string;
  board: string;
  sector: string;
  status: string;
  isDemo: boolean;
  dataAsOf: string | null;
  openDate: string | null;
  closeDate: string | null;
  listingDate: string | null;
  priceLow: number | null;
  priceHigh: number | null;
  issuePrice: number | null;
  issueSizeCr: number | null;
  gmp: number | null;
  gmpPct: number | null;
  gmpAsOf: string | null;
  subTotal: number | null;
  subQib: number | null;
  subNii: number | null;
  subRetail: number | null;
  listingPrice: number | null;
  listingGainPct: number | null;
  scoreVerdict: string | null;
  scoreTotal: number | null;
  scoreCoverage: number | null;
}

export function IpoTable({
  board,
  statuses,
  title,
}: {
  board: "MAINBOARD" | "SME";
  statuses?: string[];
  title: string;
}) {
  const { t } = useI18n();
  const [rows, setRows] = useState<IpoRow[] | null>(null);
  const [status, setStatus] = useState<string>("");
  const [q, setQ] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(`/api/ipos?board=${board}`)
      .then((r) => r.json())
      .then((d) => setRows(d.ipos ?? []))
      .catch(() => setErr("Could not load data — please retry."));
  }, [board]);

  const filtered = useMemo(() => {
    let f = rows ?? [];
    if (statuses && status) f = f.filter((r) => r.status === status);
    if (q) {
      const lq = q.toLowerCase();
      f = f.filter(
        (r) =>
          r.name.toLowerCase().includes(lq) ||
          r.sector.toLowerCase().includes(lq)
      );
    }
    if (!showDemo) f = f.filter((r) => !r.isDemo);
    return f;
  }, [rows, statuses, status, q, showDemo]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-extrabold text-[#16264A] sm:text-2xl">
          {title}
        </h1>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name / sector…"
          className="w-44 rounded border border-slate-300 px-2 py-1.5 text-xs sm:w-56"
        />
        {statuses && (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded border border-slate-300 px-2 py-1.5 text-xs"
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1 text-[11px] text-slate-600">
          <input
            type="checkbox"
            checked={showDemo}
            onChange={(e) => setShowDemo(e.target.checked)}
          />
          show DEMO
        </label>
      </div>

      {err && <div className="mb-3 text-sm text-[#C8102E]">{err}</div>}

      <Card>
        <div className="overflow-x-auto">
          <table className="financial w-full min-w-[960px]">
            <thead>
              <tr>
                <Th>{t("table_ipo")}</Th>
                <Th>{t("table_status")}</Th>
                <Th>{t("table_dates")}</Th>
                <Th>{t("table_price")}</Th>
                <Th>{t("table_issue")}</Th>
                <Th>{t("table_gmp")}</Th>
                <Th>{t("table_sub")}</Th>
                <Th>{t("table_listing")}</Th>
                <Th>{t("table_verdict")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows === null ? (
                <tr>
                  <td colSpan={9}>
                    <Loading />
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-6 text-center text-sm text-slate-500">
                    {t("no_data")}
                  </td>
                </tr>
              ) : (
                filtered.map((i) => (
                  <tr key={i.slug} className="hover:bg-slate-50">
                    <Td>
                      <Link
                        href={`/analysis/${i.slug}`}
                        className="font-bold text-[#16264A] hover:underline"
                      >
                        {i.name}
                      </Link>{" "}
                      {i.isDemo && <DemoBadge />}
                      <div className="text-[11px] text-slate-500">
                        {i.sector} · {i.exchange}
                      </div>
                    </Td>
                    <Td>
                      <StatusPill status={i.status} />
                    </Td>
                    <Td className="whitespace-nowrap">
                      {fmtDateShort(i.openDate)} – {fmtDateShort(i.closeDate)}
                      <div className="text-[11px] text-slate-500">
                        List: {fmtDateShort(i.listingDate)}
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {fmtRs(i.priceLow, 0)}–{fmtRs(i.priceHigh, 0)}
                    </Td>
                    <Td>{fmtCr(i.issueSizeCr)}</Td>
                    <Td className="whitespace-nowrap">
                      {i.gmp != null ? (
                        <>
                          {fmtRs(i.gmp, 0)} <GmpBadge />
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Td>
                    <Td>{fmtX(i.subTotal)}</Td>
                    <Td>
                      {i.listingGainPct != null ? (
                        <span className={`font-bold ${pctColor(i.listingGainPct)}`}>
                          {fmtPct(i.listingGainPct)}
                        </span>
                      ) : (
                        <span className="text-slate-400">pending</span>
                      )}
                    </Td>
                    <Td>
                      <VerdictBadge verdict={i.scoreVerdict} />
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-2 text-[11px] text-slate-500">{t("gmp_note")}</p>
    </div>
  );
}
