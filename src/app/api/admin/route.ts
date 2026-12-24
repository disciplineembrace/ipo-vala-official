import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  recomputeFundamentalForIpo,
  recomputeListingForIpo,
} from "@/lib/recompute";

const numOrNull = (v: unknown): number | null =>
  typeof v === "number" && isFinite(v) ? v : null;

function checkToken(req: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false; // admin disabled until configured
  const provided = req.headers.get("x-admin-token");
  return provided === token;
}

function deny(res?: string) {
  return NextResponse.json(
    {
      error: res ?? "Admin token missing or invalid. Set ADMIN_TOKEN in the server environment.",
    },
    { status: 401 }
  );
}

async function log(action: string, detail: unknown) {
  await prisma.adminAction.create({
    data: { action, detail: JSON.stringify(detail) },
  });
}

/** GET /api/admin — operational overview (token required). */
export async function GET(req: Request) {
  if (!checkToken(req)) return deny();
  const [ipos, counts, models, actions] = await Promise.all([
    prisma.ipo.findMany({
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, slug: true, name: true, board: true, status: true, isDemo: true,
        gmp: true, gmpAsOf: true, subTotal: true, subAsOf: true,
        listingPrice: true, listingGainPct: true, listingDate: true,
        cmp30: true, cmp90: true, cmp180: true, cmp365: true,
      },
    }),
    Promise.all([
      prisma.prediction.count(),
      prisma.outcome.count(),
      prisma.scorecard.count(),
      prisma.evidenceItem.count(),
    ]),
    prisma.modelVersion.findMany(),
    prisma.adminAction.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  return NextResponse.json({
    ipos,
    totals: {
      predictions: counts[0],
      outcomes: counts[1],
      scorecards: counts[2],
      evidences: counts[3],
    },
    models,
    recentActions: actions,
    envConfigured: {
      adminToken: Boolean(process.env.ADMIN_TOKEN),
      database: process.env.DATABASE_URL ? "configured" : "default",
    },
  });
}

/** POST /api/admin — data operations (token required). */
export async function POST(req: Request) {
  if (!checkToken(req)) return deny();
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const action = String(body.action ?? "");
  const slug = typeof body.slug === "string" ? body.slug : null;

  try {
    switch (action) {
      case "recompute-ipo": {
        if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
        const ipo = await prisma.ipo.findUnique({ where: { slug } });
        if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
        const listing = await recomputeListingForIpo(ipo.id);
        const funda = await recomputeFundamentalForIpo(ipo.id);
        await log("recompute-ipo", { slug, prob: listing.output.probPositive, verdict: funda.output.verdict });
        return NextResponse.json({
          ok: true,
          listing: listing.output,
          fundamentalVerdict: funda.output.verdict,
        });
      }

      case "recompute-all": {
        const ipos = await prisma.ipo.findMany({ select: { id: true, slug: true } });
        let done = 0;
        for (const i of ipos) {
          await recomputeListingForIpo(i.id);
          await recomputeFundamentalForIpo(i.id);
          done++;
        }
        await log("recompute-all", { done });
        return NextResponse.json({ ok: true, recomputed: done });
      }

      case "record-outcome": {
        if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
        const ipo = await prisma.ipo.findUnique({ where: { slug } });
        if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
        const listingPrice = numOrNull(body.listingPrice);
        const issuePrice = numOrNull(body.issuePrice) ?? ipo.issuePrice ?? ipo.priceHigh;
        const listingGainPct =
          listingPrice != null && issuePrice
            ? ((listingPrice - issuePrice) / issuePrice) * 100
            : numOrNull(body.listingGainPct);
        await prisma.ipo.update({
          where: { id: ipo.id },
          data: {
            listingPrice: listingPrice ?? ipo.listingPrice,
            listingGainPct: listingGainPct ?? ipo.listingGainPct,
            cmp30: numOrNull(body.ret30) !== null && listingPrice ? listingPrice : ipo.cmp30,
          },
        });
        // Attach outcome to the live (non-backtest) LISTING prediction.
        const pred = await prisma.prediction.findFirst({
          where: { ipoId: ipo.id, modelType: "LISTING", isBacktest: false },
          orderBy: { createdAt: "desc" },
        });
        if (pred) {
          const data = {
            actualListingGainPct: listingGainPct,
            ret30: numOrNull(body.ret30),
            ret90: numOrNull(body.ret90),
            ret180: numOrNull(body.ret180),
            ret365: numOrNull(body.ret365),
            source: typeof body.source === "string" ? body.source : "admin entry — verify against exchange data",
            recordedAt: new Date(),
          };
          await prisma.outcome.upsert({
            where: { predictionId: pred.id },
            create: { predictionId: pred.id, ...data },
            update: data,
          });
        }
        await log("record-outcome", { slug, listingPrice, listingGainPct, body });
        return NextResponse.json({ ok: true, predictionMatched: Boolean(pred) });
      }

      case "update-gmp": {
        if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
        const ipo = await prisma.ipo.findUnique({ where: { slug } });
        if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
        const gmp = numOrNull(body.gmp);
        if (gmp === null) return NextResponse.json({ error: "gmp required" }, { status: 400 });
        const refPrice = ipo.issuePrice ?? ipo.priceHigh;
        const gmpPct = refPrice ? (gmp / refPrice) * 100 : null;
        const source =
          typeof body.source === "string" && body.source.trim().length > 3
            ? body.source
            : null;
        if (!source) {
          return NextResponse.json(
            { error: "source required — GMP entries must name where the quote came from" },
            { status: 400 }
          );
        }
        await prisma.ipo.update({
          where: { id: ipo.id },
          data: { gmp, gmpPct, gmpAsOf: new Date(), gmpSource: `UNOFFICIAL — ${source}` },
        });
        await prisma.gmpRecord.create({
          data: {
            ipoId: ipo.id,
            date: new Date(),
            gmpRs: gmp,
            gmpPct: gmpPct ?? 0,
            sourceType: "UNOFFICIAL",
            source,
          },
        });
        await recomputeListingForIpo(ipo.id);
        await log("update-gmp", { slug, gmp, source });
        return NextResponse.json({ ok: true });
      }

      case "update-subscription": {
        if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
        const ipo = await prisma.ipo.findUnique({ where: { slug } });
        if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 400 });
        const qib = numOrNull(body.qib);
        const nii = numOrNull(body.nii);
        const retail = numOrNull(body.retail);
        const total = numOrNull(body.total);
        await prisma.ipo.update({
          where: { id: ipo.id },
          data: {
            subQib: qib ?? ipo.subQib,
            subNii: nii ?? ipo.subNii,
            subRetail: retail ?? ipo.subRetail,
            subTotal: total ?? ipo.subTotal,
            subAsOf: new Date(),
          },
        });
        await prisma.subscriptionRecord.create({
          data: {
            ipoId: ipo.id,
            label: typeof body.label === "string" ? body.label : "Admin update",
            qib, nii, retail, total,
            asOf: new Date(),
            source: typeof body.source === "string" ? body.source : "admin entry",
          },
        });
        await recomputeListingForIpo(ipo.id);
        await log("update-subscription", { slug, qib, nii, retail, total });
        return NextResponse.json({ ok: true });
      }

      case "set-status": {
        if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
        const status = String(body.status ?? "");
        if (!["UPCOMING", "OPEN", "CLOSED", "LISTED", "WITHDRAWN"].includes(status)) {
          return NextResponse.json({ error: "invalid status" }, { status: 400 });
        }
        await prisma.ipo.update({ where: { slug }, data: { status } });
        await log("set-status", { slug, status });
        return NextResponse.json({ ok: true });
      }

      case "record-tracking-price": {
        if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
        const ipo = await prisma.ipo.findUnique({ where: { slug } });
        if (!ipo) return NextResponse.json({ error: "IPO not found" }, { status: 404 });
        const horizon = String(body.horizon ?? "");
        const price = numOrNull(body.price);
        if (!["30", "90", "180", "365"].includes(horizon) || price === null) {
          return NextResponse.json(
            { error: "horizon (30|90|180|365) and price required" },
            { status: 400 }
          );
        }
        const ref = ipo.listingPrice ?? ipo.issuePrice;
        const ret = ref ? ((price - ref) / ref) * 100 : null;
        await prisma.ipo.update({
          where: { id: ipo.id },
          data:
            horizon === "30" ? { cmp30: price }
            : horizon === "90" ? { cmp90: price }
            : horizon === "180" ? { cmp180: price }
            : { cmp365: price },
        });
        const pred = await prisma.prediction.findFirst({
          where: { ipoId: ipo.id, modelType: "LISTING", isBacktest: false },
          orderBy: { createdAt: "desc" },
        });
        if (pred) {
          const field =
            horizon === "30" ? "ret30"
            : horizon === "90" ? "ret90"
            : horizon === "180" ? "ret180"
            : "ret365";
          await prisma.outcome.upsert({
            where: { predictionId: pred.id },
            create: { predictionId: pred.id, [field]: ret, source: "admin entry — verify against exchange data" } as never,
            update: { [field]: ret } as never,
          });
        }
        await log("record-tracking-price", { slug, horizon, price, ret });
        return NextResponse.json({ ok: true, returnPct: ret });
      }

      default:
        return NextResponse.json({ error: `unknown action: ${action}` }, { status: 400 });
    }
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "operation failed" },
      { status: 500 }
    );
  }
}
