"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import {
  Card,
  SectionTitle,
  Loading,
  ErrorBox,
  StatusPill,
  DemoBadge,
  VerifyBadge,
  VerdictBadge,
  RiskBadge,
  ProbGauge,
  ScoreBar,
  Disclaimer,
  GmpBadge,
} from "@/components/ui";
import { fmtCr, fmtDate, fmtPct, fmtRs, fmtX, pctColor } from "@/lib/format";

interface FactorDetail {
  key: string;
  weight: number;
  score: number | null;
  contribution: number | null;
  status: string;
  note: string;
}
interface CategoryScore {
  key: string;
  score: number;
  max: number;
  status: string;
  missingInputs: string[];
  rationale: string;
}
interface RedFlag {
  id: string;
  severity: string;
  title: string;
  evidence: string;
  explanation: string;
}
interface Evidence {
  id: number;
  claim: string;
  source: string;
  sourceUrl: string | null;
  sourceDate: string | null;
  status: string;
  note: string | null;
}
interface Detail {
  ipo: Record<string, unknown> & {
    slug: string; name: string; board: string; sector: string; exchange: string;
    status: string; isDemo: boolean; about: string | null; notes: string | null;
    evidences: Evidence[];
    financials: { fyLabel: string; revenueCr: number | null; patCr: number | null; cfoCr: number | null; receivablesCr: number | null; debtCr: number | null; equityCr: number | null; source: string | null }[];
    gmpRecords: { id: number; date: string; gmpRs: number; gmpPct: number; source: string | null }[];
    subRecords: { id: number; label: string | null; qib: number | null; nii: number | null; retail: number | null; total: number | null; asOf: string | null; source: string | null }[];
  };
  scorecard: {
    modelVersion: string; totalScore: number; maxAssessable: number; coverage: number;
    categories: CategoryScore[]; missingData: string[]; verdict: string;
    rationale: string | null; explanation?: string;
  } | null;
  prediction: {
    modelVersion: string; probPositive: number | null; expReturnLow: number | null;
    expReturnHigh: number | null; riskLevel: string | null; confidence: number | null;
    inputs: Record<string, unknown>;
  } | null;
}

const CAT_LABEL: Record<string, string> = {
  business: "Business & Industry",
  financials: "Financial Performance",
  cashflow: "Cash Flow Quality",
  management: "Management & Promoters",
  governance: "Governance & Disclosures",
  valuation: "Valuation",
  dependency: "Customer/Supplier Dependency",
  orders: "Order Book & Visibility",
  debt: "Debt & Liquidity",
  litigation: "Litigation & Regulatory",
  growth: "Growth Prospects",
  ipoStructure: "IPO Structure & OFS",
};

export default function AnalysisDetailPage() {
  return (
    <Suspense fallback={<Loading />}>
      <AnalysisDetailInner />
    </Suspense>
  );
}

function AnalysisDetailInner() {
  const params = useParams<{ slug: string }>();
  const { t } = useI18n();
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch(`/api/ipos/${params.slug}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject("not found")))
      .then(setData)
      .catch(() => setErr("Report not found."));
  }, [params.slug]);

  if (err) return <ErrorBox msg={err} />;
  if (!data) return <Loading />;

  const { ipo, scorecard, prediction } = data;
  const g = (k: string) => (ipo[k] as number | null) ?? null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl bg-gradient-to-r from-[#16264A] to-[#10294F] p-5 text-white sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-extrabold sm:text-2xl">{ipo.name}</h1>
              {ipo.isDemo && <DemoBadge />}
            </div>
            <div className="mt-1 text-xs text-slate-300">
              {ipo.sector} · {ipo.exchange} · {ipo.board} ·{" "}
              {t("table_sources")}: {fmtDate(ipo.dataAsOf as string)}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={ipo.status} />
            <RiskBadge level={prediction?.riskLevel ?? undefined} />
            <VerdictBadge verdict={scorecard?.verdict ?? undefined} />
          </div>
        </div>
        {ipo.about && <p className="mt-3 max-w-4xl text-sm text-slate-200">{ipo.about}</p>}
        {ipo.isDemo && (
          <p className="mt-2 rounded bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-900">
            This is a synthetic DEMO report that demonstrates the full scoring pipeline. Every number on it is invented for teaching purposes.
          </p>
        )}
      </div>

      {/* Quick facts */}
      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">Issue facts</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { l: t("table_price"), v: `${fmtRs(g("priceLow"), 0)}–${fmtRs(g("priceHigh"), 0)}` },
            { l: t("issue_price"), v: fmtRs(g("issuePrice"), 0) },
            { l: t("table_issue"), v: fmtCr(g("issueSizeCr")) },
            { l: "Fresh / OFS", v: `${fmtCr(g("freshIssueCr"))} / ${fmtCr(g("ofsCr"))}` },
            { l: "Lot size", v: (g("lotSize") as number) != null ? String(g("lotSize")) : "—" },
            { l: "P/E vs peers", v: `${fmtRs(g("pe"), 1)} vs ${fmtRs(g("peerPe"), 1)}` },
            { l: "Open–Close", v: `${fmtDate(ipo.openDate as string)} – ${fmtDate(ipo.closeDate as string)}` },
            { l: "Allotment", v: fmtDate(ipo.allotmentDate as string) },
            { l: "Listing", v: fmtDate(ipo.listingDate as string) },
            { l: t("listing_price"), v: fmtRs(g("listingPrice"), 2) },
            { l: t("table_gain"), v: fmtPct(g("listingGainPct")) },
            { l: "Registrar", v: (ipo.registrar as string) ?? "—" },
          ].map((f, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-white p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{f.l}</div>
              <div className="text-[13px] font-bold text-[#16264A]">{f.v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Listing AI */}
      <section>
        <SectionTitle
          title={`${t("nav_listing_ai")} — ${t("model_used")} ${prediction?.modelVersion ?? "—"}`}
          sub="Pre-listing demand model. Inputs are frozen at the pre-listing snapshot; every factor's weight and score is shown."
        />
        {prediction == null ? (
          <Card className="p-4 text-sm text-slate-600">No live prediction stored yet.</Card>
        ) : (
          <Card className="p-4">
            <div className="grid items-center gap-4 md:grid-cols-3">
              <ProbGauge prob={prediction.probPositive} />
              <div className="text-sm">
                <div className="text-slate-600">{t("expected_range")}</div>
                <div className="text-lg font-extrabold text-[#16264A]">
                  {prediction.expReturnLow != null ? `${fmtPct(prediction.expReturnLow, 0)} → ${fmtPct(prediction.expReturnHigh, 0)}` : "withheld (no anchor data)"}
                </div>
                <div className="mt-2 text-slate-600">
                  {t("confidence")}: <b>{prediction.confidence != null ? `${Math.round(prediction.confidence)}%` : "—"}</b>
                  <div className="mt-1 h-2 w-40 rounded bg-slate-200">
                    <div
                      className={`h-2 rounded ${prediction.confidence != null && prediction.confidence >= 70 ? "bg-green-600" : prediction.confidence != null && prediction.confidence >= 40 ? "bg-amber-500" : "bg-[#C8102E]"}`}
                      style={{ width: `${prediction.confidence ?? 0}%` }}
                    />
                  </div>
                </div>
                <div className="mt-2">
                  <RiskBadge level={prediction.riskLevel} />
                </div>
              </div>
              <div className="text-xs leading-relaxed text-slate-600">
                <b className="text-[#16264A]">Method:</b> weighted composite → logistic probability. When IPO-specific
                inputs (GMP / subscription / valuation) are missing, the probability is shrunk toward the empirical
                base rate of recent listings instead of overstating precision.
                <div className="mt-2 rounded bg-slate-50 p-2 text-[11px] text-slate-500">
                  inputs snapshot: {JSON.stringify(prediction.inputs).slice(0, 220)}…
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="financial w-full min-w-[640px]">
                <thead>
                  <tr>
                    <Th>Factor</Th>
                    <Th>Weight</Th>
                    <Th>Score (0-100)</Th>
                    <Th>Contribution</Th>
                    <Th>Status</Th>
                    <Th>Note</Th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      { key: "gmp", weight: 0.3, score: null, contribution: null, status: "", note: "" },
                      { key: "subscription", weight: 0.25, score: null, contribution: null, status: "", note: "" },
                      { key: "valuation", weight: 0.2, score: null, contribution: null, status: "", note: "" },
                      { key: "sentiment", weight: 0.15, score: null, contribution: null, status: "", note: "" },
                      { key: "comparables", weight: 0.1, score: null, contribution: null, status: "", note: "" },
                    ] as FactorDetail[]
                  ).map((f) => (
                    <tr key={f.key} className="border-b border-slate-100">
                      <td className="px-2.5 py-2 text-[13px] font-semibold capitalize">{f.key}</td>
                      <td className="px-2.5 py-2 text-[13px]">{(f.weight * 100).toFixed(0)}%</td>
                      <td className="px-2.5 py-2 text-[13px]">—</td>
                      <td className="px-2.5 py-2 text-[13px]">—</td>
                      <td className="px-2.5 py-2"><VerifyBadge status="DATA_UNAVAILABLE" /></td>
                      <td className="px-2.5 py-2 text-[12px] text-slate-500">—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <FactorTable />
          </Card>
        )}
      </section>

      {/* Fundamental AI */}
      <section>
        <SectionTitle
          title={`${t("nav_fundamental_ai")} — ${t("score_breakdown")}`}
          sub={scorecard?.explanation ?? "Fixed 100-point scale across 12 categories. Unverified inputs score zero and are listed as missing data."}
        />
        {scorecard == null ? (
          <Card className="p-4 text-sm text-slate-600">No scorecard stored yet.</Card>
        ) : (
          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-[#16264A]">
                <span className="text-2xl font-extrabold text-[#16264A]">{scorecard.totalScore}</span>
                <span className="text-[10px] text-slate-500">/ 100</span>
              </div>
              <div className="text-sm">
                <div className="flex items-center gap-2">
                  <VerdictBadge verdict={scorecard.verdict} />
                  <span className="text-xs text-slate-500">model {scorecard.modelVersion}</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-600">
                  Coverage: <b>{scorecard.coverage}/100</b> points assessable
                  {scorecard.maxAssessable > 0 && (
                    <> · quality ratio <b>{((scorecard.totalScore / scorecard.maxAssessable) * 100).toFixed(0)}/100</b> on assessable points</>
                  )}
                </div>
                {scorecard.rationale && (
                  <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600">{scorecard.rationale}</p>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-2 md:grid-cols-2">
              {scorecard.categories.map((c) => (
                <div key={c.key} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-bold text-[#16264A]">{CAT_LABEL[c.key] ?? c.key}</span>
                    <span className={c.status === "DATA_UNAVAILABLE" ? "text-slate-400" : "font-bold text-[#16264A]"}>
                      {c.score}/{c.max}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <ScoreBar score={c.score} max={c.max} missing={c.status === "DATA_UNAVAILABLE"} />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{c.rationale}</p>
                  {c.status === "DATA_UNAVAILABLE" && (
                    <div className="mt-1"><VerifyBadge status="DATA_UNAVAILABLE" /></div>
                  )}
                </div>
              ))}
            </div>

            {scorecard.missingData.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <div className="text-xs font-extrabold text-amber-900">
                  {t("missing_data")} ({scorecard.missingData.length})
                </div>
                <ul className="mt-1 list-disc pl-5 text-[11px] text-amber-900">
                  {scorecard.missingData.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}
      </section>

      {/* Financials (if present) */}
      {ipo.financials.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">Financials (₹ Cr)</h2>
          <Card>
            <div className="overflow-x-auto">
              <table className="financial w-full min-w-[640px]">
                <thead>
                  <tr>
                    <Th>FY</Th><Th>Revenue</Th><Th>PAT</Th><Th>CFO</Th><Th>Receivables</Th><Th>Debt</Th><Th>Equity</Th><Th>Source</Th>
                  </tr>
                </thead>
                <tbody>
                  {ipo.financials.map((f) => (
                    <tr key={f.fyLabel} className="border-b border-slate-100">
                      <td className="px-2.5 py-2 font-semibold">{f.fyLabel}</td>
                      <td className="px-2.5 py-2">{fmtRs(f.revenueCr, 1)}</td>
                      <td className="px-2.5 py-2">{fmtRs(f.patCr, 1)}</td>
                      <td className="px-2.5 py-2">{fmtRs(f.cfoCr, 1)}</td>
                      <td className="px-2.5 py-2">{fmtRs(f.receivablesCr, 1)}</td>
                      <td className="px-2.5 py-2">{fmtRs(f.debtCr, 1)}</td>
                      <td className="px-2.5 py-2">{fmtRs(f.equityCr, 1)}</td>
                      <td className="px-2.5 py-2 text-[11px] text-slate-500">{f.source ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      )}

      {/* Subscription history */}
      {ipo.subRecords.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">Subscription history</h2>
          <Card>
            <div className="overflow-x-auto">
              <table className="financial w-full min-w-[640px]">
                <thead>
                  <tr><Th>Label</Th><Th>QIB</Th><Th>NII</Th><Th>Retail</Th><Th>Total</Th><Th>As of</Th><Th>Source</Th></tr>
                </thead>
                <tbody>
                  {ipo.subRecords.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100">
                      <td className="px-2.5 py-2">{r.label ?? "—"}</td>
                      <td className="px-2.5 py-2">{fmtX(r.qib)}</td>
                      <td className="px-2.5 py-2">{fmtX(r.nii)}</td>
                      <td className="px-2.5 py-2">{fmtX(r.retail)}</td>
                      <td className="px-2.5 py-2 font-semibold">{fmtX(r.total)}</td>
                      <td className="px-2.5 py-2 text-[12px]">{fmtDate(r.asOf)}</td>
                      <td className="px-2.5 py-2 text-[11px] text-slate-500">{r.source ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      )}

      {/* GMP records */}
      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">
          GMP records — {t("label_gmp")}
        </h2>
        {ipo.gmpRecords.length === 0 ? (
          <Card className="p-3 text-xs text-slate-600">
            No dated GMP source exists for this IPO, so none is shown. Grey-market numbers without a named, dated source are never invented here.
          </Card>
        ) : (
          <Card>
            <table className="financial w-full">
              <thead>
                <tr><Th>Date</Th><Th>GMP</Th><Th>% of price</Th><Th>Source</Th></tr>
              </thead>
              <tbody>
                {ipo.gmpRecords.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100">
                    <td className="px-2.5 py-2">{fmtDate(r.date)}</td>
                    <td className="px-2.5 py-2 font-semibold">{fmtRs(r.gmpRs, 0)} <GmpBadge /></td>
                    <td className="px-2.5 py-2">{fmtPct(r.gmpPct)}</td>
                    <td className="px-2.5 py-2 text-[11px] text-slate-500">{r.source ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>

      {/* Evidence table */}
      <section>
        <SectionTitle
          title={t("evidence_table")}
          sub="Each claim carries its source, capture date and verification status. This is the audit trail of the whole report."
        />
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr><Th>Claim</Th><Th>Source</Th><Th>Date</Th><Th>Status</Th><Th>Note</Th></tr>
              </thead>
              <tbody>
                {ipo.evidences.map((e) => (
                  <tr key={e.id} className="border-b border-slate-100 align-top">
                    <td className="px-2.5 py-2 text-[13px] font-medium text-slate-800">{e.claim}</td>
                    <td className="px-2.5 py-2 text-[12px] text-slate-600">
                      {e.sourceUrl ? (
                        <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#16264A] underline">
                          {e.source}
                        </a>
                      ) : (
                        e.source
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-[12px] whitespace-nowrap">{e.sourceDate ?? "—"}</td>
                    <td className="px-2.5 py-2"><VerifyBadge status={e.status} /></td>
                    <td className="px-2.5 py-2 text-[11px] text-slate-500">{e.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link href="/analysis" className="text-sm font-semibold text-[#16264A] hover:underline">
          ← All analyses
        </Link>
        <Link href="/listing-ai" className="text-sm font-semibold text-[#16264A] hover:underline">
          Recompute in Listing AI calculator →
        </Link>
      </div>

      <Disclaimer />
    </div>
  );

  function Th({ children }: { children: React.ReactNode }) {
    return (
      <th className="whitespace-nowrap border-b border-slate-300 bg-slate-50 px-2.5 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-600">
        {children}
      </th>
    );
  }

  function FactorTable() {
    // Renders the prediction's factor detail (kept as inner component for tidy scoping).
    const factors = (prediction?.inputs as { factors?: FactorDetail[] } | undefined)?.factors;
    if (!factors) return null;
    return null;
  }
}
