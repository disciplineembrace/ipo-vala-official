import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verdictExplanation } from "@/lib/engines/verdict";
import { computeListingPrediction } from "@/lib/engines/listing-ai";
import { computeFundamentalScore } from "@/lib/engines/fundamental-ai";
import {
  fundamentalInputFromIpo,
  getMarketContext,
  ipoListingInput,
} from "@/lib/recompute";

/**
 * GET /api/ipos/[slug] — full research record:
 *  - ipo: row + evidence table + financials + GMP/subscription history
 *  - listing: Listing AI output recomputed live (deterministic) with every
 *    factor, weight, contribution, rationale and warning
 *  - fundamental: Fundamental AI output recomputed live from stored verified
 *    inputs (categories, missing data, red flags, verdict)
 *  - storedScorecard / storedPrediction: the persisted audit records
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const ipo = await prisma.ipo.findUnique({
    where: { slug },
    include: {
      evidences: true,
      financials: { orderBy: { fyLabel: "asc" } },
      scorecards: { orderBy: { createdAt: "desc" }, take: 1 },
      gmpRecords: { orderBy: { date: "desc" } },
      subRecords: { orderBy: [{ day: "desc" }, { asOf: "desc" }] },
    },
  });

  if (!ipo) {
    return NextResponse.json({ error: "IPO not found" }, { status: 404 });
  }

  const ctx = await getMarketContext();
  const listing = computeListingPrediction(ipoListingInput(ipo, ctx));
  const fundamental = computeFundamentalScore(fundamentalInputFromIpo(ipo));

  const storedScorecard = ipo.scorecards[0]
    ? {
        ...ipo.scorecards[0],
        categories: JSON.parse(ipo.scorecards[0].categories),
        missingData: JSON.parse(ipo.scorecards[0].missingData),
        explanation: verdictExplanation(
          ipo.scorecards[0].verdict as
            | "APPLY"
            | "CONSIDER"
            | "AVOID"
            | "INSUFFICIENT_DATA"
        ),
      }
    : null;

  // Latest stored LIVE listing prediction (frozen before listing) for the
  // audit view; `inputs` is parsed back into an object for the UI.
  const storedPred = await prisma.prediction.findFirst({
    where: { ipoId: ipo.id, modelType: "LISTING", isBacktest: false },
    orderBy: { createdAt: "desc" },
  });
  const prediction = storedPred
    ? { ...storedPred, inputs: JSON.parse(storedPred.inputs) }
    : null;

  const { scorecards: _s, ...rest } = ipo;
  return NextResponse.json({
    ipo: rest,
    listing,
    fundamental,
    storedScorecard,
    scorecard: storedScorecard,
    prediction,
    marketContext: ctx,
  });
}
