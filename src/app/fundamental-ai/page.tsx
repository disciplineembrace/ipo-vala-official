"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, VerdictBadge, ScoreBar } from "@/components/ui";

interface CategoryScore {
  key: string;
  score: number;
  max: number;
  status: string;
  missingInputs: string[];
  rationale: string;
}

interface FundamentalOutput {
  model: string;
  version: string;
  totalScore: number;
  maxAssessable: number;
  coverage: number;
  assessedScore: number | null;
  categories: CategoryScore[];
  missingData: string[];
  verdict: string;
  rationale: string[];
  redFlags: { flags: { id: string; severity: string; title: string; evidence: string; explanation: string }[]; highCount: number; mediumCount: number; lowCount: number };
}

interface Scorecard {
  id: number;
  ipo: { slug: string; name: string; board: string; sector: string; isDemo: boolean };
  totalScore: number;
  maxAssessable: number;
  coverage: number;
  verdict: string;
  categories: CategoryScore[];
  missingData: string[];
}

const NUM = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v);
  return isFinite(n) ? n : null;
};

const field = "mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal";

export default function FundamentalAIPage() {
  const { t } = useI18n();
  const [fw, setFw] = useState<{ weights: Record<string, number>; verdictRules: Record<string, string> } | null>(null);
  const [scorecards, setScorecards] = useState<Scorecard[] | null>(null);
  const [output, setOutput] = useState<FundamentalOutput | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/fundamental-ai")
      .then((r) => r.json())
      .then((d) => {
        setFw({ weights: d.framework?.maxWeights ?? {}, verdictRules: d.framework?.verdictRules ?? {} });
        setScorecards(d.scorecards ?? []);
      })
      .catch(() => {
        setFw(null);
        setScorecards([]);
      });
  }, []);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const numArr = (k: string): (number | null)[] | undefined => {
    const raw = form[k];
    if (!raw) return undefined;
    return raw.split(",").map((x) => NUM(x));
  };
  const sel = (k: string): string | null => (form[k] ? form[k] : null);

  const run = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/fundamental-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revenue: numArr("revenue"), pat: numArr("pat"), cfo: numArr("cfo"), receivables: numArr("receivables"),
          debt: NUM(form.debt ?? ""), equity: NUM(form.equity ?? ""), ebitda: NUM(form.ebitda ?? ""), roe: NUM(form.roe ?? ""),
          pe: NUM(form.pe ?? ""), peerPe: NUM(form.peerPe ?? ""),
          topCustomerPct: NUM(form.topCustomerPct ?? ""), top3CustomersPct: NUM(form.top3CustomersPct ?? ""),
          topSupplierPct: NUM(form.topSupplierPct ?? ""), relatedPartyTxnPct: NUM(form.relatedPartyTxnPct ?? ""),
          promoterHoldingPct: NUM(form.promoterHoldingPct ?? ""), pledgePct: NUM(form.pledgePct ?? ""),
          auditorChangedRecently: form.auditorChangedRecently ? form.auditorChangedRecently === "yes" : null,
          auditorTier: sel("auditorTier"), boardIndependent: form.boardIndependent ? form.boardIndependent === "yes" : null,
          orderBookToRevenue: NUM(form.orderBookToRevenue ?? ""), orderBookTrend: sel("orderBookTrend"),
          ordersApplicable: form.ordersApplicable ? form.ordersApplicable === "yes" : null,
          ofsPct: NUM(form.ofsPct ?? ""), freshForGrowthPct: NUM(form.freshForGrowthPct ?? ""),
          materialLitigation: sel("materialLitigation"), businessQuality: sel("businessQuality"),
          industryTailwind: sel("industryTailwind"), managementTrackRecord: sel("managementTrackRecord"),
          growthVisibility: sel("growthVisibility"),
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
      <SectionTitle title={t("fundamental_ai_title")} sub={t("fundamental_ai_sub")} />

      {/* Fixed 100-point framework */}
      {fw && (
        <Card className="p-4">
          <h3 className="text-sm font-extrabold text-[#16264A]">The fixed 100-point framework (v1.0 — never tuned in the background)</h3>
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-3 lg:grid-cols-4">
            {Object.entries(fw.weights).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between border-b border-slate-100 py-1">
                <span className="font-semibold capitalize text-slate-700">{k.replace(/([A-Z])/g, " $1").trim()}</span>
                <span className="font-extrabold text-[#16264A]">{v} pts</span>
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(fw.verdictRules).map(([k, v]) => (
              <div key={k} className="rounded bg-slate-50 p-2">
                <VerdictBadge verdict={k} />
                <div className="mt-1 text-slate-600">{v}</div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Calculator */}
      <Card className="p-4">
        <h3 className="text-sm font-extrabold text-[#16264A]">{t("try_calculator")}</h3>
        <p className="mt-1 text-xs text-slate-500">
          Enter figures from the RHP / annual report (₹ Cr unless noted). Financial arrays are oldest → newest (e.g. &quot;412, 530, 690&quot;).
          Anything left blank scores 0 and is listed under missing data — never estimated.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {([
            ["revenue", "Revenue FY-2,FY-1,FY0", "412, 530, 690"],
            ["pat", "PAT (₹ Cr)", "31, 48, 66"],
            ["cfo", "CFO (₹ Cr)", "18, 42, 55"],
            ["receivables", "Receivables (₹ Cr)", "90, 120, 160"],
            ["debt", "Debt FY0 (₹ Cr)", "120"],
            ["equity", "Equity FY0 (₹ Cr)", "300"],
            ["ebitda", "EBITDA FY0 (₹ Cr)", "98"],
            ["roe", "ROE FY0 %", "22"],
            ["pe", "P/E at issue price", "32"],
            ["peerPe", "Peer median P/E", "45"],
            ["topCustomerPct", "Top customer % rev", "38"],
            ["top3CustomersPct", "Top-3 customers % rev", "61"],
            ["topSupplierPct", "Top supplier %", "44"],
            ["relatedPartyTxnPct", "Related-party % rev", "9"],
            ["promoterHoldingPct", "Promoter hold %", "72"],
            ["pledgePct", "Pledge %", "0"],
            ["orderBookToRevenue", "Order book / revenue (x)", "2.4"],
            ["ofsPct", "OFS % of issue", "25"],
            ["freshForGrowthPct", "Fresh for growth %", "60"],
          ] as [string, string, string][]).map(([k, label, ph]) => (
            <label key={k} className="text-xs font-semibold text-slate-600">
              {label}
              <input value={form[k] ?? ""} onChange={(e) => set(k, e.target.value)} inputMode="decimal" placeholder={ph} className={field} />
            </label>
          ))}
          {([
            ["auditorChangedRecently", "Auditor changed recently?", [["yes", "Yes"], ["no", "No"]]],
            ["boardIndependent", "Board independent?", [["yes", "Yes"], ["no", "No"]]],
            ["ordersApplicable", "Order book applicable?", [["yes", "Yes"], ["no", "N/A (consumer/services)"]]],
          ] as [string, string, [string, string][]][]).map(([k, label, opts]) => (
            <label key={k} className="text-xs font-semibold text-slate-600">
              {label}
              <select value={form[k] ?? ""} onChange={(e) => set(k, e.target.value)} className={field}>
                <option value="">unknown</option>
                {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
          {([
            ["auditorTier", "Auditor tier", ["BIG", "MID", "SMALL"]],
            ["orderBookTrend", "Order book trend", ["GROWING", "FLAT", "DECLINING"]],
            ["materialLitigation", "Material litigation", ["NONE", "MINOR", "SIGNIFICANT", "MAJOR"]],
            ["businessQuality", "Business quality", ["A", "B", "C", "D"]],
            ["industryTailwind", "Industry trend", ["STRONG", "MILD", "FLAT", "HEADWIND"]],
            ["managementTrackRecord", "Mgmt track record", ["A", "B", "C", "D"]],
            ["growthVisibility", "Growth visibility", ["A", "B", "C", "D"]],
          ] as [string, string, string[]][]).map(([k, label, opts]) => (
            <label key={k} className="text-xs font-semibold text-slate-600">
              {label}
              <select value={form[k] ?? ""} onChange={(e) => set(k, e.target.value)} className={field}>
                <option value="">unknown</option>
                {opts.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          ))}
          <button
            onClick={run}
            disabled={busy}
            className="mt-4 rounded bg-[#C8102E] px-4 py-2 text-[13px] font-extrabold text-white hover:bg-[#a50d26] disabled:opacity-50 sm:mt-[22px]"
          >
            {busy ? "Scoring…" : "Score company"}
          </button>
        </div>

        {output && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-3xl font-black text-[#16264A]">
                  {output.totalScore.toFixed(1)}<span className="text-base font-bold text-slate-400"> / 100</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  assessable: {output.maxAssessable.toFixed(0)} pts (coverage {output.coverage.toFixed(0)}%)
                  {output.assessedScore != null && <> · normalised: <b>{output.assessedScore.toFixed(1)}</b></>}
                </div>
              </div>
              <VerdictBadge verdict={output.verdict} />
            </div>
            <div className="mt-3 space-y-2">
              {output.categories.map((c) => (
                <div key={c.key} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 text-[11px] font-semibold capitalize text-slate-600">{c.key.replace(/([A-Z])/g, " $1").trim()}</span>
                  <ScoreBar score={c.score} max={c.max} missing={c.status === "DATA_UNAVAILABLE"} />
                  <span className="w-14 shrink-0 text-right text-[11px] text-slate-500">{c.score.toFixed(0)}/{c.max}</span>
                </div>
              ))}
            </div>
            {output.redFlags.flags.length > 0 && (
              <div className="mt-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">{t("red_flags")}</h4>
                {output.redFlags.flags.map((f) => (
                  <div key={f.id} className={`mt-1.5 rounded border p-2 text-xs ${f.severity === "HIGH" ? "border-[#C8102E] bg-red-50" : f.severity === "MEDIUM" ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"}`}>
                    <b>{f.severity}: {f.title}</b>
                    <div className="text-slate-600">{f.evidence}</div>
                    <div className="text-slate-500">{f.explanation}</div>
                  </div>
                ))}
              </div>
            )}
            {output.missingData.length > 0 && (
              <div className="mt-3 text-xs text-slate-500">
                <b>{t("missing_data")}:</b> {output.missingData.join(" · ")}
              </div>
            )}
            <ul className="mt-3 space-y-1 text-xs text-slate-700">
              {output.rationale.map((r, i) => <li key={i}>· {r}</li>)}
            </ul>
          </div>
        )}
      </Card>

      {/* Stored scorecards */}
      <Card className="p-4">
        <h3 className="text-sm font-extrabold text-[#16264A]">Stored scorecards (computed from researched filings data)</h3>
        {scorecards === null ? (
          <Loading />
        ) : scorecards.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">{t("no_data")}</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {scorecards.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/analysis/${s.ipo.slug}`} className="text-[13px] font-bold text-[#16264A] hover:underline">
                    {s.ipo.name}{s.ipo.isDemo && <span className="ml-1 text-[10px] font-bold text-amber-600">DEMO</span>}
                  </Link>
                  <VerdictBadge verdict={s.verdict} />
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs">
                  <span className="text-lg font-black text-[#16264A]">{s.totalScore.toFixed(0)}</span>
                  <span className="text-slate-400">/100 · coverage {s.coverage.toFixed(0)}%</span>
                </div>
                <div className="mt-2 space-y-1">
                  {(s.categories as CategoryScore[]).slice(0, 12).map((c) => (
                    <div key={c.key} className="flex items-center gap-2">
                      <span className="w-24 shrink-0 text-[10px] font-semibold text-slate-500">{c.key}</span>
                      <ScoreBar score={c.score} max={c.max} missing={c.status === "DATA_UNAVAILABLE"} />
                      <span className="w-10 shrink-0 text-right text-[10px] text-slate-400">{c.score.toFixed(0)}/{c.max}</span>
                    </div>
                  ))}
                </div>
                {s.missingData.length > 0 && (
                  <div className="mt-2 text-[10px] text-slate-400">Missing: {s.missingData.slice(0, 5).join(" · ")}{s.missingData.length > 5 ? ` +${s.missingData.length - 5} more` : ""}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-extrabold text-[#16264A]">{t("sources_title")}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Scored inputs come only from RHP/DRHP financial statements, annual reports and exchange filings, each
          evidence row carrying a source, date and verification label. Where a filing figure could not be confirmed,
          the input is left out of the score and shown under missing data.
        </p>
      </Card>
    </div>
  );
}
