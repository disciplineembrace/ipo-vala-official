import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/** GET /api/subscription — day-wise / final subscription records per IPO. */
export async function GET() {
  const ipos = await prisma.ipo.findMany({
    where: { OR: [{ subTotal: { not: null } }, { subRecords: { some: {} } }] },
    include: { subRecords: { orderBy: { asOf: "desc" } } },
    orderBy: { closeDate: "desc" },
  });
  return NextResponse.json({
    ipos: ipos.map((i) => ({
      slug: i.slug,
      name: i.name,
      board: i.board,
      status: i.status,
      issuePrice: i.issuePrice,
      priceLow: i.priceLow,
      priceHigh: i.priceHigh,
      issueSizeCr: i.issueSizeCr,
      subTotal: i.subTotal,
      subQib: i.subQib,
      subNii: i.subNii,
      subRetail: i.subRetail,
      subAsOf: i.subAsOf,
      records: i.subRecords,
    })),
    note: "Subscription figures are exchange-reported bid data as captured from tracker pages; source and capture date are shown per row.",
  });
}
