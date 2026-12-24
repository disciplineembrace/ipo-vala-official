"use client";

import React from "react";

/* ---------- Design system: Navy · Blue · Green · Red on light ground ----------
   Brand theme: navy headings, primary-blue actions, green growth accents,
   red reserved for LIVE / negative / warnings. */

export const NAVY = "#16264A";
export const NAVY_DEEP = "#0D1730";
export const BLUE = "#1D4FD8";
export const BLUE_DARK = "#1A46C4";
export const GREEN = "#16A34A";
export const RED = "#C8102E";

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionTitle({
  title,
  sub,
  dark = false,
}: {
  title: string;
  sub?: string;
  dark?: boolean;
}) {
  return (
    <div className="mb-4">
      <h2
        className={`text-xl sm:text-2xl font-bold tracking-tight ${
          dark ? "text-white" : "text-[#16264A]"
        }`}
      >
        {title}
      </h2>
      {sub && (
        <p
          className={`mt-1 text-sm max-w-3xl ${
            dark ? "text-slate-300" : "text-slate-600"
          }`}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

/** Verification label per research rules. */
export function VerifyBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    VERIFIED: "bg-green-100 text-green-800 border-green-300",
    PARTIALLY_VERIFIED: "bg-blue-100 text-blue-800 border-blue-300",
    UNVERIFIED: "bg-amber-100 text-amber-900 border-amber-300",
    DATA_UNAVAILABLE: "bg-slate-100 text-slate-600 border-slate-300",
  };
  const label =
    status === "DATA_UNAVAILABLE"
      ? "DATA UNAVAILABLE"
      : status === "PARTIALLY_VERIFIED"
        ? "PARTIALLY VERIFIED"
        : status;
  return (
    <span
      className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wide ${map[status] ?? map.UNVERIFIED}`}
    >
      {label}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    OPEN: "bg-[#C8102E] text-white",
    UPCOMING: "bg-[#1D4FD8] text-white",
    CLOSED: "bg-slate-700 text-white",
    LISTED: "bg-green-600 text-white",
    WITHDRAWN: "bg-slate-400 text-white",
  };
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${map[status] ?? "bg-slate-200 text-slate-700"}`}
    >
      {status}
    </span>
  );
}

export function RiskBadge({ level }: { level?: string | null }) {
  if (!level) return <span className="text-slate-400">—</span>;
  const map: Record<string, string> = {
    LOW: "bg-green-100 text-green-800 border-green-300",
    MEDIUM: "bg-amber-100 text-amber-900 border-amber-300",
    HIGH: "bg-[#C8102E] text-white border-[#C8102E]",
    // unchanged mapping — risk semantics stay red/amber/green
  };
  return (
    <span
      className={`inline-block whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-bold ${map[level] ?? "bg-slate-100"}`}
    >
      {level} RISK
    </span>
  );
}

export function VerdictBadge({ verdict }: { verdict?: string | null }) {
  if (!verdict) return <span className="text-slate-400">—</span>;
  const map: Record<string, { c: string; label: string }> = {
    APPLY: { c: "bg-green-700 text-white", label: "APPLY" },
    CONSIDER: { c: "bg-amber-500 text-black", label: "CONSIDER" },
    AVOID: { c: "bg-[#C8102E] text-white", label: "AVOID" },
    INSUFFICIENT_DATA: {
      c: "bg-slate-200 text-slate-700 border border-slate-400",
      label: "INSUFFICIENT DATA",
    },
  };
  const v = map[verdict] ?? { c: "bg-slate-200", label: verdict };
  return (
    <span
      className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-[10px] font-extrabold tracking-wider ${v.c}`}
    >
      {v.label}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span className="inline-block whitespace-nowrap rounded border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-amber-900">
      DEMO DATA
    </span>
  );
}

export function GmpBadge() {
  return (
    <span className="inline-block whitespace-nowrap rounded border border-[#C8102E] bg-red-50 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#C8102E]">
      UNOFFICIAL
    </span>
  );
}

/** Progress bar for category scores. */
export function ScoreBar({
  score,
  max,
  missing = false,
}: {
  score: number;
  max: number;
  missing?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, (score / max) * 100));
  return (
    <div className="h-2 w-full rounded bg-slate-200">
      <div
        className={`h-2 rounded ${missing ? "bg-slate-300" : pct >= 70 ? "bg-green-600" : pct >= 40 ? "bg-amber-500" : "bg-[#C8102E]"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Semi-circular probability gauge. */
export function ProbGauge({ prob }: { prob: number | null }) {
  const p = prob ?? 0;
  const angle = Math.PI * (1 - p);
  const x = 100 + 80 * Math.cos(angle);
  const y = 100 - 80 * Math.sin(angle);
  const color = p >= 0.7 ? "#15803d" : p >= 0.5 ? "#d97706" : "#C8102E";
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 200 110" className="w-44">
        <path
          d="M 20 100 A 80 80 0 0 1 180 100"
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <path
          d={`M 20 100 A 80 80 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`}
          fill="none"
          stroke={color}
          strokeWidth="16"
          strokeLinecap="round"
        />
        <text
          x="100"
          y="92"
          textAnchor="middle"
          fontSize="30"
          fontWeight="800"
          fill={prob == null ? "#94A3B8" : color}
        >
          {prob == null ? "—" : `${(p * 100).toFixed(0)}%`}
        </text>
      </svg>
      <span className="mt-1 text-xs font-semibold text-slate-600">
        Prob. of positive listing
      </span>
    </div>
  );
}

/** Simple SVG bar chart for calibration. */
export function CalibrationBars({
  data,
}: {
  data: { bin: string; predicted: number; actual: number; n: number }[];
}) {
  const max = 1;
  return (
    <div className="space-y-2">
      {data.map((d) => (
        <div key={d.bin} className="text-xs">
          <div className="mb-0.5 flex justify-between text-slate-600">
            <span className="font-semibold">{d.bin}</span>
            <span>
              n={d.n} · pred {(d.predicted * 100).toFixed(0)}% / actual{" "}
              {(d.actual * 100).toFixed(0)}%
            </span>
          </div>
          <div className="relative h-4 w-full rounded bg-slate-100">
            <div
              className="absolute h-4 rounded bg-[#1D4FD8]"
              style={{ width: `${(d.predicted / max) * 100}%`, opacity: 0.85 }}
            />
            <div
              className="absolute h-4 rounded bg-[#C8102E]"
              style={{ width: `${(d.actual / max) * 100}%`, opacity: 0.35 }}
            />
          </div>
        </div>
      ))}
      <p className="text-[11px] text-slate-500">
        Blue = model&apos;s average predicted probability · Red tint = realised
        positive rate (same bin). Bins with zero outcomes are hidden.
      </p>
    </div>
  );
}

export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`rounded-lg border border-[#C8102E]/40 bg-red-50 p-3 text-xs leading-relaxed text-slate-700 ${compact ? "" : "sm:p-4"}`}
    >
      <span className="font-extrabold text-[#C8102E]">
        Important disclaimer:{" "}
      </span>
      IPO VALA OFFICIAL is an independent research platform, NOT a
      SEBI-registered investment adviser. Nothing here is investment advice or a
      promise of returns. GMP figures are unofficial grey-market data and may be
      manipulated. IPOs carry risk of capital loss. Always read the RHP and
      consult a SEBI-registered adviser before investing. દરેક નિર્ણય પહેલાં
      પોતાની તપાસ કરો.
    </div>
  );
}

/** Metric card for accuracy dashboard. */
export function MetricCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-center shadow-sm">
      <div className="text-lg font-extrabold text-[#16264A] sm:text-xl">
        {value}
      </div>
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      {hint && <div className="mt-0.5 text-[10px] text-slate-400">{hint}</div>}
    </div>
  );
}

export function Th({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`whitespace-nowrap border-b border-slate-300 bg-slate-50 px-2.5 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-600 ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <td
      className={`border-b border-slate-100 px-2.5 py-2 text-[13px] text-slate-700 ${className}`}
    >
      {children}
    </td>
  );
}

export function Loading() {
  return (
    <div className="flex items-center justify-center py-10 text-sm text-slate-500">
      <span className="mr-2 inline-block h-3 w-3 animate-pulse rounded-full bg-[#1D4FD8]" />
      Loading data…
    </div>
  );
}

export function ErrorBox({ msg }: { msg: string }) {
  return (
    <div className="rounded-lg border border-[#C8102E] bg-red-50 p-3 text-sm text-[#7a0c1f]">
      {msg}
    </div>
  );
}
