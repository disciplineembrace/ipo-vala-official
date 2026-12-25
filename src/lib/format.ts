/** Formatting helpers (Indian market conventions, IST timezone). */

export function fmtRs(v: number | null | undefined, dp = 2): string {
  if (v === null || v === undefined || !isFinite(v)) return "—";
  return `₹${v.toFixed(dp)}`;
}

export function fmtCr(v: number | null | undefined): string {
  if (v === null || v === undefined || !isFinite(v)) return "—";
  if (v >= 100000) return `₹${(v / 100000).toFixed(2)} lakh Cr`;
  return `₹${v.toFixed(v >= 100 ? 0 : 2)} Cr`;
}

export function fmtPct(v: number | null | undefined, dp = 1): string {
  if (v === null || v === undefined || !isFinite(v)) return "—";
  return `${v > 0 ? "+" : ""}${v.toFixed(dp)}%`;
}

export function fmtX(v: number | null | undefined): string {
  if (v === null || v === undefined || !isFinite(v)) return "—";
  return `${v.toFixed(2)}x`;
}

export function fmtDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export function fmtDateShort(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}

export function pctColor(v: number | null | undefined): string {
  if (v === null || v === undefined || !isFinite(v)) return "text-gray-500";
  return v > 0 ? "text-green-700" : v < 0 ? "text-[#C8102E]" : "text-gray-600";
}
