"use client";

import React, { startTransition, useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, MetricCard, StatusPill } from "@/components/ui";
import { fmtDate, fmtRs, fmtX } from "@/lib/format";

const field = "mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-[13px] font-normal";

export default function AdminPage() {
  const { t } = useI18n();
  const [token, setToken] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<{
    ipos: { id: number; slug: string; name: string; board: string; status: string; isDemo: boolean; gmp: number | null; gmpAsOf: string | null; subTotal: number | null; listingGainPct: number | null }[];
    totals: { predictions: number; outcomes: number; scorecards: number; evidences: number };
    models: { name: string; version: string; modelType: string; active: boolean }[];
    recentActions: { id: number; action: string; detail: string; createdAt: string }[];
    envConfigured: { adminToken: boolean; database: string };
  } | null>(null);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState<Record<string, string>>({});

  const load = async (tk: string) => {
    setError("");
    const r = await fetch("/api/admin", { headers: { "x-admin-token": tk } });
    if (!r.ok) {
      const d = await r.json().catch(() => ({ error: "unauthorized" }));
      setError(d.error ?? "unauthorized");
      setAuthed(false);
      return;
    }
    const d = await r.json();
    setData(d);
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
    const r = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-token": token },
      body: JSON.stringify({ action, ...extra }),
    });
    const d = await r.json();
    if (!r.ok) {
      setMsg(`Error: ${d.error ?? "failed"}`);
      return;
    }
    setMsg(`OK — ${action} ${JSON.stringify(d)}`);
    await load(token).catch(() => undefined);
  };

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-4">
      <SectionTitle title={t("admin_title")} sub={t("admin_sub")} />

      {!authed ? (
        <Card className="mx-auto max-w-md p-4">
          <h3 className="text-sm font-extrabold text-[#16264A]">Admin sign-in</h3>
          <p className="mt-1 text-xs text-slate-500">
            Enter ADMIN_TOKEN (set in the server environment). The panel stays disabled until the token is configured —
            there is no default password. Sessions are kept in this browser tab only.
          </p>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="ADMIN_TOKEN"
            className={field}
          />
          <button
            onClick={() => {
              sessionStorage.setItem("ipo_admin_token", token);
              load(token).catch(() => undefined);
            }}
            className="mt-3 w-full rounded bg-[#16264A] px-4 py-2 text-[13px] font-extrabold text-white hover:bg-[#22355F]"
          >
            Unlock panel
          </button>
          {error && <p className="mt-2 text-xs font-semibold text-[#C8102E]">{error}</p>}
        </Card>
      ) : data === null ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard label="IPOs tracked" value={String(data.ipos.length)} />
            <MetricCard label="Predictions" value={String(data.totals.predictions)} hint={`${data.totals.outcomes} outcomes`} />
            <MetricCard label="Scorecards" value={String(data.totals.scorecards)} hint={`${data.totals.evidences} evidence rows`} />
            <MetricCard label="Env" value={data.envConfigured.adminToken ? "token OK" : "no token"} hint={data.envConfigured.database} />
          </div>

          {msg && <div className="rounded border border-green-300 bg-green-50 p-2 text-xs font-semibold text-green-800">{msg}</div>}

          {/* Operations */}
          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">Operations (every action is logged)</h3>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-extrabold uppercase text-slate-500">Recompute engines</div>
                <label className="mt-2 block text-xs font-semibold text-slate-600">
                  Slug
                  <input value={form.slug ?? ""} onChange={(e) => set("slug", e.target.value)} placeholder="e.g. meesho" className={field} />
                </label>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => act("recompute-ipo", { slug: form.slug })} className="rounded bg-[#16264A] px-3 py-1.5 text-xs font-bold text-white">Recompute one</button>
                  <button onClick={() => act("recompute-all")} className="rounded bg-[#C8102E] px-3 py-1.5 text-xs font-bold text-white">Recompute ALL</button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-extrabold uppercase text-slate-500">Record listing outcome (source required)</div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input value={form.oSlug ?? ""} onChange={(e) => set("oSlug", e.target.value)} placeholder="slug" className={field} />
                  <input value={form.listingPrice ?? ""} onChange={(e) => set("listingPrice", e.target.value)} placeholder="listing price ₹" inputMode="decimal" className={field} />
                  <input value={form.ret30 ?? ""} onChange={(e) => set("ret30", e.target.value)} placeholder="30d return %" inputMode="decimal" className={field} />
                  <input value={form.ret90 ?? ""} onChange={(e) => set("ret90", e.target.value)} placeholder="90d return %" inputMode="decimal" className={field} />
                </div>
                <button
                  onClick={() =>
                    act("record-outcome", {
                      slug: form.oSlug,
                      listingPrice: Number(form.listingPrice) || null,
                      ret30: Number(form.ret30) || null,
                      ret90: Number(form.ret90) || null,
                      source: form.source || "admin entry",
                    })
                  }
                  className="mt-2 rounded bg-[#16264A] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Save outcome
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-extrabold uppercase text-slate-500">Update GMP (unofficial — source mandatory)</div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input value={form.gSlug ?? ""} onChange={(e) => set("gSlug", e.target.value)} placeholder="slug" className={field} />
                  <input value={form.gmp ?? ""} onChange={(e) => set("gmp", e.target.value)} placeholder="GMP ₹" inputMode="decimal" className={field} />
                  <input value={form.gmpSource ?? ""} onChange={(e) => set("gmpSource", e.target.value)} placeholder="source (e.g. press report 24 Dec)" className={`${field} col-span-2`} />
                </div>
                <button
                  onClick={() => act("update-gmp", { slug: form.gSlug, gmp: Number(form.gmp) || null, source: form.gmpSource })}
                  className="mt-2 rounded bg-[#16264A] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Save GMP
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-xs font-extrabold uppercase text-slate-500">Update subscription / status / tracking price</div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input value={form.sSlug ?? ""} onChange={(e) => set("sSlug", e.target.value)} placeholder="slug" className={field} />
                  <input value={form.subTotal ?? ""} onChange={(e) => set("subTotal", e.target.value)} placeholder="total sub (x)" inputMode="decimal" className={field} />
                  <input value={form.subQib ?? ""} onChange={(e) => set("subQib", e.target.value)} placeholder="QIB (x)" inputMode="decimal" className={field} />
                  <select value={form.newStatus ?? ""} onChange={(e) => set("newStatus", e.target.value)} className={field}>
                    <option value="">set status…</option>
                    {["UPCOMING", "OPEN", "CLOSED", "LISTED", "WITHDRAWN"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select value={form.horizon ?? ""} onChange={(e) => set("horizon", e.target.value)} className={field}>
                    <option value="">tracking horizon…</option>
                    {["30", "90", "180", "365"].map((h) => <option key={h} value={h}>{h}-day CMP</option>)}
                  </select>
                  <input value={form.trackPrice ?? ""} onChange={(e) => set("trackPrice", e.target.value)} placeholder="CMP ₹" inputMode="decimal" className={field} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    onClick={() => act("update-subscription", { slug: form.sSlug, subTotal: Number(form.subTotal) || null, subQib: Number(form.subQib) || null })}
                    className="rounded bg-[#16264A] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Save subscription
                  </button>
                  <button onClick={() => act("set-status", { slug: form.sSlug, status: form.newStatus })} className="rounded bg-[#16264A] px-3 py-1.5 text-xs font-bold text-white">
                    Set status
                  </button>
                  <button
                    onClick={() => act("record-tracking-price", { slug: form.sSlug, horizon: form.horizon, price: Number(form.trackPrice) || null })}
                    className="rounded bg-[#16264A] px-3 py-1.5 text-xs font-bold text-white"
                  >
                    Record CMP
                  </button>
                </div>
              </div>
            </div>
          </Card>

          {/* IPO table */}
          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">Tracked IPOs ({data.ipos.length})</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-500">
                    <th className="px-3 py-2">IPO</th><th className="px-3 py-2">Board</th><th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">GMP</th><th className="px-3 py-2">Sub</th><th className="px-3 py-2">List gain</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ipos.map((i) => (
                    <tr key={i.slug} className="border-b border-slate-100">
                      <td className="px-3 py-1.5 font-bold text-[#16264A]">
                        {i.name} {i.isDemo && <span className="text-[10px] font-bold text-amber-600">DEMO</span>}
                        <div className="text-[10px] font-normal text-slate-400">{i.slug}</div>
                      </td>
                      <td className="px-3 py-1.5 text-[11px]">{i.board}</td>
                      <td className="px-3 py-1.5"><StatusPill status={i.status} /></td>
                      <td className="px-3 py-1.5 text-[12px]">{fmtRs(i.gmp, 0)} <span className="text-[10px] text-slate-400">{fmtDate(i.gmpAsOf)}</span></td>
                      <td className="px-3 py-1.5 text-[12px]">{fmtX(i.subTotal)}</td>
                      <td className="px-3 py-1.5 text-[12px]">{i.listingGainPct != null ? `${i.listingGainPct.toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Audit log */}
          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">Recent admin actions</h3>
            <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
              {data.recentActions.map((a) => (
                <li key={a.id} className="border-b border-slate-100 pb-1">
                  <b>{a.action}</b> · {fmtDate(a.createdAt)} · <code className="text-[10px]">{a.detail.slice(0, 140)}</code>
                </li>
              ))}
              {data.recentActions.length === 0 && <li className="text-slate-400">No actions logged yet.</li>}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
