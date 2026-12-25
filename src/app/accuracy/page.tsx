"use client";

import React, { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, MetricCard, CalibrationBars } from "@/components/ui";
import { fmtPct } from "@/lib/format";

interface Metrics {
  modelType: string;
  modelVersion: string;
  sampleSize: number;
  coverage: number;
  directionalAccuracy: number | null;
  precision: number | null;
  recall: number | null;
  mae: number | null;
  rmse: number | null;
  brier: number | null;
  calibration: { bin: string; predicted: number; actual: number; n: number }[];
  note: string;
}

interface Data {
  models: { name: string; version: string; modelType: string; notes: string | null; weights: string; active: boolean }[];
  liveMetrics: Metrics;
  backtestMetrics: Metrics;
  totals: { predictions: number; outcomes: number };
  longTerm: { activated: boolean; outcomesWithHorizonReturns: number; requiredOutcomes: number; note: string };
}

function pct(v: number | null, dp = 1): string {
  return v != null ? `${v.toFixed(dp)}%` : "—";
}

function MetricRow({ m }: { m: Metrics }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
      <MetricCard label="Directional acc." value={pct(m.directionalAccuracy)} hint={`n=${m.sampleSize}`} />
      <MetricCard label="Precision" value={pct(m.precision)} hint="predicted positive → listed positive" />
      <MetricCard label="Recall" value={pct(m.recall)} hint="positives correctly caught" />
      <MetricCard label="MAE" value={m.mae != null ? `${m.mae.toFixed(1)} pp` : "—"} hint="abs error, listing %" />
      <MetricCard label="RMSE" value={m.rmse != null ? `${m.rmse.toFixed(1)} pp` : "—"} hint="penalises big misses" />
      <MetricCard label="Brier" value={m.brier != null ? m.brier.toFixed(3) : "—"} hint="0 = perfect probability" />
      <MetricCard label="Coverage" value={pct(m.coverage, 0)} hint="predictions with outcomes" />
    </div>
  );
}

export default function AccuracyPage() {
  const { t } = useI18n();
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    fetch("/api/accuracy")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, []);

  return (
    <div className="space-y-4">
      <SectionTitle title={t("accuracy_title")} sub={t("accuracy_sub")} />

      {data === null ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard label="Stored predictions" value={String(data.totals.predictions)} hint="frozen before listing" />
            <MetricCard label="Recorded outcomes" value={String(data.totals.outcomes)} hint="verified from exchange" />
            <MetricCard label="Long-term model" value={data.longTerm.activated ? "ACTIVE" : "INACTIVE"} hint={`${data.longTerm.outcomesWithHorizonReturns}/${data.longTerm.requiredOutcomes} outcomes needed`} />
            <MetricCard label="Approach" value="Fixed weights" hint="no silent re-tuning" />
          </div>

          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">Live predictions — measured performance</h3>
            <p className="mt-1 text-[11px] text-slate-500">{data.liveMetrics.note}</p>
            <div className="mt-3">
              <MetricRow m={data.liveMetrics} />
            </div>
            {data.liveMetrics.calibration.length > 0 && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">{t("calibration")}</h4>
                  <div className="mt-2">
                    <CalibrationBars data={data.liveMetrics.calibration} />
                  </div>
                </div>
                <div className="text-xs leading-relaxed text-slate-600">
                  <b className="text-[#16264A]">How to read this:</b> a calibrated model says &quot;70% chance&quot; only where
                  roughly 70% of such IPOs actually listed positive. Directional accuracy counts sign agreement between
                  the expected range and the actual listing. MAE/RMSE are in percentage points of the listing gain —
                  smaller is better, and RMSE above MAE signals occasional large misses. All metrics update only when a
                  verified outcome is recorded; nothing is back-filled silently.
                </div>
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">Backtest predictions — historical replay (labelled)</h3>
            <p className="mt-1 text-[11px] text-slate-500">{data.backtestMetrics.note}</p>
            <div className="mt-3">
              <MetricRow m={data.backtestMetrics} />
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">Model registry (weights stored verbatim)</h3>
            <div className="mt-3 space-y-3">
              {data.models.map((m) => (
                <div key={`${m.name}-${m.version}`} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-extrabold text-[#16264A]">{m.name} {m.version}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${m.active ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-500"}`}>
                      {m.active ? "ACTIVE" : "INACTIVE"}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-slate-400">{m.modelType}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{m.notes}</p>
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[11px] font-semibold text-[#C8102E]">Show weights JSON</summary>
                    <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-[10px] text-slate-700">{JSON.stringify(JSON.parse(m.weights), null, 2)}</pre>
                  </details>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
              <b>Long-term model status:</b> {data.longTerm.note}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
