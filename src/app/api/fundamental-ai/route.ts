import { NextResponse } from "next/server";
import { computeFundamentalScore } from "@/lib/engines/fundamental-ai";
import { MODEL_REGISTRY, FUNDAMENTAL_CATEGORIES } from "@/lib/engines/weights";
import { prisma } from "@/lib/prisma";
import { FundamentalInput } from "@/lib/types";

const numOrNull = (v: unknown): number | null =>
  typeof v === "number" && isFinite(v) ? v : null;
const arrOrNull = (v: unknown): (number | null)[] | null =>
  Array.isArray(v)
    ? v.map((x) => (typeof x === "number" && isFinite(x) ? x : null))
    : null;
const gradeOrNull = (v: unknown, allowed: string[]): string | null =>
  typeof v === "string" && allowed.includes(v) ? v : null;

/** GET /api/fundamental-ai — framework definition + stored scorecards. */
export async function GET() {
  const scorecards = await prisma.scorecard.findMany({
    include: { ipo: { select: { slug: true, name: true, board: true, isDemo: true, sector: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    framework: {
      model: MODEL_REGISTRY.fundamentalAI,
      categories: FUNDAMENTAL_CATEGORIES,
      maxWeights: MODEL_REGISTRY.fundamentalAI.weights,
      verdictRules: {
        APPLY: "score >= 70 AND no HIGH red flags AND >= 60 of 100 points assessable",
        CONSIDER: "score 50-70, or score >= 70 with a HIGH red flag (capped)",
        AVOID: "score < 50, or 2+ HIGH red flags, or MAJOR regulatory proceedings",
        INSUFFICIENT_DATA: "fewer than 60 of 100 points assessable — manual review required",
      },
    },
    scorecards: scorecards.map((s) => ({
      ...s,
      categories: JSON.parse(s.categories),
      missingData: JSON.parse(s.missingData),
    })),
  });
}

/**
 * POST /api/fundamental-ai — transparent 100-point scoring calculator.
 * Accepts RHP figures (₹ Cr) and qualitative grades; returns the full
 * category-by-category breakdown with missing inputs listed separately.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const boolOrNull = (v: unknown): boolean | null =>
    typeof v === "boolean" ? v : null;

  const input: FundamentalInput = {
    revenue: arrOrNull(body.revenue) ?? undefined,
    pat: arrOrNull(body.pat) ?? undefined,
    cfo: arrOrNull(body.cfo) ?? undefined,
    receivables: arrOrNull(body.receivables) ?? undefined,
    debt: numOrNull(body.debt),
    equity: numOrNull(body.equity),
    ebitda: numOrNull(body.ebitda),
    roe: numOrNull(body.roe),
    pe: numOrNull(body.pe),
    peerPe: numOrNull(body.peerPe),
    topCustomerPct: numOrNull(body.topCustomerPct),
    top3CustomersPct: numOrNull(body.top3CustomersPct),
    topSupplierPct: numOrNull(body.topSupplierPct),
    relatedPartyTxnPct: numOrNull(body.relatedPartyTxnPct),
    promoterHoldingPct: numOrNull(body.promoterHoldingPct),
    pledgePct: numOrNull(body.pledgePct),
    auditorChangedRecently: boolOrNull(body.auditorChangedRecently),
    auditorTier: gradeOrNull(body.auditorTier, ["BIG", "MID", "SMALL"]) as FundamentalInput["auditorTier"],
    boardIndependent: boolOrNull(body.boardIndependent),
    orderBookToRevenue: numOrNull(body.orderBookToRevenue),
    orderBookTrend: gradeOrNull(body.orderBookTrend, ["GROWING", "FLAT", "DECLINING"]) as FundamentalInput["orderBookTrend"],
    ordersApplicable: boolOrNull(body.ordersApplicable),
    ofsPct: numOrNull(body.ofsPct),
    freshForGrowthPct: numOrNull(body.freshForGrowthPct),
    materialLitigation: gradeOrNull(body.materialLitigation, ["NONE", "MINOR", "SIGNIFICANT", "MAJOR"]) as FundamentalInput["materialLitigation"],
    businessQuality: gradeOrNull(body.businessQuality, ["A", "B", "C", "D"]) as FundamentalInput["businessQuality"],
    industryTailwind: gradeOrNull(body.industryTailwind, ["STRONG", "MILD", "FLAT", "HEADWIND"]) as FundamentalInput["industryTailwind"],
    managementTrackRecord: gradeOrNull(body.managementTrackRecord, ["A", "B", "C", "D"]) as FundamentalInput["managementTrackRecord"],
    growthVisibility: gradeOrNull(body.growthVisibility, ["A", "B", "C", "D"]) as FundamentalInput["growthVisibility"],
  };

  const output = computeFundamentalScore(input);
  return NextResponse.json({ output });
}
