import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/tracker — listed IPOs with their pre-listing prediction and
 * recorded outcome (listing gain + 30/90/180/365-day returns where verified).
 */
export async function GET() {
  const ipos = await prisma.ipo.findMany({
    where: { status: "LISTED", isDemo: false },
    orderBy: { listingDate: "desc" },
    include: {
      predictions: {
        where: { modelType: "LISTING", isBacktest: true },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { outcome: true },
      },
    },
  });

  const rows = ipos.map((i) => {
    const p = i.predictions[0] ?? null;
    return {
      slug: i.slug,
      name: i.name,
      board: i.board,
      listingDate: i.listingDate,
      issuePrice: i.issuePrice,
      listingPrice: i.listingPrice,
      listingGainPct: i.listingGainPct,
      cmp30: i.cmp30,
      cmp90: i.cmp90,
      cmp180: i.cmp180,
      cmp365: i.cmp365,
      prediction: p
        ? {
            probPositive: p.probPositive,
            expReturnLow: p.expReturnLow,
            expReturnHigh: p.expReturnHigh,
            confidence: p.confidence,
            isBacktest: p.isBacktest,
            outcome: p.outcome
              ? {
                  actualListingGainPct: p.outcome.actualListingGainPct,
                  ret30: p.outcome.ret30,
                  ret90: p.outcome.ret90,
                  ret180: p.outcome.ret180,
                  ret365: p.outcome.ret365,
                }
              : null,
          }
        : null,
    };
  });

  return NextResponse.json({
    rows,
    note: "30/90/180/365-day returns appear only after verified closing prices are recorded from the exchange. Missing values are shown as pending — they are never estimated.",
  });
}
