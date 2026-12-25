"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, StatusPill } from "@/components/ui";
import { fmtRs, fmtDate } from "@/lib/format";

interface Row {
  slug: string;
  name: string;
  board: string;
  status: string;
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  listingDate: string | null;
  registrar: string | null;
  registrarUrl: string | null;
  priceLow: number | null;
  priceHigh: number | null;
  issuePrice: number | null;
}

interface Data {
  ipos: Row[];
  officialLinks: { label: string; url: string }[];
  registrars: { name: string; url: string }[];
  note: string;
}

export default function AllotmentPage() {
  const { t } = useI18n();
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    fetch("/api/allotment")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ ipos: [], officialLinks: [], registrars: [], note: "" }));
  }, []);

  return (
    <div className="space-y-4">
      <SectionTitle title={t("allotment_title")} sub={t("allotment_sub")} />

      {data === null ? (
        <Loading />
      ) : (
        <>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-300 text-[10px] uppercase text-slate-500">
                    <th className="px-3 py-2">IPO</th>
                    <th className="px-3 py-2">Board</th>
                    <th className="px-3 py-2">Open</th>
                    <th className="px-3 py-2">Close</th>
                    <th className="px-3 py-2">Allotment (expected/announced)</th>
                    <th className="px-3 py-2">Listing</th>
                    <th className="px-3 py-2">Registrar</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ipos.map((i) => (
                    <tr key={i.slug} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="px-3 py-2">
                        <Link href={`/analysis/${i.slug}`} className="font-bold text-[#16264A] hover:underline">{i.name}</Link>
                        <div className="text-[11px] text-slate-500">{fmtRs(i.issuePrice ?? i.priceHigh, 0)}</div>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-slate-600">{i.board}</td>
                      <td className="px-3 py-2 text-[12px]">{fmtDate(i.openDate)}</td>
                      <td className="px-3 py-2 text-[12px]">{fmtDate(i.closeDate)}</td>
                      <td className="px-3 py-2 text-[12px] font-semibold text-[#16264A]">
                        {i.allotmentDate ? fmtDate(i.allotmentDate) : <span className="text-slate-400">pending — announced by registrar</span>}
                      </td>
                      <td className="px-3 py-2 text-[12px]">{fmtDate(i.listingDate)}</td>
                      <td className="px-3 py-2 text-[12px]">
                        {i.registrarUrl ? (
                          <a href={i.registrarUrl} target="_blank" rel="noopener noreferrer" className="text-[#C8102E] hover:underline">{i.registrar ?? "registrar"}</a>
                        ) : (
                          <span className="text-slate-400">see RHP cover page</span>
                        )}
                      </td>
                      <td className="px-3 py-2"><StatusPill status={i.status} /></td>
                    </tr>
                  ))}
                  {data.ipos.length === 0 && (
                    <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">{t("no_data")}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-4">
              <h3 className="text-sm font-extrabold text-[#16264A]">Official status-check links (use these only)</h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {data.officialLinks.map((l) => (
                  <li key={l.url}>
                    · <a href={l.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#16264A] hover:underline">{l.label}</a>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-4">
              <h3 className="text-sm font-extrabold text-[#16264A]">Registrars (official IPO status pages)</h3>
              <ul className="mt-2 space-y-1.5 text-xs">
                {data.registrars.map((r) => (
                  <li key={r.url}>
                    · <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#16264A] hover:underline">{r.name}</a>
                  </li>
                ))}
              </ul>
              <p className="mt-3 rounded bg-slate-50 p-2 text-[11px] text-slate-500">{data.note}</p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
