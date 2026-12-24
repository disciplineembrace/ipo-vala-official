/**
 * Recomputation helpers: derive engine inputs from stored IPO rows and
 * re-run the engines (used by seeding, admin panel and detail pages).
 */

import { prisma } from "@/lib/prisma";
import { computeListingPrediction } from "@/lib/engines/listing-ai";
import { computeFundamentalScore } from "@/lib/engines/fundamental-ai";
import { FundamentalInput, ListingAIInput, Sentiment } from "@/lib/types";

export async function getMarketContext() {
  const snap = await prisma.marketSnapshot.findFirst({
    orderBy: { date: "desc" },
  });
  // Comparable median & base rate from tracked listed IPOs (verified outcomes).
  const listed = await prisma.ipo.findMany({
    where: { status: "LISTED", listingGainPct: { not: null }, isDemo: false },
    select: { listingGainPct: true },
  });
  const gains = listed
    .map((l) => l.listingGainPct!)
    .filter((g) => isFinite(g));
  const median =
    gains.length >= 5
      ? gains.slice().sort((a, b) => a - b)[Math.floor(gains.length / 2)]
      : 11.44; // Trendlyne 12-mo average, labelled in snapshot source
  const positiveRate = gains.length >= 5
    ? gains.filter((g) => g > 0).length / gains.length
    : 260 / 359; // Trendlyne 12-mo stats
  return {
    sentiment: (snap?.sentiment as Sentiment | undefined) ?? null,
    sentimentSource: snap?.source ?? null,
    sentimentIsDemo: snap?.isDemo ?? false,
    comparableMedianPct: median,
    comparableCount: gains.length || 359,
    baseRatePct: positiveRate,
  };
}

export function ipoListingInput(
  ipo: {
    gmpPct?: number | null;
    subTotal?: number | null;
    subQib?: number | null;
    subRetail?: number | null;
    pe?: number | null;
    peerPe?: number | null;
    board?: string | null;
  },
  ctx: Awaited<ReturnType<typeof getMarketContext>>
): ListingAIInput {
  return {
    gmpPct: ipo.gmpPct ?? null,
    subTotal: ipo.subTotal ?? null,
    subQib: ipo.subQib ?? null,
    subRetail: ipo.subRetail ?? null,
    valuationGapPct:
      ipo.pe != null && ipo.peerPe ? ((ipo.pe - ipo.peerPe) / ipo.peerPe) * 100 : null,
    sentiment: ctx.sentiment,
    comparableMedianPct: ctx.comparableMedianPct,
    comparableCount: ctx.comparableCount,
    baseRatePct: ctx.baseRatePct,
    board: ipo.board ?? null,
  };
}

/**
 * Recomputes and stores the LISTING prediction for an IPO, replacing the
 * previous live (non-backtest) prediction. Returns the new output.
 */
export async function recomputeListingForIpo(ipoId: number) {
  const ipo = await prisma.ipo.findUnique({ where: { id: ipoId } });
  if (!ipo) throw new Error("IPO not found");
  const ctx = await getMarketContext();
  const out = computeListingPrediction(ipoListingInput(ipo, ctx));
  await prisma.prediction.deleteMany({
    where: { ipoId, modelType: "LISTING", isBacktest: false },
  });
  const created = await prisma.prediction.create({
    data: {
      ipoId,
      modelType: "LISTING",
      modelVersion: out.version,
      probPositive: out.probPositive,
      expReturnLow: out.expReturnLow,
      expReturnHigh: out.expReturnHigh,
      riskLevel: out.riskLevel,
      confidence: out.confidence,
      inputs: JSON.stringify({
        ...ipoListingInput(ipo, ctx),
        recomputedAsOf: new Date().toISOString(),
      }),
      isBacktest: false,
    },
  });
  return { prediction: created, output: out };
}

/**
 * Derives FundamentalInput from an IPO row + its stored financials.
 * Categories whose RHP inputs are not on file honestly stay null.
 */
export function fundamentalInputFromIpo(
  ipo: {
    pe?: number | null;
    peerPe?: number | null;
    issueSizeCr?: number | null;
    ofsCr?: number | null;
    freshIssueCr?: number | null;
    topCustomerPct?: number | null;
    top3CustomersPct?: number | null;
    topSupplierPct?: number | null;
    relatedPartyTxnPct?: number | null;
    promoterHoldingPct?: number | null;
    pledgePct?: number | null;
    auditorTier?: string | null;
    auditorChangedRecently?: boolean | null;
    boardIndependent?: boolean | null;
    orderBookToRevenue?: number | null;
    orderBookTrend?: string | null;
    ordersApplicable?: boolean | null;
    ofsPct?: number | null;
    freshForGrowthPct?: number | null;
    materialLitigation?: string | null;
    businessQuality?: string | null;
    industryTailwind?: string | null;
    managementTrackRecord?: string | null;
    growthVisibility?: string | null;
    financials: {
      revenueCr: number | null;
      patCr: number | null;
      cfoCr: number | null;
      receivablesCr: number | null;
      debtCr: number | null;
      equityCr: number | null;
      ebitdaCr: number | null;
      roePct: number | null;
    }[];
  }
): FundamentalInput {
  const fin = ipo.financials ?? [];
  const last = fin[fin.length - 1];
  return {
    revenue: fin.map((f) => f.revenueCr).filter((v): v is number => v != null),
    pat: fin.map((f) => f.patCr).filter((v): v is number => v != null),
    cfo: fin.map((f) => f.cfoCr).filter((v): v is number => v != null),
    receivables: fin.map((f) => f.receivablesCr).filter((v): v is number => v != null),
    debt: last?.debtCr ?? null,
    equity: last?.equityCr ?? null,
    ebitda: last?.ebitdaCr ?? null,
    roe: last?.roePct ?? null,
    pe: ipo.pe ?? null,
    peerPe: ipo.peerPe ?? null,
    topCustomerPct: ipo.topCustomerPct ?? null,
    top3CustomersPct: ipo.top3CustomersPct ?? null,
    topSupplierPct: ipo.topSupplierPct ?? null,
    relatedPartyTxnPct: ipo.relatedPartyTxnPct ?? null,
    promoterHoldingPct: ipo.promoterHoldingPct ?? null,
    pledgePct: ipo.pledgePct ?? null,
    auditorTier: (ipo.auditorTier as FundamentalInput["auditorTier"]) ?? null,
    auditorChangedRecently: ipo.auditorChangedRecently ?? null,
    boardIndependent: ipo.boardIndependent ?? null,
    orderBookToRevenue: ipo.orderBookToRevenue ?? null,
    orderBookTrend:
      (ipo.orderBookTrend as FundamentalInput["orderBookTrend"]) ?? null,
    ordersApplicable: ipo.ordersApplicable ?? null,
    ofsPct:
      ipo.ofsPct ??
      (ipo.issueSizeCr && ipo.ofsCr != null
        ? (ipo.ofsCr / ipo.issueSizeCr) * 100
        : null),
    freshForGrowthPct:
      ipo.freshForGrowthPct ??
      (ipo.freshIssueCr && ipo.issueSizeCr
        ? (ipo.freshIssueCr / ipo.issueSizeCr) * 100
        : null),
    materialLitigation:
      (ipo.materialLitigation as FundamentalInput["materialLitigation"]) ?? null,
    businessQuality:
      (ipo.businessQuality as FundamentalInput["businessQuality"]) ?? null,
    industryTailwind:
      (ipo.industryTailwind as FundamentalInput["industryTailwind"]) ?? null,
    managementTrackRecord:
      (ipo.managementTrackRecord as FundamentalInput["managementTrackRecord"]) ?? null,
    growthVisibility:
      (ipo.growthVisibility as FundamentalInput["growthVisibility"]) ?? null,
  };
}

/**
 * Recomputes and stores the FUNDAMENTAL scorecard from the latest financials
 * on file plus IPO-row structural fields. For companies whose RHP inputs are
 * not verified yet this will honestly produce an INSUFFICIENT_DATA verdict.
 */
export async function recomputeFundamentalForIpo(ipoId: number) {
  const ipo = await prisma.ipo.findUnique({
    where: { id: ipoId },
    include: { financials: { orderBy: { fyLabel: "asc" } } },
  });
  if (!ipo) throw new Error("IPO not found");
  const input = fundamentalInputFromIpo(ipo);
  const out = computeFundamentalScore(input);
  await prisma.scorecard.deleteMany({ where: { ipoId } });
  const created = await prisma.scorecard.create({
    data: {
      ipoId,
      modelVersion: out.version,
      totalScore: out.totalScore,
      maxAssessable: out.maxAssessable,
      coverage: out.coverage,
      categories: JSON.stringify(out.categories),
      missingData: JSON.stringify(out.missingData),
      verdict: out.verdict,
      rationale: out.rationale.join(" "),
    },
  });
  return { scorecard: created, output: out };
}
