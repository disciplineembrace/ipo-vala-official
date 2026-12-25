import { NextResponse } from "next/server";
import { computeListingPrediction } from "@/lib/engines/listing-ai";
import { getMarketContext } from "@/lib/recompute";
import { prisma } from "@/lib/prisma";
import { Sentiment } from "@/lib/types";

/** GET /api/listing-ai — stored live predictions + market context used. */
export async function GET() {
  const ctx = await getMarketContext();
  const preds = await prisma.prediction.findMany({
    where: { modelType: "LISTING", isBacktest: false },
    include: { ipo: { select: { slug: true, name: true, board: true, status: true, sector: true, isDemo: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    marketContext: {
      sentiment: ctx.sentiment,
      sentimentSource: ctx.sentimentSource,
      comparableMedianPct: ctx.comparableMedianPct,
      comparableCount: ctx.comparableCount,
      baseRatePct: ctx.baseRatePct,
    },
    predictions: preds,
  });
}

/**
 * POST /api/listing-ai — transparent calculator. Accepts user inputs and
 * returns the full factor-by-factor breakdown. No data is persisted here.
 */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const numOrUndef = (v: unknown): number | null =>
    typeof v === "number" && isFinite(v) ? v : null;

  const sentimentRaw = body.sentiment;
  const sentiment: Sentiment | null =
    sentimentRaw === "RISK_ON" || sentimentRaw === "NEUTRAL" || sentimentRaw === "RISK_OFF"
      ? sentimentRaw
      : null;

  const ctx = await getMarketContext();
  const useCtxComps = body.useMarketContext !== false;

  const output = computeListingPrediction({
    gmpPct: numOrUndef(body.gmpPct),
    subTotal: numOrUndef(body.subTotal),
    subQib: numOrUndef(body.subQib),
    subRetail: numOrUndef(body.subRetail),
    valuationGapPct: numOrUndef(body.valuationGapPct),
    sentiment: sentiment ?? (useCtxComps ? ctx.sentiment : null),
    comparableMedianPct:
      numOrUndef(body.comparableMedianPct) ??
      (useCtxComps ? ctx.comparableMedianPct : null),
    comparableCount:
      numOrUndef(body.comparableCount) ?? (useCtxComps ? ctx.comparableCount : null),
    baseRatePct: numOrUndef(body.baseRatePct) ?? (useCtxComps ? ctx.baseRatePct : null),
    board: typeof body.board === "string" ? body.board : null,
  });

  return NextResponse.json({ output, marketContextUsed: useCtxComps ? ctx : null });
}
