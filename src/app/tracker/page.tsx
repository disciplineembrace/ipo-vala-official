"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading } from "@/components/ui";
import { fmtRs, fmtDate, fmtPct } from "@/lib/format";

interface Outcome {
  actualListingGainPct: number | null;
  ret30: number | null;
  ret90: number | null;
  ret180: number | null;
  ret365: number | null;
}

interface Row {
  slug: string;
  name: string;
  board: string;
  listingDate: string | null;
  issuePrice: number | null;
  listingPrice: number | null;
  listingGainPct: number | null;
  cmp30: number | null;
  cmp90: number | null;
  cmp180: number | null;
  cmp365: number | null;
  prediction: {
    probPositive: number | null;
    expReturnLow: number | null;
    expReturnHigh: number | null;
    confidence: number | null;
    isBacktest: boolean;
    outcome: Outcome | null;
  } | null;
}

interface Data {
  rows: Row[];
  note: string;
}

function RetCell({ v }: { v: number | null }) {
  if (v == null) return <span className="text-slate-300">pending</span>;
  return <span className={v >= 0 ? "font-bold text-green-700" : "font-bold text-[#C8102E]"}>{fmtPct(v, 1)}</span>;
}

export default function TrackerPage() {
  const { t } = useI18n();
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    fetch("/api/tracker")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ rows: [], note: "" }));
  }, []);

  return (
    <div className="space-y-4">
      <SectionTitle title={t("tracker_title")} sub={t("tracker_sub")} />

      {data === null ? (
        <Loading />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-500">
                  <th className="px-3 py-2">IPO</th>
                  <th className="px-3 py-2">Listed</th>
                  <th className="px-3 py-2">Issue → List</th>
                  <th className="px-3 py-2">Prediction (stored pre-listing)</th>
                  <th className="px-3 py-2">Actual list %</th>
                  <th className="px-3 py-2">30d</th>
                  <th className="px-3 py-2">90d</th>
                  <th className="px-3 py-2">180d</th>
                  <th className="px-3 py-2">365d</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => {
                  const o = r.prediction?.outcome;
                  // horizon returns recorded on the IPO row or on the outcome record
                  const ret30 = o?.ret30 ?? null;
                  const ret90 = o?.ret90 ?? null;
                  const ret180 = o?.ret180 ?? null;
                  const ret365 = o?.ret365 ?? null;
                  return (
                    <tr key={r.slug} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <Link href={`/analysis/${r.slug}`} className="font-bold text-[#16264A] hover:underline">{r.name}</Link>
                        <div className="text-[11px] text-slate-500">{r.board}</div>
                      </td>
                      <td className="px-3 py-2 text-[12px]">{fmtDate(r.listingDate)}</td>
                      <td className="px-3 py-2 text-[12px]">
                        {fmtRs(r.issuePrice ?? null, 0)} → {fmtRs(r.listingPrice, 2)}
                        <span className={`ml-1 font-bold ${r.listingGainPct != null && r.listingGainPct >= 0 ? "text-green-700" : "text-[#C8102E]"}`}>
                          {r.listingGainPct != null ? `(${fmtPct(r.listingGainPct, 1)})` : ""}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-[12px]">
                        {r.prediction ? (
                          <>
                            <span className="font-bold">{r.prediction.probPositive != null ? `${(r.prediction.probPositive * 100).toFixed(0)}%` : "—"}</span>
                            <span className="text-slate-500"> pos · {r.prediction.expReturnLow != null ? `${fmtPct(r.prediction.expReturnLow, 0)} → ${fmtPct(r.prediction.expReturnHigh, 0)}` : "range withheld"}</span>
                            <span className={`ml-1 rounded px-1 py-0.5 text-[9px] font-bold ${r.prediction.isBacktest ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>
                              {r.prediction.isBacktest ? "BACKTEST" : "LIVE"}
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">no stored prediction</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[12px]">
                        {o?.actualListingGainPct != null ? (
                          <span className={o.actualListingGainPct >= 0 ? "font-bold text-green-700" : "font-bold text-[#C8102E]"}>{fmtPct(o.actualListingGainPct, 1)}</span>
                        ) : (
                          <span className="text-slate-300">pending</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[12px]"><RetCell v={ret30} /></td>
                      <td className="px-3 py-2 text-[12px]"><RetCell v={ret90} /></td>
                      <td className="px-3 py-2 text-[12px]"><RetCell v={ret180} /></td>
                      <td className="px-3 py-2 text-[12px]"><RetCell v={ret365} /></td>
                    </tr>
                  );
                })}
                {data.rows.length === 0 && (
                  <tr><td colSpan={9} className="px-3 py-6 text-center text-slate-500">{t("no_data")}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="mt-3 rounded bg-slate-50 p-2 text-[11px] text-slate-500">{data.note}</p>
        </Card>
      )}
    </div>
  );
}
