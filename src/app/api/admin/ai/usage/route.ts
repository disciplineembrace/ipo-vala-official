/**
 * AI USAGE DASHBOARD API — /api/admin/ai/usage (GET, admin token).
 * Aggregates AiUsageLog: totals, per-provider, per-feature, daily (7d),
 * error breakdown, recent log lines. Token/request tracking audit.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";


function checkToken(req: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  return req.headers.get("x-admin-token") === token;
}

function deny() {
  return NextResponse.json({ error: "Admin token missing or invalid." }, { status: 401 });
}

export async function GET(req: Request) {
  if (!checkToken(req)) return deny();
  const since7d = new Date(Date.now() - 7 * 24 * 3600 * 1000);

  const [byProvider, byFeature, byStatus, daily, recent, totals] = await Promise.all([
    prisma.aiUsageLog.groupBy({
      by: ["providerKey"],
      _count: { _all: true },
      _sum: { totalTokens: true, promptTokens: true, completionTokens: true },
      _avg: { latencyMs: true },
    }),
    prisma.aiUsageLog.groupBy({
      by: ["feature"],
      _count: { _all: true },
      _sum: { totalTokens: true },
    }),
    prisma.aiUsageLog.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.$queryRaw`
      SELECT DATE("createdAt") AS day, COUNT(*)::int AS requests,
             SUM("totalTokens")::bigint AS tokens
      FROM "AiUsageLog"
      WHERE "createdAt" >= ${since7d}
      GROUP BY 1 ORDER BY 1` as Promise<{ day: Date; requests: number; tokens: bigint }[]>,
    prisma.aiUsageLog.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.aiUsageLog.aggregate({
      _count: { _all: true },
      _sum: { totalTokens: true, promptTokens: true, completionTokens: true },
      _avg: { latencyMs: true },
    }),
  ]);

  return NextResponse.json({
    totals: {
      requests: totals._count._all,
      totalTokens: totals._sum.totalTokens ?? 0,
      promptTokens: totals._sum.promptTokens ?? 0,
      completionTokens: totals._sum.completionTokens ?? 0,
      avgLatencyMs: Math.round(totals._avg.latencyMs ?? 0),
    },
    byProvider: byProvider.map((r) => ({
      providerKey: r.providerKey,
      requests: r._count._all,
      totalTokens: r._sum.totalTokens ?? 0,
      promptTokens: r._sum.promptTokens ?? 0,
      completionTokens: r._sum.completionTokens ?? 0,
      avgLatencyMs: Math.round(r._avg.latencyMs ?? 0),
    })),
    byFeature: byFeature.map((r) => ({ feature: r.feature, requests: r._count._all, totalTokens: r._sum.totalTokens ?? 0 })),
    byStatus: byStatus.map((r) => ({ status: r.status, count: r._count._all })),
    daily: daily.map((d) => ({ day: d.day, requests: d.requests, tokens: Number(d.tokens) })),
    recent: recent.map((r) => ({
      id: r.id,
      providerKey: r.providerKey,
      model: r.model,
      feature: r.feature,
      status: r.status,
      totalTokens: r.totalTokens,
      latencyMs: r.latencyMs,
      error: r.error,
      createdAt: r.createdAt,
    })),
  });
}
