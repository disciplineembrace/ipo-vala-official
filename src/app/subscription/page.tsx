"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, StatusPill } from "@/components/ui";
import { fmtCr, fmtDate, fmtRs, fmtX } from "@/lib/format";

interface SubData {
  note: string;
  ipos: {
    slug: string;
    name: string;
    board: string;
    status: string;
    issuePrice: number | null;
    priceLow: number | null;
    priceHigh: number | null;
    issueSizeCr: number | null;
    subTotal: number | null;
    subQib: number | null;
    subNii: number | null;
    subRetail: number | null;
    subAsOf: string | null;
    records: {
      id: number;
      label: string | null;
      qib: number | null;
      nii: number | null;
      retail: number | null;
      total: number | null;
      asOf: string | null;
      source: string | null;
    }[];
  }[];
}

export default function SubscriptionPage() {
  const { t } = useI18n();
  const [data, setData] = useState<SubData | null>(null);

  useEffect(() => {
    fetch("/api/subscription")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ note: "", ipos: [] }));
  }, []);

  const strength = (x: number | null) => {
    if (x == null) return "text-slate-400";
    if (x >= 10) return "text-green-700 font-bold";
    if (x >= 2) return "text-[#16264A] font-semibold";
    if (x < 1) return "text-[#C8102E] font-semibold";
    return "";
  };

  return (
    <div className="space-y-4">
      <SectionTitle
        title={t("nav_subscription") + " — QIB / NII / Retail demand"}
        sub={data?.note ?? ""}
      />
      {data === null ? (
        <Loading />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="financial w-full min-w-[900px]">
              <thead>
                <tr>
                  <ThLike>IPO</ThLike>
                  <ThLike>Board / Status</ThLike>
                  <ThLike>Issue</ThLike>
                  <ThLike>QIB</ThLike>
                  <ThLike>NII</ThLike>
                  <ThLike>Retail</ThLike>
                  <ThLike>Total</ThLike>
                  <ThLike>As of</ThLike>
                </tr>
              </thead>
              <tbody>
                {data.ipos.map((i) => (
                  <tr key={i.slug} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <Link href={`/analysis/${i.slug}`} className="text-[13px] font-bold text-[#16264A] hover:underline">
                        {i.name}
                      </Link>
                      <div className="text-[11px] text-slate-500">{fmtCr(i.issueSizeCr)}</div>
                    </td>
                    <td className="px-3 py-2">
                      <span className="text-[11px] text-slate-600">{i.board}</span> <StatusPill status={i.status} />
                    </td>
                    <td className="px-3 py-2 text-[12px]">
                      {fmtRs(i.priceLow, 0)}–{fmtRs(i.priceHigh, 0)}
                    </td>
                    <td className={`px-3 py-2 text-[13px] ${strength(i.subQib)}`}>{fmtX(i.subQib)}</td>
                    <td className={`px-3 py-2 text-[13px] ${strength(i.subNii)}`}>{fmtX(i.subNii)}</td>
                    <td className={`px-3 py-2 text-[13px] ${strength(i.subRetail)}`}>{fmtX(i.subRetail)}</td>
                    <td className={`px-3 py-2 text-[13px] ${strength(i.subTotal)}`}>{fmtX(i.subTotal)}</td>
                    <td className="px-3 py-2 text-[11px] text-slate-500">{fmtDate(i.subAsOf)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="p-4">
        <h3 className="text-sm font-extrabold text-[#16264A]">How to read subscription data</h3>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
          <li>· <b>QIB</b> (Qualified Institutional Buyers) is the demand signal with the most information content — institutions do real diligence.</li>
          <li>· Total below 1x means the issue was undersubscribed; underwritten issues still list but rarely at a premium.</li>
          <li>· Category splits are shown exactly as captured, with capture date. We do not extrapolate final-day surges.</li>
        </ul>
      </Card>
    </div>
  );
}

function ThLike({ children }: { children: React.ReactNode }) {
  return (
    <th className="whitespace-nowrap border-b border-slate-300 bg-slate-50 px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wide text-slate-600">
      {children}
    </th>
  );
}
