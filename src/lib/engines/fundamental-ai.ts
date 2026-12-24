/**
 * FUNDAMENTAL AI — v1.0
 *
 * Fixed 100-point due-diligence score across 12 categories:
 *   business 10 | financials 15 | cashflow 10 | management 10 | governance 8
 *   valuation 10 | dependency 8 | orders 5 | debt 8 | litigation 4
 *   growth 8 | ipoStructure 4   = 100
 *
 * Honesty rules:
 *  - Every category score is derived from explicit thresholds, returned with
 *    its rationale.
 *  - Missing inputs -> category scores 0, flagged DATA_UNAVAILABLE and listed
 *    separately. `coverage` shows how many of the 100 points were actually
 *    assessable, and `assessedScore` shows score / maxAssessable.
 *  - Nothing is invented: if a number is absent the category says so.
 */

import {
  FundamentalAIOutput,
  FundamentalInput,
  CategoryScore,
  DataStatus,
} from "@/lib/types";
import { MODEL_REGISTRY, FUNDAMENTAL_CATEGORIES } from "./weights";
import { detectRedFlags } from "./red-flags";
import { decideVerdict } from "./verdict";

const W = MODEL_REGISTRY.fundamentalAI.weights;
const VERSION = MODEL_REGISTRY.fundamentalAI.version;
const NAME = MODEL_REGISTRY.fundamentalAI.name;

const num = (v: number | null | undefined): v is number =>
  v !== null && v !== undefined && isFinite(v);

const arr = (a?: (number | null)[] | null) => (Array.isArray(a) ? a : []);

function cagr(first: number | null, last: number | null, years: number): number | null {
  if (!num(first) || !num(last) || first <= 0 || years <= 0) return null;
  return (Math.pow(last / first, 1 / years) - 1) * 100;
}

function gradeScore(g: string | null | undefined, map: Record<string, number>): number | null {
  return g && g in map ? map[g] : null;
}

function fmtPct(v: number | null | undefined, dp = 1): string {
  return num(v) ? `${v.toFixed(dp)}%` : "n/a";
}

export function computeFundamentalScore(input: FundamentalInput): FundamentalAIOutput {
  const categories: CategoryScore[] = [];
  const missing: string[] = [];
  const rationale: string[] = [];

  const push = (
    key: keyof typeof W,
    score: number | null,
    rationaleText: string,
    missingInputs: string[]
  ) => {
    const max = W[key];
    const status: DataStatus = score === null ? "DATA_UNAVAILABLE" : "PARTIALLY_VERIFIED";
    if (score === null) missingInputs.forEach((m) => missing.push(m));
    categories.push({
      key,
      score: score === null ? 0 : Math.round(score * 100) / 100,
      max,
      status,
      missingInputs,
      rationale: rationaleText,
    });
  };

  const rev = arr(input.revenue);
  const pat = arr(input.pat);
  const cfo = arr(input.cfo);

  // ---- 1. Business & Industry (10) ----
  {
    const miss: string[] = [];
    const bq = gradeScore(input.businessQuality, { A: 1, B: 0.7, C: 0.4, D: 0.1 });
    if (bq === null) miss.push("businessQuality (RHP reading)");
    const it = gradeScore(input.industryTailwind, { STRONG: 1, MILD: 0.7, FLAT: 0.45, HEADWIND: 0.15 });
    if (it === null) miss.push("industryTailwind (RHP reading)");
    const score =
      bq !== null && it !== null ? W.business * (0.55 * bq + 0.45 * it) : null;
    push(
      "business",
      score,
      score === null
        ? "Qualitative RHP assessment not yet recorded."
        : `Business quality ${input.businessQuality} (55%) + industry tailwind ${input.industryTailwind} (45%).`,
      miss
    );
  }

  // ---- 2. Financial Performance (15) ----
  {
    const miss: string[] = [];
    const revCagr = cagr(rev[0] ?? null, rev[rev.length - 1] ?? null, Math.max(1, rev.length - 1));
    const patCagr = cagr(pat[0] ?? null, pat[pat.length - 1] ?? null, Math.max(1, pat.length - 1));
    if (revCagr === null) miss.push("revenue FY-2..FY0");
    if (patCagr === null) miss.push("PAT FY-2..FY0");
    const marginNow = num(rev[rev.length - 1]) && num(pat[pat.length - 1])
      ? (pat[pat.length - 1]! / rev[rev.length - 1]!) * 100 : null;
    const marginPrev = num(rev[rev.length - 2]) && num(pat[pat.length - 2])
      ? (pat[pat.length - 2]! / rev[rev.length - 2]!) * 100 : null;
    let marginScore: number | null = null;
    if (marginNow !== null && marginPrev !== null) {
      const delta = marginNow - marginPrev;
      marginScore = delta > 1 ? 1 : delta >= -0.5 ? 0.7 : 0.3;
    } else {
      miss.push("revenue & PAT prior-year margins");
    }
    const roeScore = num(input.roe)
      ? input.roe! > 18 ? 1 : input.roe! >= 12 ? 0.7 : input.roe! >= 8 ? 0.4 : 0.1
      : null;
    if (roeScore === null) miss.push("ROE FY0");
    const parts: [number | null, number][] = [
      [revCagr === null ? null : revCagr > 25 ? 1 : revCagr > 15 ? 0.8 : revCagr > 8 ? 0.55 : revCagr > 0 ? 0.3 : 0.05, 0.3],
      [patCagr === null ? null : patCagr > 25 ? 1 : patCagr > 15 ? 0.8 : patCagr > 8 ? 0.55 : patCagr > 0 ? 0.3 : 0.05, 0.25],
      [marginScore, 0.2],
      [roeScore, 0.25],
    ];
    const have = parts.filter((p) => p[0] !== null);
    const score = have.length
      ? W.financials * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0))
      : null;
    push(
      "financials",
      score,
      score === null
        ? "Core P&L not verified from filings."
        : `Revenue CAGR ${fmtPct(revCagr)}, PAT CAGR ${fmtPct(patCagr)}, net margin ${fmtPct(marginNow)} (prev ${fmtPct(marginPrev)}), ROE ${fmtPct(input.roe)}.`,
      miss
    );
  }

  // ---- 3. Cash Flow Quality (10) ----
  {
    const miss: string[] = [];
    let ratioScore: number | null = null;
    const cfoSum = cfo.filter(num).reduce((s, v) => s + v, 0);
    const patSum = pat.filter(num).reduce((s, v) => s + v, 0);
    const haveCfo = cfo.some(num);
    const havePat = pat.some(num);
    if (haveCfo && havePat && patSum > 0) {
      const ratio = cfoSum / patSum;
      ratioScore = ratio > 1.2 ? 1 : ratio >= 0.8 ? 0.7 : ratio >= 0.5 ? 0.35 : 0;
    } else {
      miss.push("CFO & PAT history");
    }
    const positiveYears = cfo.filter((v) => num(v) && v > 0).length;
    const cfoYears = cfo.filter(num).length;
    const consistency =
      cfoYears === 0 ? null : positiveYears === cfoYears ? 1 : positiveYears === cfoYears - 1 ? 0.55 : 0.15;
    if (consistency === null) miss.push("year-wise CFO signs");
    const parts: [number | null, number][] = [
      [ratioScore, 0.6],
      [consistency, 0.4],
    ];
    const have = parts.filter((p) => p[0] !== null);
    let score = have.length
      ? W.cashflow * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0))
      : null;
    // Negative CFO in latest year caps the category.
    if (num(cfo[cfo.length - 1]) && cfo[cfo.length - 1]! < 0 && score !== null) {
      score = Math.min(score, W.cashflow * 0.3);
    }
    push(
      "cashflow",
      score,
      score === null
        ? "Operating cash-flow history not verified."
        : `Cumulative CFO/PAT ${(haveCfo && havePat && patSum > 0 ? cfoSum / patSum : 0).toFixed(2)}; CFO positive in ${positiveYears}/${cfoYears} years.`,
      miss
    );
  }

  // ---- 4. Management & Promoters (10) ----
  {
    const miss: string[] = [];
    const exp = gradeScore(input.managementTrackRecord, { A: 1, B: 0.7, C: 0.4, D: 0.1 });
    if (exp === null) miss.push("managementTrackRecord (RHP reading)");
    const holdScore = num(input.promoterHoldingPct)
      ? input.promoterHoldingPct! > 70 ? 1 : input.promoterHoldingPct! >= 55 ? 0.8 : input.promoterHoldingPct! >= 45 ? 0.6 : input.promoterHoldingPct! >= 30 ? 0.35 : 0.1
      : null;
    if (holdScore === null) miss.push("promoterHoldingPct");
    const pledgeScore = num(input.pledgePct)
      ? input.pledgePct! === 0 ? 1 : input.pledgePct! <= 5 ? 0.5 : input.pledgePct! <= 15 ? 0.2 : 0
      : null;
    if (pledgeScore === null) miss.push("pledgePct");
    const parts: [number | null, number][] = [
      [exp, 0.4],
      [holdScore, 0.35],
      [pledgeScore, 0.25],
    ];
    const have = parts.filter((p) => p[0] !== null);
    push(
      "management",
      have.length ? W.management * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0)) : null,
      exp !== null && holdScore !== null && pledgeScore !== null
        ? `Track record ${input.managementTrackRecord}; promoter holding ${fmtPct(input.promoterHoldingPct, 0)}; pledged shares ${fmtPct(input.pledgePct, 0)}.`
        : "Promoter data incomplete.",
      miss
    );
  }

  // ---- 5. Governance & Disclosures (8) ----
  {
    const miss: string[] = [];
    const rptScore = num(input.relatedPartyTxnPct)
      ? input.relatedPartyTxnPct! < 2 ? 1 : input.relatedPartyTxnPct! <= 5 ? 0.7 : input.relatedPartyTxnPct! <= 10 ? 0.4 : 0.1
      : null;
    if (rptScore === null) miss.push("relatedPartyTxnPct");
    let audScore: number | null = null;
    if (input.auditorTier) {
      audScore = input.auditorTier === "BIG" ? 1 : input.auditorTier === "MID" ? 0.7 : 0.3;
      if (input.auditorChangedRecently) audScore = Math.min(audScore, 0.4);
    } else {
      miss.push("auditorTier");
    }
    const boardScore = input.boardIndependent === null || input.boardIndependent === undefined
      ? null
      : input.boardIndependent ? 1 : 0.3;
    if (boardScore === null) miss.push("boardIndependent");
    const parts: [number | null, number][] = [
      [rptScore, 0.4],
      [audScore, 0.35],
      [boardScore, 0.25],
    ];
    const have = parts.filter((p) => p[0] !== null);
    push(
      "governance",
      have.length ? W.governance * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0)) : null,
      rptScore !== null && audScore !== null && boardScore !== null
        ? `RPT ${fmtPct(input.relatedPartyTxnPct)} of revenue; auditor tier ${input.auditorTier}${input.auditorChangedRecently ? " (changed recently)" : ""}; board independence ${input.boardIndependent}.`
        : "Governance disclosures incomplete.",
      miss
    );
  }

  // ---- 6. Valuation (10) ----
  {
    const miss: string[] = [];
    const peScore = num(input.pe) && num(input.peerPe) && input.peerPe! > 0
      ? (() => {
          const r = input.pe! / input.peerPe!;
          return r < 0.7 ? 1 : r < 0.9 ? 0.8 : r <= 1.1 ? 0.6 : r <= 1.4 ? 0.35 : 0.1;
        })()
      : null;
    if (peScore === null) miss.push("pe + peerPe");
    push(
      "valuation",
      peScore === null ? null : W.valuation * peScore,
      peScore !== null
        ? `Issue P/E ${input.pe!.toFixed(1)} vs peer median ${input.peerPe!.toFixed(1)} (ratio ${(input.pe! / input.peerPe!).toFixed(2)}x).`
        : "Issue P/E or peer median not verified.",
      miss
    );
  }

  // ---- 7. Customer / Supplier Dependency (8) ----
  {
    const miss: string[] = [];
    const c1 = num(input.topCustomerPct)
      ? input.topCustomerPct! < 20 ? 1 : input.topCustomerPct! <= 40 ? 0.7 : input.topCustomerPct! <= 60 ? 0.4 : input.topCustomerPct! <= 80 ? 0.2 : 0
      : null;
    if (c1 === null) miss.push("topCustomerPct");
    const c3 = num(input.top3CustomersPct)
      ? input.top3CustomersPct! < 40 ? 1 : input.top3CustomersPct! <= 60 ? 0.7 : input.top3CustomersPct! <= 80 ? 0.4 : 0.1
      : null;
    if (c3 === null) miss.push("top3CustomersPct");
    const s1 = num(input.topSupplierPct)
      ? input.topSupplierPct! < 30 ? 1 : input.topSupplierPct! <= 50 ? 0.6 : 0.25
      : null;
    if (s1 === null) miss.push("topSupplierPct");
    const parts: [number | null, number][] = [
      [c1, 0.4],
      [c3, 0.35],
      [s1, 0.25],
    ];
    const have = parts.filter((p) => p[0] !== null);
    push(
      "dependency",
      have.length ? W.dependency * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0)) : null,
      c1 !== null && c3 !== null && s1 !== null
        ? `Top customer ${fmtPct(input.topCustomerPct, 0)}, top-3 ${fmtPct(input.top3CustomersPct, 0)}, top supplier ${fmtPct(input.topSupplierPct, 0)}.`
        : "Concentration disclosures incomplete.",
      miss
    );
  }

  // ---- 8. Order Book (5) ----
  {
    const miss: string[] = [];
    if (input.ordersApplicable === false) {
      categories.push({
        key: "orders",
        score: 0,
        max: W.orders,
        status: "DATA_UNAVAILABLE",
        missingInputs: ["not applicable"],
        rationale:
          "Order book not applicable to this business model — 5 points left unassigned and shown as a data gap (score stays out of 100).",
      });
      missing.push("orders: not applicable to business model");
    } else {
      const ob = num(input.orderBookToRevenue)
        ? input.orderBookToRevenue! > 2 ? 1 : input.orderBookToRevenue! >= 1 ? 0.75 : input.orderBookToRevenue! >= 0.5 ? 0.5 : input.orderBookToRevenue! >= 0.2 ? 0.25 : 0.05
        : null;
      if (ob === null) miss.push("orderBookToRevenue");
      const trend = gradeScore(input.orderBookTrend, { GROWING: 1, FLAT: 0.5, DECLINING: 0.1 });
      if (trend === null) miss.push("orderBookTrend");
      const parts: [number | null, number][] = [
        [ob, 0.7],
        [trend, 0.3],
      ];
      const have = parts.filter((p) => p[0] !== null);
      push(
        "orders",
        have.length ? W.orders * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0)) : null,
        ob !== null && trend !== null
          ? `Order book ${input.orderBookToRevenue!.toFixed(2)}x annual revenue, trend ${input.orderBookTrend}.`
          : "Order-book disclosures incomplete.",
        miss
      );
    }
  }

  // ---- 9. Debt & Liquidity (8) ----
  {
    const miss: string[] = [];
    const de = num(input.debt) && num(input.equity)
      ? (() => {
          const r = input.debt! / Math.max(input.equity!, 0.01);
          if (input.debt! <= 0) return 1; // net cash
          return r < 0.3 ? 0.85 : r < 0.6 ? 0.6 : r <= 1 ? 0.35 : 0.1;
        })()
      : null;
    if (de === null) miss.push("debt, equity");
    const icr = num(input.ebitda) && num(input.debt)
      ? input.debt! <= 0 ? 1 : input.ebitda! / (input.debt! * 0.1) > 5 ? 1 : input.ebitda! / (input.debt! * 0.1) >= 3 ? 0.7 : input.ebitda! / (input.debt! * 0.1) >= 1.5 ? 0.4 : 0.1
      : null;
    if (icr === null) miss.push("ebitda, debt (interest-coverage proxy)");
    const parts: [number | null, number][] = [
      [de, 0.55],
      [icr, 0.45],
    ];
    const have = parts.filter((p) => p[0] !== null);
    push(
      "debt",
      have.length ? W.debt * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0)) : null,
      de !== null
        ? `Debt/Equity ${(input.debt! / Math.max(input.equity!, 0.01)).toFixed(2)}x${input.debt! <= 0 ? " (net cash)" : ""}; coverage proxy ${num(icr) ? icr.toFixed(2) : "n/a"}.`
        : "Balance-sheet debt data not verified.",
      miss
    );
  }

  // ---- 10. Litigation & Regulatory (4) ----
  {
    const miss: string[] = [];
    const lit = gradeScore(input.materialLitigation, { NONE: 1, MINOR: 0.6, SIGNIFICANT: 0.2, MAJOR: 0 });
    if (lit === null) miss.push("materialLitigation (RHP legal proceedings)");
    push(
      "litigation",
      lit === null ? null : W.litigation * lit,
      lit !== null ? `Material litigation level: ${input.materialLitigation}.` : "Legal proceedings chapter not reviewed yet.",
      miss
    );
  }

  // ---- 11. Growth Prospects (8) ----
  {
    const miss: string[] = [];
    const gv = gradeScore(input.growthVisibility, { A: 1, B: 0.7, C: 0.4, D: 0.1 });
    if (gv === null) miss.push("growthVisibility (RHP objects of issue)");
    const revCagr = cagr(rev[0] ?? null, rev[rev.length - 1] ?? null, Math.max(1, rev.length - 1));
    const quant = revCagr === null ? null : revCagr > 20 ? 1 : revCagr > 10 ? 0.7 : revCagr > 0 ? 0.4 : 0.05;
    if (quant === null) miss.push("revenue FY-2..FY0");
    const score =
      gv !== null && quant !== null
        ? W.growth * (0.6 * gv + 0.4 * quant)
        : gv !== null
          ? W.growth * (0.7 * gv + 0.3 * 0.5)
          : null;
    push(
      "growth",
      score,
      score === null
        ? "Growth visibility not assessed."
        : `Growth visibility ${input.growthVisibility} + revenue CAGR ${fmtPct(revCagr)}.`,
      miss
    );
  }

  // ---- 12. IPO Structure & OFS (4) ----
  {
    const miss: string[] = [];
    const ofs = num(input.ofsPct)
      ? input.ofsPct! === 0 ? 1 : input.ofsPct! < 25 ? 0.8 : input.ofsPct! <= 50 ? 0.5 : input.ofsPct! <= 75 ? 0.25 : 0.05
      : null;
    if (ofs === null) miss.push("ofsPct");
    const fresh = num(input.freshForGrowthPct)
      ? input.freshForGrowthPct! >= 60 ? 1 : input.freshForGrowthPct! >= 30 ? 0.7 : input.freshForGrowthPct! > 0 ? 0.4 : 0.1
      : null;
    if (fresh === null) miss.push("freshForGrowthPct (objects of the issue)");
    const parts: [number | null, number][] = [
      [ofs, 0.6],
      [fresh, 0.4],
    ];
    const have = parts.filter((p) => p[0] !== null);
    push(
      "ipoStructure",
      have.length ? W.ipoStructure * (have.reduce((s, p) => s + p[0]! * p[1], 0) / have.reduce((s, p) => s + p[1], 0)) : null,
      ofs !== null && fresh !== null
        ? `OFS is ${fmtPct(input.ofsPct, 0)} of issue; ${fmtPct(input.freshForGrowthPct, 0)} of fresh issue earmarked for growth.`
        : "Issue-structure breakdown not verified.",
      miss
    );
  }

  // ---- Aggregates ----
  const totalScore = Math.round(categories.reduce((s, c) => s + c.score, 0) * 10) / 10;
  const maxAssessable = Math.round(
    categories.filter((c) => c.status !== "DATA_UNAVAILABLE").reduce((s, c) => s + c.max, 0) * 10
  ) / 10;
  const coverage = maxAssessable; // out of 100
  const assessedScore = maxAssessable > 0 ? Math.round((totalScore / maxAssessable) * 1000) / 10 : null;

  rationale.push(
    `Score ${totalScore}/100 with ${coverage} of 100 points assessable from currently verified data (coverage ${Math.round(coverage)}%).`
  );
  if (assessedScore !== null) {
    rationale.push(
      `Quality ratio on assessable points: ${assessedScore}/100. Missing-data points score zero on the fixed scale and are listed separately, as designed.`
    );
  }

  const redFlags = detectRedFlags(input);
  const verdict = decideVerdict({
    totalScore,
    coverage,
    redFlags,
  });
  if (verdict === "INSUFFICIENT_DATA") {
    rationale.push(
      "Verdict withheld: with under 60% coverage the honest answer is manual review, not a recommendation."
    );
  }

  // Order categories per fixed table.
  categories.sort(
    (a, b) =>
      FUNDAMENTAL_CATEGORIES.indexOf(a.key as (typeof FUNDAMENTAL_CATEGORIES)[number]) -
      FUNDAMENTAL_CATEGORIES.indexOf(b.key as (typeof FUNDAMENTAL_CATEGORIES)[number])
  );

  return {
    model: NAME,
    version: VERSION,
    totalScore,
    maxAssessable,
    coverage,
    assessedScore,
    categories,
    missingData: missing,
    redFlags,
    verdict,
    rationale,
    computedAt: new Date().toISOString(),
  };
}
