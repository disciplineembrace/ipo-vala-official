"use client";

/**
 * ADMIN AI SETTINGS — /admin/ai
 *
 * Multi-provider gateway control panel:
 *  - provider cards with ACTIVE / INACTIVE / QUOTA_EXCEEDED / ERROR status
 *  - per-provider API key entry (write-only; server-side AES-256-GCM vault)
 *  - connection test + test-all
 *  - primary / fallback role + priority (failover chain order)
 *  - explicit paid-use approval gate for TRIAL-tier providers
 *  - token/request usage dashboard
 *  - AI research run launcher (Listing AI / Fundamental AI / Validation)
 *
 * Key safety: the page only ever receives keyHint ("sk-…9fK2"), never the
 * key material. All mutations require the admin token (sessionStorage).
 */

import React, { startTransition, useEffect, useMemo, useState } from "react";
import { Card, SectionTitle, StatusPill, MetricCard, Th, Td } from "@/components/ui";

type ProviderView = {
  key: string;
  name: string;
  protocol: string;
  baseUrl: string | null;
  model: string | null;
  enabled: boolean;
  role: string;
  priority: number;
  status: string;
  tier: string;
  isFreeTier: boolean;
  freeNotes: string | null;
  limits: string | null;
  docsUrl: string | null;
  paidApproved: boolean;
  lastTestAt: string | null;
  lastTestOk: boolean | null;
  lastError: string | null;
  latencyMs: number | null;
  hasKey: boolean;
  keyHint: string | null;
  config: string | null;
  needsAccountId: boolean;
};

type UsageView = {
  totals: { requests: number; totalTokens: number; promptTokens: number; completionTokens: number; avgLatencyMs: number };
  byProvider: { providerKey: string; requests: number; totalTokens: number; avgLatencyMs: number }[];
  byFeature: { feature: string; requests: number; totalTokens: number }[];
  byStatus: { status: string; count: number }[];
  recent: { id: number; providerKey: string; model: string | null; feature: string; status: string; totalTokens: number; latencyMs: number | null; error: string | null; createdAt: string }[];
};

type IpoLite = { slug: string; name: string; isDemo: boolean };

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-800 border-green-300",
  INACTIVE: "bg-slate-100 text-slate-600 border-slate-300",
  QUOTA_EXCEEDED: "bg-amber-100 text-amber-800 border-amber-300",
  ERROR: "bg-red-100 text-red-800 border-red-300",
  TESTING: "bg-blue-100 text-blue-800 border-blue-300",
};

const TIER_STYLE: Record<string, string> = {
  FREE_LIMITED: "bg-green-50 text-green-700 border-green-200",
  FREE_SELFHOST: "bg-blue-50 text-blue-700 border-blue-200",
  CONDITIONAL: "bg-amber-50 text-amber-700 border-amber-200",
  TRIAL: "bg-red-50 text-red-700 border-red-200",
};

const TIER_LABEL: Record<string, string> = {
  FREE_LIMITED: "FREE (limits apply)",
  FREE_SELFHOST: "FREE (self-hosted)",
  CONDITIONAL: "CONDITIONAL — enable at vendor first",
  TRIAL: "TRIAL CREDITS — not permanent free",
};

const GU: Record<string, string> = {
  title: "AI સેટિંગ્સ (એડમિન)",
  subtitle: "મલ્ટી-પ્રોવાઇડર AI ગેટવે — કી, ટેસ્ટ, ફેઇલઓવર અને વપરાશ ટ્રેકિંગ",
  saveKey: "કી સેવ કરો",
  test: "કનેક્શન ટેસ્ટ",
};

export default function AdminAiPage() {
  const [token, setToken] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [env, setEnv] = useState<{ vaultReady: boolean; adminToken: boolean; database: string } | null>(null);
  const [providers, setProviders] = useState<ProviderView[]>([]);
  const [chain, setChain] = useState<{ key: string; role: string; priority: number; model: string | null }[]>([]);
  const [usageTotals, setUsageTotals] = useState<{ logs: number; ok: number; totalTokens: number } | null>(null);
  const [usage, setUsage] = useState<UsageView | null>(null);
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [modelInputs, setModelInputs] = useState<Record<string, string>>({});
  const [accountInputs, setAccountInputs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string>("");
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; error?: string | null; latencyMs?: number | null }>>({});

  // research run state
  const [ipos, setIpos] = useState<IpoLite[]>([]);
  const [runSlug, setRunSlug] = useState("");
  const [runEngine, setRunEngine] = useState("FUNDAMENTAL_AI");
  const [runInstruction, setRunInstruction] = useState("");
  const [runOutput, setRunOutput] = useState<{ text: string; provider?: string; model?: string; label?: string | null } | null>(null);
  const [runBusy, setRunBusy] = useState(false);

  const load = async (tk: string) => {
    setError("");
    const [r, rUsage, rIpos] = await Promise.all([
      fetch("/api/admin/ai", { headers: { "x-admin-token": tk } }),
      fetch("/api/admin/ai/usage", { headers: { "x-admin-token": tk } }),
      fetch("/api/ipos"),
    ]);
    if (!r.ok) {
      const d = await r.json().catch(() => ({ error: "unauthorized" }));
      setError(d.error ?? "unauthorized");
      setAuthed(false);
      return;
    }
    const d = await r.json();
    setProviders(d.providers ?? []);
    setChain(d.chain ?? []);
    setEnv(d.env ?? null);
    setUsageTotals(d.usageTotals ?? null);
    setModelInputs(Object.fromEntries((d.providers ?? []).map((p: ProviderView) => [p.key, p.model ?? ""])));
    if (rUsage.ok) setUsage(await rUsage.json());
    if (rIpos.ok) {
      const di = await rIpos.json();
      const list: IpoLite[] = (di.ipos ?? di).map?.((i: { slug: string; name: string; isDemo: boolean }) => ({ slug: i.slug, name: i.name, isDemo: i.isDemo })) ?? [];
      setIpos(list);
    }
    setAuthed(true);
  };

  useEffect(() => {
    const saved = sessionStorage.getItem("ipo_admin_token");
    if (!saved) return;
    const id = setTimeout(() => {
      startTransition(() => setToken(saved));
      load(saved).catch(() => undefined);
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setMsg("");
    const r = await fetch("/api/admin/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": token },
      body: JSON.stringify({ action, ...extra }),
    });
    const d = await r.json();
    if (!r.ok) {
      setMsg(`Error: ${d.error ?? "failed"}`);
      return null;
    }
    return d;
  };

  const refresh = () => load(token);

  const testProvider = async (key: string) => {
    setBusy(`test-${key}`);
    const d = await act("test", { providerKey: key });
    if (d) setTestResults((prev) => ({ ...prev, [key]: { ok: d.ok, error: d.error ?? null, latencyMs: d.latencyMs ?? null } }));
    await refresh();
    setBusy("");
  };

  const testAll = async () => {
    setBusy("test-all");
    const d = await act("testAll");
    if (d?.results) {
      const map: Record<string, { ok: boolean; error?: string | null; latencyMs?: number | null }> = {};
      for (const r of d.results) map[r.providerKey] = { ok: r.ok, error: r.error, latencyMs: r.latencyMs };
      setTestResults((prev) => ({ ...prev, ...map }));
    }
    await refresh();
    setBusy("");
  };

  const saveKey = async (key: string) => {
    const apiKey = keyInputs[key]?.trim();
    if (!apiKey) { setMsg("Enter the API key first."); return; }
    setBusy(`key-${key}`);
    await act("setKey", { providerKey: key, apiKey });
    setKeyInputs((p) => ({ ...p, [key]: "" }));
    await refresh();
    setBusy("");
    setMsg(`Key saved for ${key} (encrypted server-side).`);
  };

  const updateProvider = async (key: string, extra: Record<string, unknown>) => {
    setBusy(`upd-${key}`);
    await act("update", { providerKey: key, ...extra });
    await refresh();
    setBusy("");
  };

  const runAnalysis = async () => {
    if (!runSlug) { setMsg("Pick an IPO for the research run."); return; }
    setRunBusy(true);
    setRunOutput(null);
    const r = await fetch("/api/ai/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": token },
      body: JSON.stringify({ ipoSlug: runSlug, engine: runEngine, instruction: runInstruction || undefined }),
    });
    const d = await r.json();
    if (!r.ok || !d.ok) {
      setMsg(`Research run failed: ${d.error ?? "gateway error"}${d.attempts ? ` (${d.attempts.length} attempts)` : ""}`);
    } else {
      setRunOutput({ text: d.text ?? "", provider: d.providerKey, model: d.model, label: (d.text?.match(/OVERALL_VERIFICATION:\s*(\w+)/) ?? [])[1] ?? null });
    }
    setRunBusy(false);
    refresh();
  };

  const chainSummary = useMemo(
    () => chain.map((c) => `${c.role === "primary" ? "★" : "·"} ${c.key}${c.model ? ` (${c.model})` : ""}`).join("  →  "),
    [chain]
  );

  if (!authed) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10">
        <Card>
          <SectionTitle title="Admin — AI Settings" sub={GU.subtitle} />
          <p className="mb-4 text-sm text-slate-600">{GU.title}</p>
          <input
            type="password"
            className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px]"
            placeholder="Admin token (ADMIN_TOKEN)"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <button
            className="mt-3 rounded bg-[#16264A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D1730]"
            onClick={() => load(token).catch(() => undefined)}
          >
            Unlock
          </button>
          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
          <p className="mt-4 text-xs text-slate-400">
            The token is kept in sessionStorage only and sent as x-admin-token.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#16264A]">Admin — AI Settings</h1>
          <p className="text-sm text-slate-500">{GU.subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button className="rounded bg-[#16264A] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#0D1730]" onClick={refresh}>Refresh</button>
          <button className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50" onClick={testAll} disabled={busy === "test-all"}>
            {busy === "test-all" ? "Testing…" : "Test all providers"}
          </button>
        </div>
      </div>

      {env && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className={`rounded border px-2 py-0.5 ${env.vaultReady ? "border-green-300 bg-green-50 text-green-700" : "border-red-300 bg-red-50 text-red-700"}`}>
            key vault (AI_ENCRYPTION_KEY): {env.vaultReady ? "READY" : "NOT SET — key storage disabled"}
          </span>
          <span className="rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-slate-600">database: {env.database}</span>
        </div>
      )}
      {msg && <p className="mt-3 rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">{msg}</p>}
      {env && !env.vaultReady && (
        <p className="mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Set the AI_ENCRYPTION_KEY server environment variable before storing API keys. Without it the gateway refuses to persist keys.
        </p>
      )}

      {usageTotals && (
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <MetricCard label="Gateway requests" value={String(usageTotals.logs)} />
          <MetricCard label="Successful calls" value={String(usageTotals.ok)} />
          <MetricCard label="Tokens used" value={usageTotals.totalTokens.toLocaleString()} />
          <MetricCard label="Failover chain length" value={String(chain.length)} />
        </div>
      )}

      <div className="mt-4 rounded border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Failover chain:</span> {chainSummary || "empty — enable providers and add keys"}
      </div>

      <h2 className="mt-8 text-lg font-bold text-[#16264A]">Providers ({providers.length})</h2>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <Card key={p.key}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#16264A]">{p.name}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${TIER_STYLE[p.tier] ?? ""}`}>{TIER_LABEL[p.tier] ?? p.tier}</span>
                </div>
                <span className="text-xs text-slate-400">{p.protocol} · {p.docsUrl ? <a className="underline hover:text-[#16264A]" href={p.docsUrl} target="_blank" rel="noreferrer">get key</a> : "—"}</span>
              </div>
              <span className={`rounded border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[p.status] ?? ""}`}>{p.status}</span>
            </div>

            <p className="mt-2 text-xs text-slate-600">{p.freeNotes}</p>
            {p.limits && <p className="mt-1 text-[11px] text-slate-400">Limits: {p.limits}</p>}
            {p.lastError && <p className="mt-1 text-[11px] text-red-600">Last error: {p.lastError}</p>}
            {p.lastTestAt && (
              <p className="mt-1 text-[11px] text-slate-400">
                Last test: {new Date(p.lastTestAt).toLocaleString()} — {p.lastTestOk ? "OK" : "FAILED"}{p.latencyMs ? ` (${p.latencyMs}ms)` : ""}
              </p>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <label className="block">
                <span className="text-slate-500">Role</span>
                <select
                  className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                  value={p.role}
                  onChange={(e) => updateProvider(p.key, { role: e.target.value })}
                  disabled={busy === `upd-${p.key}`}
                >
                  <option value="off">off (excluded)</option>
                  <option value="primary">primary (tried first)</option>
                  <option value="fallback">fallback</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Priority (lower first)</span>
                <input
                  type="number"
                  className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                  defaultValue={p.priority}
                  onBlur={(e) => {
                    const v = Number(e.target.value);
                    if (v !== p.priority) updateProvider(p.key, { priority: v });
                  }}
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Model id</span>
                <div className="flex gap-1">
                  <input
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                    value={modelInputs[p.key] ?? ""}
                    onChange={(e) => setModelInputs((m) => ({ ...m, [p.key]: e.target.value }))}
                    placeholder={p.protocol === "openai" && p.key === "openrouter" ? "must end with :free" : "default model"}
                  />
                  <button
                    className="mt-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                    onClick={() => updateProvider(p.key, { model: modelInputs[p.key] })}
                    disabled={busy === `upd-${p.key}`}
                  >Save</button>
                </div>
              </label>
              <label className="block">
                <span className="text-slate-500">{p.hasKey ? `API key stored (${p.keyHint ?? "?"})` : "API key (not stored)"}</span>
                <div className="flex gap-1">
                  <input
                    type="password"
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                    value={keyInputs[p.key] ?? ""}
                    onChange={(e) => setKeyInputs((m) => ({ ...m, [p.key]: e.target.value }))}
                    placeholder="paste API key"
                    autoComplete="off"
                  />
                  <button
                    className="mt-1 rounded bg-[#16264A] px-2 py-1 font-semibold text-white hover:bg-[#0D1730]"
                    onClick={() => saveKey(p.key)}
                    disabled={busy === `key-${p.key}`}
                  >Save</button>
                </div>
              </label>
              {p.needsAccountId && (
                <label className="block col-span-2">
                  <span className="text-slate-500">Cloudflare Account ID (stored in provider config)</span>
                  <div className="flex gap-1">
                    <input
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1"
                      value={accountInputs[p.key] ?? ""}
                      onChange={(e) => setAccountInputs((m) => ({ ...m, [p.key]: e.target.value }))}
                      placeholder="account id (stored in provider config)"
                    />
                    <button
                      className="mt-1 rounded border border-slate-300 px-2 py-1 hover:bg-slate-50"
                      onClick={() => updateProvider(p.key, { accountId: accountInputs[p.key] })}
                      disabled={busy === `upd-${p.key}`}
                    >Save</button>
                  </div>
                </label>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                className={`rounded px-3 py-1 text-xs font-semibold ${p.enabled ? "bg-red-600 text-white hover:bg-red-700" : "bg-green-600 text-white hover:bg-green-700"}`}
                onClick={() => updateProvider(p.key, { enabled: !p.enabled })}
                disabled={busy === `upd-${p.key}`}
              >
                {p.enabled ? "Disable" : "Enable"}
              </button>
              <button
                className="rounded border border-[#16264A] px-3 py-1 text-xs font-semibold text-[#16264A] hover:bg-blue-50"
                onClick={() => testProvider(p.key)}
                disabled={busy === `test-${p.key}` || !p.hasKey}
              >
                {busy === `test-${p.key}` ? "Testing…" : "Test connection"}
              </button>
              {testResults[p.key] && (
                <span className={`text-xs ${testResults[p.key].ok ? "text-green-700" : "text-red-600"}`}>
                  {testResults[p.key].ok
                    ? `OK${testResults[p.key].latencyMs ? ` · ${testResults[p.key].latencyMs}ms` : ""}`
                    : `FAILED: ${testResults[p.key].error ?? "unknown"}`}
                </span>
              )}
              {!p.isFreeTier && (
                <button
                  className={`rounded px-3 py-1 text-xs font-semibold ${p.paidApproved ? "bg-amber-600 text-white hover:bg-amber-700" : "border border-amber-400 text-amber-700 hover:bg-amber-50"}`}
                  onClick={async () => { await act("approvePaid", { providerKey: p.key, approve: !p.paidApproved }); refresh(); }}
                >
                  {p.paidApproved ? "Paid use APPROVED (revoke)" : "Approve PAID use"}
                </button>
              )}
            </div>
            {!p.isFreeTier && !p.paidApproved && (
              <p className="mt-1 text-[11px] text-red-500">Trial-credit provider: excluded from the automatic chain until you approve paid use.</p>
            )}
          </Card>
        ))}
      </div>

      <h2 className="mt-10 text-lg font-bold text-[#16264A]">AI Research Run</h2>
      <p className="text-xs text-slate-500">
        Sends ONLY researched database facts to the model. Outputs are saved as audit artifacts (AiResearchRun) and never overwrite the dataset. Every claim must carry a verification label.
      </p>
      <Card>
        <div className="grid gap-2 text-xs md:grid-cols-4">
          <label>
            <span className="text-slate-500">IPO</span>
            <select className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={runSlug} onChange={(e) => setRunSlug(e.target.value)}>
              <option value="">— select —</option>
              {ipos.map((i) => (
                <option key={i.slug} value={i.slug}>{i.name}{i.isDemo ? " [DEMO]" : ""}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="text-slate-500">Engine</span>
            <select className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={runEngine} onChange={(e) => setRunEngine(e.target.value)}>
              <option value="FUNDAMENTAL_AI">Fundamental AI (360° due diligence)</option>
              <option value="LISTING_AI">Listing AI (listing-day view)</option>
              <option value="VALIDATION">Validation audit</option>
            </select>
          </label>
          <label className="md:col-span-2">
            <span className="text-slate-500">Extra instruction (optional)</span>
            <input className="mt-1 w-full rounded border border-slate-300 px-2 py-1" value={runInstruction} onChange={(e) => setRunInstruction(e.target.value)} placeholder="e.g. focus on red flags" />
          </label>
        </div>
        <button
          className="mt-3 rounded bg-[#C8102E] px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          onClick={runAnalysis}
          disabled={runBusy || !runSlug}
        >
          {runBusy ? "Running through gateway…" : "Run AI analysis"}
        </button>
        {runOutput && (
          <div className="mt-3 rounded border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1 flex gap-2 text-xs text-slate-500">
              <span>provider: <b className="text-slate-700">{runOutput.provider}</b></span>
              <span>model: <b className="text-slate-700">{runOutput.model}</b></span>
              {runOutput.label && <span>verification: <b className="text-[#C8102E]">{runOutput.label}</b></span>}
            </div>
            <pre className="whitespace-pre-wrap text-[12px] leading-5 text-slate-800">{runOutput.text}</pre>
          </div>
        )}
      </Card>

      {usage && (
        <>
          <h2 className="mt-10 text-lg font-bold text-[#16264A]">Usage Dashboard</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
            <MetricCard label="Requests" value={String(usage.totals.requests)} />
            <MetricCard label="Tokens (total)" value={usage.totals.totalTokens.toLocaleString()} />
            <MetricCard label="Prompt tokens" value={usage.totals.promptTokens.toLocaleString()} />
            <MetricCard label="Completion tokens" value={usage.totals.completionTokens.toLocaleString()} />
            <MetricCard label="Avg latency" value={`${usage.totals.avgLatencyMs} ms`} />
          </div>

          <div className="mt-4 overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><Th>Provider</Th><Th>Requests</Th><Th>Tokens</Th><Th>Avg latency</Th></tr>
              </thead>
              <tbody>
                {usage.byProvider.length === 0 && (
                  <tr><Td>No usage recorded yet.</Td><Td>{" "}</Td><Td>{" "}</Td><Td>{" "}</Td></tr>
                )}
                {usage.byProvider.map((r) => (
                  <tr key={r.providerKey} className="border-t border-slate-100">
                    <Td>{r.providerKey}</Td>
                    <Td>{r.requests}</Td>
                    <Td>{r.totalTokens.toLocaleString()}</Td>
                    <Td>{r.avgLatencyMs} ms</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded border border-slate-200 p-3">
              <div className="mb-2 text-sm font-semibold text-slate-700">By status</div>
              {usage.byStatus.map((s) => (
                <div key={s.status} className="flex justify-between text-xs text-slate-600">
                  <span>{s.status}</span><span className="font-semibold">{s.count}</span>
                </div>
              ))}
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="mb-2 text-sm font-semibold text-slate-700">By feature</div>
              {usage.byFeature.map((s) => (
                <div key={s.feature} className="flex justify-between text-xs text-slate-600">
                  <span>{s.feature}</span><span className="font-semibold">{s.requests} / {s.totalTokens.toLocaleString()} tk</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><Th>When</Th><Th>Provider</Th><Th>Feature</Th><Th>Status</Th><Th>Tokens</Th><Th>Latency</Th><Th>Error</Th></tr>
              </thead>
              <tbody>
                {usage.recent.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <Td>{new Date(r.createdAt).toLocaleString()}</Td>
                    <Td>{r.providerKey}</Td>
                    <Td>{r.feature}</Td>
                    <Td><StatusPill status={r.status === "OK" ? "ACTIVE" : "ERROR"} /> {r.status}</Td>
                    <Td>{r.totalTokens}</Td>
                    <Td>{r.latencyMs ?? "—"}</Td>
                    <Td className="max-w-[220px] truncate"><span title={r.error ?? ""}>{r.error ?? "—"}</span></Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}
