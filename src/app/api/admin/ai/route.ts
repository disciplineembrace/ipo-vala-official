/**
 * ADMIN AI SETTINGS API — /api/admin/ai
 * All access via x-admin-token header vs ADMIN_TOKEN (server env).
 * API keys are write-only: GET responses carry keyHint only, never the
 * key itself or the ciphertext.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { seedProviders, resolveChain } from "@/lib/ai/gateway";
import { encryptSecret, maskKey, vaultReady } from "@/lib/ai/vault";
import { specFor } from "@/lib/ai/registry";
import type { GatewayFeature } from "@/lib/ai/types";


function checkToken(req: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false; // admin disabled until configured
  return req.headers.get("x-admin-token") === token;
}

function deny(res?: string) {
  return NextResponse.json(
    { error: res ?? "Admin token missing or invalid. Set ADMIN_TOKEN in the server environment." },
    { status: 401 }
  );
}

async function log(action: string, detail: unknown) {
  await prisma.adminAction.create({ data: { action, detail: JSON.stringify(detail) } });
}

function publicProvider(row: Awaited<ReturnType<typeof prisma.aiProvider.findFirstOrThrow>>) {
  const spec = specFor(row.key);
  return {
    key: row.key,
    name: row.name,
    protocol: row.protocol,
    baseUrl: row.baseUrl,
    model: row.model,
    enabled: row.enabled,
    role: row.role,
    priority: row.priority,
    status: row.status,
    tier: spec?.tier ?? "FREE_LIMITED",
    isFreeTier: row.isFreeTier,
    freeNotes: row.freeNotes,
    limits: spec?.limits ?? null,
    docsUrl: spec?.docsUrl ?? null,
    paidApproved: row.paidApproved,
    paidApprovedAt: row.paidApprovedAt,
    lastTestAt: row.lastTestAt,
    lastTestOk: row.lastTestOk,
    lastError: row.lastError,
    latencyMs: row.latencyMs,
    hasKey: Boolean(row.encKey),
    keyHint: row.keyHint,
    config: row.config,
    needsAccountId: spec?.needsAccountId ?? false,
  };
}

/** GET /api/admin/ai — provider registry + chain preview + env status. */
export async function GET(req: Request) {
  if (!checkToken(req)) return deny();
  const { created } = await seedProviders();
  const rows = await prisma.aiProvider.findMany({ orderBy: { key: "asc" } });
  const chain = await resolveChain();
  const totals = {
    logs: await prisma.aiUsageLog.count(),
    ok: await prisma.aiUsageLog.count({ where: { status: "OK" } }),
    tokens: await prisma.aiUsageLog.aggregate({ _sum: { totalTokens: true } }),
  };
  return NextResponse.json({
    providers: rows.map(publicProvider),
    chain: chain.map((r) => ({ key: r.key, role: r.role, priority: r.priority, model: r.model })),
    seededNow: created,
    env: {
      vaultReady: vaultReady(),
      adminToken: Boolean(process.env.ADMIN_TOKEN),
      database: process.env.DATABASE_URL?.startsWith("postgres") ? "postgres" : "sqlite",
    },
    usageTotals: { logs: totals.logs, ok: totals.ok, totalTokens: totals.tokens._sum.totalTokens ?? 0 },
  });
}

type Body = {
  action: string;
  providerKey?: string;
  apiKey?: string;
  enabled?: boolean;
  role?: string;
  priority?: number;
  model?: string;
  baseUrl?: string;
  accountId?: string;
  approve?: boolean;
  feature?: GatewayFeature;
  maxTokens?: number;
  messages?: { role: "system" | "user" | "assistant"; content: string }[];
};

/** POST /api/admin/ai — admin actions. */
export async function POST(req: Request) {
  if (!checkToken(req)) return deny();
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const key = body.providerKey ?? "";

  switch (body.action) {
    case "seed": {
      const r = await seedProviders();
      await log("ai_seed", r);
      return NextResponse.json({ ok: true, ...r });
    }

    case "setKey": {
      if (!key || !body.apiKey) return NextResponse.json({ error: "providerKey and apiKey required" }, { status: 400 });
      if (!vaultReady()) {
        return NextResponse.json(
          { error: "AI_ENCRYPTION_KEY is not configured on the server — cannot store keys securely. Add it to the environment first." },
          { status: 503 }
        );
      }
      const apiKey = body.apiKey.trim();
      if (apiKey.length < 8) return NextResponse.json({ error: "apiKey looks too short" }, { status: 400 });
      const row = await prisma.aiProvider.findUnique({ where: { key } });
      if (!row) return NextResponse.json({ error: `unknown provider ${key}` }, { status: 404 });
      await prisma.aiProvider.update({
        where: { key },
        data: {
          encKey: encryptSecret(apiKey),
          keyHint: maskKey(apiKey),
          status: row.enabled ? "INACTIVE" : "INACTIVE",
          lastError: null,
        },
      });
      await log("ai_set_key", { provider: key, hint: maskKey(apiKey) });
      return NextResponse.json({ ok: true, providerKey: key, keyHint: maskKey(apiKey) });
    }

    case "clearKey": {
      if (!key) return NextResponse.json({ error: "providerKey required" }, { status: 400 });
      await prisma.aiProvider.update({ where: { key }, data: { encKey: null, keyHint: null, status: "INACTIVE" } });
      await log("ai_clear_key", { provider: key });
      return NextResponse.json({ ok: true });
    }

    case "update": {
      if (!key) return NextResponse.json({ error: "providerKey required" }, { status: 400 });
      const row = await prisma.aiProvider.findUnique({ where: { key } });
      if (!row) return NextResponse.json({ error: `unknown provider ${key}` }, { status: 404 });
      const spec = specFor(key);
      const data: Record<string, unknown> = {};
      if (typeof body.enabled === "boolean") data.enabled = body.enabled;
      if (body.role !== undefined) {
        if (!["primary", "fallback", "off"].includes(body.role)) {
          return NextResponse.json({ error: "role must be primary|fallback|off" }, { status: 400 });
        }
        if (body.role === "primary" && !row.isFreeTier && !row.paidApproved) {
          return NextResponse.json(
            { error: "trial-tier provider cannot become primary without paid approval" },
            { status: 400 }
          );
        }
        data.role = body.role;
      }
      if (typeof body.priority === "number" && isFinite(body.priority)) data.priority = Math.trunc(body.priority);
      if (body.model !== undefined) data.model = body.model.trim() || spec?.model || null;
      if (body.baseUrl !== undefined && body.baseUrl.trim()) data.baseUrl = body.baseUrl.trim();
      if (body.accountId !== undefined) {
        let cfg: Record<string, unknown> = {};
        try { cfg = row.config ? (JSON.parse(row.config) as Record<string, unknown>) : {}; } catch { /* reset */ }
        cfg.accountId = body.accountId.trim() || undefined;
        data.config = JSON.stringify(cfg);
      }
      await prisma.aiProvider.update({ where: { key }, data });
      await log("ai_update", { provider: key, fields: Object.keys(data) });
      return NextResponse.json({ ok: true });
    }

    case "approvePaid": {
      if (!key) return NextResponse.json({ error: "providerKey required" }, { status: 400 });
      const row = await prisma.aiProvider.findUnique({ where: { key } });
      if (!row) return NextResponse.json({ error: `unknown provider ${key}` }, { status: 404 });
      if (!row.isFreeTier) {
        await prisma.aiProvider.update({
          where: { key },
          data: {
            paidApproved: Boolean(body.approve),
            paidApprovedAt: body.approve ? new Date() : null,
            paidApprovedBy: body.approve ? "admin" : null,
          },
        });
        await log("ai_paid_approval", { provider: key, approve: Boolean(body.approve) });
        return NextResponse.json({ ok: true, providerKey: key, paidApproved: Boolean(body.approve) });
      }
      // free-tier providers do not need approval
      return NextResponse.json({ ok: true, providerKey: key, paidApproved: false, note: "provider is already free-tier" });
    }

    case "test": {
      if (!key) return NextResponse.json({ error: "providerKey required" }, { status: 400 });
      const { testProvider } = await import("@/lib/ai/gateway");
      const r = await testProvider(key);
      await log("ai_test", { provider: key, ok: r.ok, attempts: r.attempts.length });
      return NextResponse.json(r);
    }

    case "testAll": {
      const { testProvider } = await import("@/lib/ai/gateway");
      const rows = await prisma.aiProvider.findMany({ where: { encKey: { not: null } } });
      const results = [];
      for (const row of rows) {
        const r = await testProvider(row.key);
        results.push({ providerKey: row.key, ok: r.ok, error: r.error ?? null, latencyMs: r.latencyMs ?? null });
      }
      await log("ai_test_all", results);
      return NextResponse.json({ ok: true, results });
    }

    case "chat": {
      // Direct gateway use (admin experiments). Uses the failover chain.
      const { gatewayChat } = await import("@/lib/ai/gateway");
      const messages = (body.messages ?? []).filter(
        (m) => typeof m.content === "string" && m.content.length > 0 && m.content.length <= 8000
      );
      if (!messages.length) return NextResponse.json({ error: "messages required" }, { status: 400 });
      const r = await gatewayChat({
        messages,
        feature: body.feature ?? "chat",
        maxTokens: typeof body.maxTokens === "number" ? Math.min(body.maxTokens, 4000) : 1200,
        preferredProvider: key || undefined,
      });
      return NextResponse.json(r);
    }

    default:
      return NextResponse.json({ error: `unknown action "${body.action}"` }, { status: 400 });
  }
}
