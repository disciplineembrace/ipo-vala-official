"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, MetricCard, ProbGauge, RiskBadge, DemoBadge } from "@/components/ui";
import { fmtPct } from "@/lib/format";

interface FactorDetail {
  key: string;
  weight: number;
  score: number | null;
  contribution: number | null;
  status: string;
  note: string;
}

interface ListingOutput {
  model: string;
  version: string;
  probPositive: number | null;
  expReturnLow: number | null;
  expReturnHigh: number | null;
  riskLevel: string;
  confidence: number;
  compositeScore: number | null;
  factors: FactorDetail[];
  rationale: string[];
  warnings: string[];
}

interface StoredPred {
  id: number;
  ipo: { slug: string; name: string; board: string; status: string; isDemo: boolean };
  probPositive: number | null;
  expReturnLow: number | null;
  expReturnHigh: number | null;
  riskLevel: string | null;
  confidence: number | null;
  isBacktest: boolean;
}

const NUM = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
};

export default function ListingAIPage() {
  const { t } = useI18n();
  const [ctx, setCtx] = useState<{
    sentiment: string;
    sentimentSource: string;
    comparableMedianPct: number | null;
    comparableCount: number | null;
    baseRatePct: number | null;
  } | null>(null);
  const [stored, setStored] = useState<StoredPred[] | null>(null);
  const [output, setOutput] = useState<ListingOutput | null>(null);
  const [busy, setBusy] = useState(false);

  // calculator inputs
  const [gmpPct, setGmpPct] = useState("");
  const [subTotal, setSubTotal] = useState("");
  const [subQib, setSubQib] = useState("");
  const [subRetail, setSubRetail] = useState("");
  const [valuationGapPct, setValuationGapPct] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [board, setBoard] = useState("MAINBOARD");

  useEffect(() => {
    fetch("/api/listing-ai")
      .then((r) => r.json())
      .then((d) => {
        setCtx(d.marketContext);
        setStored(d.predictions ?? []);
      })
      .catch(() => {
        setCtx(null);
        setStored([]);
      });
  }, []);

  const run = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/listing-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gmpPct: NUM(gmpPct),
          subTotal: NUM(subTotal),
          subQib: NUM(subQib),
          subRetail: NUM(subRetail),
          valuationGapPct: NUM(valuationGapPct),
          sentiment: sentiment || null,
          board,
        }),
      });
      const d = await r.json();
      setOutput(d.output ?? null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionTitle
        title={t("listing_ai_title")}
        sub={t("listing_ai_sub")}
      />

      {/* Market context actually used by the model */}
      {ctx && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricCard label="Sentiment" value={ctx.sentiment.replace("_", " ")} hint={ctx.sentimentSource} />
          <MetricCard label="Comparable median" value={ctx.comparableMedianPct != null ? fmtPct(ctx.comparableMedianPct, 1) : "—"} hint={`${ctx.comparableCount ?? 0} recent IPOs`} />
          <MetricCard label="Base rate" value={ctx.baseRatePct != null ? `${(ctx.baseRatePct * 100).toFixed(0)}%` : "—"} hint="share listing positive" />
          <MetricCard label="Model" value="v1.0" hint="fixed weights, no hidden tuning" />
        </div>
      )}

      {/* Calculator */}
      <Card className="p-4">
        <h3 className="text-sm font-extrabold text-[#16264A]">{t("try_calculator")}</h3>
        <p className="mt-1 text-xs text-slate-500">
          Enter pre-listing data only (GMP, subscription, valuation gap). Leave a field blank if unknown — the model
          shows exactly which factors were used and which were missing. Nothing you type here is stored.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className="text-xs font-semibold text-slate-600">
            GMP % of price
            <input value={gmpPct} onChange={(e) => setGmpPct(e.target.value)} inputMode="decimal" placeholder="e.g. 12" className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Total sub (x)
            <input value={subTotal} onChange={(e) => setSubTotal(e.target.value)} inputMode="decimal" placeholder="e.g. 8.5" className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            QIB sub (x)
            <input value={subQib} onChange={(e) => setSubQib(e.target.value)} inputMode="decimal" placeholder="e.g. 12" className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Retail sub (x)
            <input value={subRetail} onChange={(e) => setSubRetail(e.target.value)} inputMode="decimal" placeholder="optional" className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Valuation gap %
            <input value={valuationGapPct} onChange={(e) => setValuationGapPct(e.target.value)} inputMode="decimal" placeholder="+ = costlier" className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Board
            <select value={board} onChange={(e) => setBoard(e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal">
              <option value="MAINBOARD">MAINBOARD</option>
              <option value="SME">SME</option>
            </select>
          </label>
          <label className="col-span-2 text-xs font-semibold text-slate-600 sm:col-span-1">
            Sentiment
            <select value={sentiment} onChange={(e) => setSentiment(e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal">
              <option value="">auto (live context)</option>
              <option value="RISK_ON">RISK ON</option>
              <option value="NEUTRAL">NEUTRAL</option>
              <option value="RISK_OFF">RISK OFF</option>
            </select>
          </label>
          <button
            onClick={run}
            disabled={busy}
            className="col-span-2 mt-4 rounded bg-[#C8102E] px-4 py-2 text-[13px] font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50 sm:col-span-1 sm:mt-[22px]"
          >
            {busy ? "Computing…" : "Predict listing"}
          </button>
        </div>

        {output && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="grid items-center gap-4 md:grid-cols-3">
              <ProbGauge prob={output.probPositive} />
              <div className="text-sm">
                <div className="text-slate-600">{t("expected_range")}</div>
                <div className="text-lg font-extrabold text-[#16264A]">
                  {output.expReturnLow != null ? `${fmtPct(output.expReturnLow, 0)} → ${fmtPct(output.expReturnHigh, 0)}` : "withheld (no anchor data)"}
                </div>
                <div className="mt-1">{t("confidence")}: <b>{Math.round(output.confidence)}%</b></div>
                <div className="mt-2"><RiskBadge level={output.riskLevel} /></div>
              </div>
              <div className="text-xs text-slate-600">
                Composite: <b>{output.compositeScore != null ? output.compositeScore.toFixed(1) : "—"}</b>/100 · model {output.model} {output.version}
                {output.warnings.map((w, i) => (
                  <div key={i} className="mt-1 rounded bg-amber-50 p-1.5 text-[11px] text-amber-800">⚠ {w}</div>
                ))}
              </div>
            </div>

            {/* Factor transparency table */}
            <h4 className="mt-4 text-xs font-extrabold uppercase tracking-wide text-slate-500">{t("factors_used")}</h4>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-500">
                    <th className="py-1.5 pr-3">Factor</th>
                    <th className="py-1.5 pr-3">Weight</th>
                    <th className="py-1.5 pr-3">Score (0-100)</th>
                    <th className="py-1.5 pr-3">Contribution</th>
                    <th className="py-1.5 pr-3">Data status</th>
                    <th className="py-1.5">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {output.factors.map((f) => (
                    <tr key={f.key} className="border-b border-slate-100">
                      <td className="py-1.5 pr-3 font-bold capitalize text-[#16264A]">{f.key}</td>
                      <td className="py-1.5 pr-3">{(f.weight * 100).toFixed(0)}%</td>
                      <td className="py-1.5 pr-3">{f.score != null ? f.score.toFixed(0) : "—"}</td>
                      <td className="py-1.5 pr-3">{f.contribution != null ? f.contribution.toFixed(1) : "—"}</td>
                      <td className="py-1.5 pr-3">{f.status.replace("_", " ")}</td>
                      <td className="py-1.5 text-slate-500">{f.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-slate-700">
              {output.rationale.map((r, i) => (
                <li key={i}>· {r}</li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Stored live predictions */}
      <Card className="p-4">
        <h3 className="text-sm font-extrabold text-[#16264A]">{t("stored_predictions")}</h3>
        <p className="mt-1 text-xs text-slate-500">
          Every live prediction is stored BEFORE the listing date with an inputs snapshot — this is what the accuracy
          dashboard is measured against. Backtest rows are labelled.
        </p>
        {stored === null ? (
          <Loading />
        ) : stored.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">{t("no_data")}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-500">
                  <th className="py-1.5 pr-3">IPO</th>
                  <th className="py-1.5 pr-3">Board</th>
                  <th className="py-1.5 pr-3">P(positive)</th>
                  <th className="py-1.5 pr-3">Expected range</th>
                  <th className="py-1.5 pr-3">Confidence</th>
                  <th className="py-1.5 pr-3">Type</th>
                  <th className="py-1.5">Report</th>
                </tr>
              </thead>
              <tbody>
                {stored.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-bold text-[#16264A]">
                      <Link href={`/analysis/${p.ipo.slug}`} className="hover:underline">{p.ipo.name}</Link>
                      {p.ipo.isDemo && <span className="ml-1"><DemoBadge /></span>}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">{p.ipo.board}</td>
                    <td className="py-2 pr-3 font-bold">{p.probPositive != null ? `${(p.probPositive * 100).toFixed(0)}%` : "—"}</td>
                    <td className="py-2 pr-3">{p.expReturnLow != null ? `${fmtPct(p.expReturnLow, 0)} → ${fmtPct(p.expReturnHigh, 0)}` : "—"}</td>
                    <td className="py-2 pr-3">{p.confidence != null ? `${Math.round(p.confidence)}%` : "—"}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${p.isBacktest ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>
                        {p.isBacktest ? "BACKTEST" : "LIVE"}
                      </span>
                    </td>
                    <td className="py-2">
                      <Link href={`/analysis/${p.ipo.slug}`} className="text-xs font-semibold text-[#C8102E] hover:underline">{t("view_analysis")}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
