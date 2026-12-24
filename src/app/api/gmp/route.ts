import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/gmp — all GMP records. Every row is UNOFFICIAL by definition;
 * the response includes the standing warning text for the UI.
 */
export async function GET() {
  const records = await prisma.gmpRecord.findMany({
    orderBy: { date: "desc" },
    include: { ipo: { select: { slug: true, name: true, board: true, issuePrice: true, priceHigh: true, status: true } } },
  });
  const withGmp = await prisma.ipo.findMany({
    where: { gmp: { not: null } },
    select: {
      slug: true, name: true, board: true, gmp: true, gmpPct: true, gmpAsOf: true, gmpSource: true,
      issuePrice: true, priceHigh: true, status: true,
    },
  });
  return NextResponse.json({
    warning:
      "GMP (Grey Market Premium) is an unofficial, unregulated over-the-market quote. It is NOT exchange data, it cannot be verified from SEBI/NSE/BSE sources, and it is frequently manipulated ahead of IPOs. Treat every GMP figure as unverified colour, never as a reason to invest.",
    latest: withGmp,
    records,
  });
}
