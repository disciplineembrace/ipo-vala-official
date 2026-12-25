import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/allotment — allotment dates + official status-check links.
 * We publish only dates/links; allotment data itself comes from registrars.
 */
export async function GET() {
  const ipos = await prisma.ipo.findMany({
    where: {
      isDemo: false,
      status: { in: ["OPEN", "CLOSED", "LISTED"] },
    },
    orderBy: { closeDate: "desc" },
    select: {
      slug: true,
      name: true,
      board: true,
      status: true,
      openDate: true,
      closeDate: true,
      allotmentDate: true,
      listingDate: true,
      registrar: true,
      registrarUrl: true,
      priceLow: true,
      priceHigh: true,
      issuePrice: true,
    },
  });

  return NextResponse.json({
    ipos,
    officialLinks: [
      {
        label: "BSE — allotment / issue pages (official)",
        url: "https://www.bseindia.com/markets/publicissues/ipoissues.html",
      },
      {
        label: "NSE — ongoing issues (official)",
        url: "https://www.nseindia.com/report-rec/homi-ongoing-ipo",
      },
      {
        label: "SEBI — investor protection & education",
        url: "https://investor.sebi.gov.in",
      },
      {
        label: "CDSL — IPO allotment status (official depository)",
        url: "https://www.cdslindia.com/Allotment/Allotment.html",
      },
      {
        label: "NSDL — IPO allotment status (official depository)",
        url: "https://egov.nsdl.co.in/ipo-status.php",
      },
    ],
    registrars: [
      { name: "Link Intime India Pvt Ltd", url: "https://linkintime.co.in/ipo-status.html" },
      { name: "KFintech (KFin Technologies)", url: "https://kprism.kfintech.com/ipostatus/" },
      { name: "MUFG Intime (formerly Bigshare)", url: "https://www.mufgintime.com/" },
      { name: "Mas Services Ltd", url: "https://www.masserv.com/opt.asp" },
    ],
    note:
      "Registrar URLs occasionally change. Always start from the RHP cover page (final page 1) which lists the registrar of the issue, or use the depository links above. This platform never displays invented allotment results.",
  });
}
