/**
 * MULTI-AI GATEWAY — centralized router with automatic failover.
 *
 * Chain resolution (resolveChain):
 *   1. only providers with enabled=true, a stored key, and either
 *      isFreeTier=true OR explicit admin paid-approval (paid-guard —
 *      trial-credit providers are NEVER used without approval)
 *   2. role="primary" providers first (priority asc), then role="fallback"
 *      (priority asc)
 *   3. providers in QUOTA cooldown are skipped until the cooldown expires
 *   4. providers with recent transient errors (SERVER/TIMEOUT/NETWORK) are
 *      re-tried only after their short error-backoff window passes
 *
 * On every attempt the gateway:
 *   - writes an AiUsageLog row (tokens, latency, status) — request/token
 *     tracking is mandatory, even for failures
 *   - updates the provider row status: ACTIVE on success,
 *     QUOTA_EXCEEDED (+10 min cooldown) on 429, ERROR on AUTH/config,
 *     transient ERROR with a 2-minute backoff on SERVER/NETWORK/TIMEOUT
 *
 * The gateway NEVER switches to a paid model without admin approval and
 * NEVER silently drops a failure: the returned result lists all attempts.
 */
import { prisma } from "@/lib/prisma";
import { callProvider } from "./adapters";
import { PROVIDER_SPECS, specFor, freePermanent } from "./registry";
import { decryptSecret, vaultReady } from "./vault";
import type { ChatMsg, GatewayFeature, GatewayResult } from "./types";

const QUOTA_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes after 429
const ERROR_BACKOFF_MS = 2 * 60 * 1000; // 2 minutes after transient errors

type ProviderRow = Awaited<ReturnType<typeof prisma.aiProvider.findFirst>>;

type ProviderConfig = {
  cooldownUntil?: string; // ISO — quota cooldown
  errorUntil?: string; // ISO — transient error backoff
  accountId?: string; // cloudflare
  [k: string]: unknown;
};

function readConfig(row: NonNullable<ProviderRow>): ProviderConfig {
  if (!row.config) return {};
  try {
    return JSON.parse(row.config) as ProviderConfig;
  } catch {
    return {};
  }
}

function withConfig(
  row: NonNullable<ProviderRow>,
  patch: Partial<ProviderConfig>
): string {
  const cfg = { ...readConfig(row), ...patch };
  return JSON.stringify(cfg);
}

/** Create missing provider rows. Never updates existing rows (admin edits). */
export async function seedProviders(): Promise<{ created: string[] }> {
  const created: string[] = [];
  for (const spec of PROVIDER_SPECS) {
    const exists = await prisma.aiProvider.findUnique({ where: { key: spec.key } });
    if (exists) continue;
    await prisma.aiProvider.create({
      data: {
        key: spec.key,
        name: spec.name,
        protocol: spec.protocol,
        baseUrl: spec.baseUrl,
        model: spec.model || null,
        enabled: false,
        role: "fallback",
        priority: 100,
        status: "INACTIVE",
        isFreeTier: freePermanent(spec),
        freeNotes: `${spec.freeNotes} | LIMITS: ${spec.limits}`,
      },
    });
    created.push(spec.key);
  }
  return { created };
}

async function decryptKey(row: NonNullable<ProviderRow>): Promise<string | null> {
  if (!row.encKey || !vaultReady()) return null;
  try {
    return decryptSecret(row.encKey);
  } catch {
    return null;
  }
}

export async function resolveChain(): Promise<NonNullable<ProviderRow>[]> {
  const rows = await prisma.aiProvider.findMany();
  const now = Date.now();
  const eligible: NonNullable<ProviderRow>[] = [];
  for (const row of rows) {
    if (!row.enabled || row.role === "off") continue;
    if (!row.encKey) continue;
    // paid-guard: trial-tier providers require explicit approval
    if (!row.isFreeTier && !row.paidApproved) continue;
    const cfg = readConfig(row);
    if (cfg.cooldownUntil && new Date(cfg.cooldownUntil).getTime() > now) continue;
    if (cfg.errorUntil && new Date(cfg.errorUntil).getTime() > now) continue;
    eligible.push(row);
  }
  const rank = (r: NonNullable<ProviderRow>) =>
    r.role === "primary" ? 0 : 1;
  return eligible.sort(
    (a, b) => rank(a) - rank(b) || a.priority - b.priority || a.id - b.id
  );
}

async function logUsage(entry: {
  providerKey: string;
  model?: string | null;
  feature: GatewayFeature;
  status: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  latencyMs?: number | null;
  error?: string | null;
}) {
  await prisma.aiUsageLog.create({
    data: {
      providerKey: entry.providerKey,
      model: entry.model ?? null,
      feature: entry.feature,
      status: entry.status,
      promptTokens: entry.promptTokens ?? 0,
      completionTokens: entry.completionTokens ?? 0,
      totalTokens: entry.totalTokens ?? 0,
      latencyMs: entry.latencyMs ?? null,
      error: entry.error ?? null,
    },
  });
}

async function attempt(
  row: NonNullable<ProviderRow>,
  messages: ChatMsg[],
  feature: GatewayFeature,
  maxTokens: number
): Promise<GatewayResult> {
  const apiKey = await decryptKey(row);
  const model = row.model ?? specFor(row.key)?.model ?? "";
  if (!apiKey) {
    await logUsage({
      providerKey: row.key, model, feature, status: "ERROR",
      error: "API key could not be decrypted (vault/key missing)",
    });
    await prisma.aiProvider.update({
      where: { key: row.key },
      data: { status: "ERROR", lastError: "API key missing/undecryptable", lastTestAt: new Date(), lastTestOk: false },
    });
    return {
      ok: false, attempts: [], error: `${row.key}: no usable API key`,
    };
  }
  const spec = specFor(row.key);
  const cfg = readConfig(row);
  const r = await callProvider({
    protocol: row.protocol,
    baseUrl: row.baseUrl ?? spec?.baseUrl ?? "",
    apiKey,
    model,
    messages,
    maxTokens,
    accountId: cfg.accountId,
    providerKey: row.key,
  });

  if (r.ok) {
    await logUsage({
      providerKey: row.key, model, feature, status: "OK",
      promptTokens: r.usage.prompt, completionTokens: r.usage.completion,
      totalTokens: r.usage.total, latencyMs: r.latencyMs,
    });
    await prisma.aiProvider.update({
      where: { key: row.key },
      data: {
        status: "ACTIVE", lastTestAt: new Date(), lastTestOk: true,
        lastError: null, latencyMs: r.latencyMs,
        config: withConfig(row, { cooldownUntil: undefined, errorUntil: undefined }),
      },
    });
    return {
      ok: true, providerKey: row.key, model, text: r.text,
      usage: r.usage, latencyMs: r.latencyMs, attempts: [{
        providerKey: row.key, model, ok: true, latencyMs: r.latencyMs,
      }],
    };
  }

  // failure path — classify, set status + cooldowns, log
  const status =
    r.errorType === "RATE_LIMIT"
      ? "QUOTA_EXCEEDED"
      : r.errorType === "AUTH" || r.errorType === "CONFIG" || r.errorType === "BAD_REQUEST"
        ? "ERROR"
        : "ERROR";
  const patch: Partial<ProviderConfig> = {};
  if (r.errorType === "RATE_LIMIT") patch.cooldownUntil = new Date(Date.now() + QUOTA_COOLDOWN_MS).toISOString();
  if (r.errorType === "SERVER" || r.errorType === "TIMEOUT" || r.errorType === "NETWORK") {
    patch.errorUntil = new Date(Date.now() + ERROR_BACKOFF_MS).toISOString();
  }
  const logStatus =
    r.errorType === "RATE_LIMIT" ? "QUOTA_EXCEEDED" : r.errorType === "AUTH" ? "ERROR" : r.errorType;
  await logUsage({
    providerKey: row.key, model, feature, status: logStatus,
    latencyMs: r.latencyMs, error: `${r.errorType}: ${r.message}`,
  });
  await prisma.aiProvider.update({
    where: { key: row.key },
    data: {
      status, lastTestAt: new Date(), lastTestOk: false,
      lastError: `${r.errorType}: ${r.message}`.slice(0, 250),
      ...(r.errorType !== "AUTH" && r.errorType !== "CONFIG" ? { latencyMs: r.latencyMs } : {}),
      config: withConfig(row, patch),
    },
  });
  return {
    ok: false, attempts: [{
      providerKey: row.key, model, ok: false,
      errorType: r.errorType, message: r.message, latencyMs: r.latencyMs,
    }], error: `${row.key}: ${r.errorType}: ${r.message}`,
  };
}

/** Run a chat through the failover chain. Every attempt is logged. */
export async function gatewayChat(opts: {
  messages: ChatMsg[];
  feature: GatewayFeature;
  maxTokens?: number;
  preferredProvider?: string;
}): Promise<GatewayResult> {
  const maxTokens = opts.maxTokens ?? 1200;
  let chain = await resolveChain();
  if (opts.preferredProvider) {
    chain = [
      ...chain.filter((r) => r.key === opts.preferredProvider),
      ...chain.filter((r) => r.key !== opts.preferredProvider),
    ];
  }
  if (chain.length === 0) {
    await logUsage({
      providerKey: "none", feature: opts.feature, status: "NO_PROVIDER",
      error: "no eligible provider (enabled + key + free-tier approval)",
    });
    return {
      ok: false, attempts: [],
      error:
        "No active AI provider. Add a key and enable a provider in Admin → AI Settings (or approve paid use explicitly).",
    };
  }
  const attempts: GatewayResult["attempts"] = [];
  let lastError = "";
  for (const row of chain) {
    const r = await attempt(row, opts.messages, opts.feature, maxTokens);
    attempts.push(...r.attempts);
    if (r.ok) return { ...r, attempts };
    lastError = r.error ?? "";
  }
  return { ok: false, attempts, error: lastError || "all providers failed" };
}

/** Single-provider connectivity test used by the admin "Test" button. */
export async function testProvider(providerKey: string): Promise<GatewayResult & { testedAt: string }> {
  const row = await prisma.aiProvider.findUnique({ where: { key: providerKey } });
  if (!row) return { ok: false, attempts: [], error: "unknown provider", testedAt: new Date().toISOString() };
  if (!row.encKey) {
    return { ok: false, attempts: [], error: "no API key stored for this provider", testedAt: new Date().toISOString() };
  }
  const r = await attempt(
    { ...row, status: "TESTING" as const },
    [
      { role: "system", content: "You are a connectivity probe. Reply with exactly: OK" },
      { role: "user", content: "Reply with exactly: OK" },
    ],
    "test",
    16
  );
  return { ...r, testedAt: new Date().toISOString() };
}
