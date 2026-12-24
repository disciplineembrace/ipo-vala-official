import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/ipos?board=MAINBOARD|SME&status=OPEN|UPCOMING|LISTED|CLOSED&q=name
 * Returns the IPO list with latest prediction + scorecard summary attached.
 * Demo rows are excluded unless includeDemo=1.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const board = searchParams.get("board");
  const status = searchParams.get("status");
  const q = searchParams.get("q");
  const includeDemo = searchParams.get("includeDemo") === "1";
  const stats = searchParams.get("stats") === "1";

  const where: Record<string, unknown> = {};
  if (!includeDemo) where.isDemo = false;
  if (board === "MAINBOARD" || board === "SME") where.board = board;
  if (status) where.status = status;
  if (q) where.OR = [{ name: { contains: q } }, { sector: { contains: q } }];

  const [ipos, allMatching] = await Promise.all([
    prisma.ipo.findMany({
      where,
      orderBy: [{ openDate: "desc" }, { name: "asc" }],
      include: {
        predictions: {
          where: { modelType: "LISTING", isBacktest: false },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        scorecards: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
    prisma.ipo.findMany({ where, select: { status: true } }),
  ]);

  if (stats) {
    const grouped: Record<string, number> = {};
    allMatching.forEach((r) => {
      grouped[r.status] = (grouped[r.status] ?? 0) + 1;
    });
    return NextResponse.json({ stats: grouped, total: allMatching.length });
  }

  return NextResponse.json({
    count: ipos.length,
    ipos: ipos.map((i) => ({
      slug: i.slug,
      name: i.name,
      exchange: i.exchange,
      board: i.board,
      sector: i.sector,
      status: i.status,
      isDemo: i.isDemo,
      dataAsOf: i.dataAsOf,
      openDate: i.openDate,
      closeDate: i.closeDate,
      listingDate: i.listingDate,
      priceLow: i.priceLow,
      priceHigh: i.priceHigh,
      issuePrice: i.issuePrice,
      lotSize: i.lotSize,
      issueSizeCr: i.issueSizeCr,
      gmp: i.gmp,
      gmpPct: i.gmpPct,
      gmpAsOf: i.gmpAsOf,
      subTotal: i.subTotal,
      subQib: i.subQib,
      subNii: i.subNii,
      subRetail: i.subRetail,
      subAsOf: i.subAsOf,
      listingPrice: i.listingPrice,
      listingGainPct: i.listingGainPct,
      prediction: i.predictions[0]
        ? {
            probPositive: i.predictions[0].probPositive,
            expReturnLow: i.predictions[0].expReturnLow,
            expReturnHigh: i.predictions[0].expReturnHigh,
            riskLevel: i.predictions[0].riskLevel,
            confidence: i.predictions[0].confidence,
          }
        : null,
      scoreVerdict: i.scorecards[0]?.verdict ?? null,
      scoreTotal: i.scorecards[0]?.totalScore ?? null,
      scoreCoverage: i.scorecards[0]?.coverage ?? null,
    })),
  });
}
