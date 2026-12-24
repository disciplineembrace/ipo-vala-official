import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeAccuracy } from "@/lib/engines/accuracy";

/**
 * GET /api/accuracy — honest model performance metrics computed on the fly
 * from stored predictions with recorded outcomes, plus the model registry.
 */
export async function GET() {
  const preds = await prisma.prediction.findMany({
    where: { modelType: "LISTING" },
    include: { outcome: true },
  });

  const live = preds
    .filter((p) => !p.isBacktest)
    .map((p) => ({
      probPositive: p.probPositive,
      expReturnMid:
        p.expReturnLow != null && p.expReturnHigh != null
          ? (p.expReturnLow + p.expReturnHigh) / 2
          : null,
      actualListingGainPct: p.outcome?.actualListingGainPct ?? null,
      isBacktest: false,
    }));
  const backtest = preds
    .filter((p) => p.isBacktest)
    .map((p) => ({
      probPositive: p.probPositive,
      expReturnMid:
        p.expReturnLow != null && p.expReturnHigh != null
          ? (p.expReturnLow + p.expReturnHigh) / 2
          : null,
      actualListingGainPct: p.outcome?.actualListingGainPct ?? null,
      isBacktest: true,
    }));

  const liveMetrics = computeAccuracy(live, "LISTING", "v1.0-live");
  const backtestMetrics = computeAccuracy(backtest, "LISTING", "v1.0-backtest");

  const models = await prisma.modelVersion.findMany();
  const totalPredictions = preds.length;
  const totalOutcomes = preds.filter((p) => p.outcome).length;

  // Separate LONG_TERM model status — honest "not yet activated" by design.
  const longTermCount = await prisma.outcome.count({
    where: { OR: [{ ret90: { not: null } }, { ret180: { not: null } }] },
  });

  return NextResponse.json({
    models,
    liveMetrics,
    backtestMetrics,
    totals: { predictions: totalPredictions, outcomes: totalOutcomes },
    longTerm: {
      activated: longTermCount >= 30,
      outcomesWithHorizonReturns: longTermCount,
      requiredOutcomes: 30,
      note:
        "The long-term model stays deactivated until at least 30 verified 90/180-day outcomes exist. We will not pretend it works before it can be measured.",
    },
  });
}
