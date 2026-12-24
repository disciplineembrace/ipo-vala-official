"use client";

import React, { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, GmpBadge } from "@/components/ui";
import { fmtDate, fmtPct, fmtRs } from "@/lib/format";

interface GmpData {
  warning: string;
  latest: {
    slug: string;
    name: string;
    board: string;
    gmp: number | null;
    gmpPct: number | null;
    gmpAsOf: string | null;
    gmpSource: string | null;
    issuePrice: number | null;
    priceHigh: number | null;
    status: string;
  }[];
  records: {
    id: number;
    date: string;
    gmpRs: number;
    gmpPct: number;
    sourceType: string;
    source: string | null;
    ipo: { slug: string; name: string; board: string; issuePrice: number | null; priceHigh: number | null; status: string };
  }[];
}

export default function GmpPage() {
  const { t } = useI18n();
  const [data, setData] = useState<GmpData | null>(null);

  useEffect(() => {
    fetch("/api/gmp")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ warning: "", latest: [], records: [] }));
  }, []);

  return (
    <div className="space-y-6">
      <SectionTitle
        title="GMP — Grey Market Premium (Unofficial)"
        sub="Grey-market quotes live outside the regulated market. This page exists to show them with their sources — and to show how little they can be trusted."
      />

      <div className="rounded-lg border-2 border-[#C8102E] bg-red-50 p-4">
        <div className="flex items-center gap-2 text-sm font-extrabold text-[#C8102E]">
          <GmpBadge /> {t("label_gmp")}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-700">
          {data?.warning ??
            "GMP is unofficial, unregulated, unverified and frequently manipulated. It is shown for awareness only."}
        </p>
        <ul className="mt-2 space-y-1 text-xs text-slate-700">
          <li>· No exchange or SEBI source publishes GMP. Every quote here is third-party and dated.</li>
          <li>· GMP-to-listing correlation is weak: the expected-return band on each prediction deliberately haircuts it.</li>
          <li>· A missing GMP below means <b>no dated source exists</b> — the platform will not invent one.</li>
        </ul>
      </div>

      {data === null ? (
        <Loading />
      ) : (
        <>
          <section>
            <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-600">
              Tracked GMP quotes (with dated sources)
            </h3>
            <Card>
              <div className="overflow-x-auto">
                <table className="financial w-full min-w-[720px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                      <th className="px-3 py-2">IPO</th>
                      <th className="px-3 py-2">GMP</th>
                      <th className="px-3 py-2">% of issue price</th>
                      <th className="px-3 py-2">As of</th>
                      <th className="px-3 py-2">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.latest.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-sm text-slate-500">
                          {t("no_data")}
                        </td>
                      </tr>
                    ) : (
                      data.latest.map((g) => (
                        <tr key={g.slug} className="border-b border-slate-100">
                          <td className="px-3 py-2 text-[13px] font-semibold text-[#16264A]">
                            {g.name}
                            <div className="text-[11px] font-normal text-slate-500">{g.board} · {g.status}</div>
                          </td>
                          <td className="px-3 py-2 text-[13px] font-bold">
                            {fmtRs(g.gmp, 0)} <GmpBadge />
                          </td>
                          <td className="px-3 py-2 text-[13px]">{g.gmpPct != null ? fmtPct(g.gmpPct) : "—"}</td>
                          <td className="px-3 py-2 text-[12px]">{fmtDate(g.gmpAsOf)}</td>
                          <td className="px-3 py-2 text-[11px] text-slate-500">{g.gmpSource ?? "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-slate-600">
              GMP history records
            </h3>
            <Card>
              <div className="overflow-x-auto">
                <table className="financial w-full min-w-[640px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">IPO</th>
                      <th className="px-3 py-2">GMP</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.records.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-sm text-slate-500">
                          No dated GMP records yet — quotes appear only with a named source.
                        </td>
                      </tr>
                    ) : (
                      data.records.map((r) => (
                        <tr key={r.id} className="border-b border-slate-100">
                          <td className="px-3 py-2 text-[12px]">{fmtDate(r.date)}</td>
                          <td className="px-3 py-2 text-[13px]">{r.ipo.name}</td>
                          <td className="px-3 py-2 text-[13px] font-semibold">
                            {fmtRs(r.gmpRs, 0)} ({fmtPct(r.gmpPct)})
                          </td>
                          <td className="px-3 py-2">
                            <GmpBadge />
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-500">{r.source ?? "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>

          <Card className="p-4">
            <h3 className="text-sm font-extrabold text-[#16264A]">
              How the platform treats GMP
            </h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-700">
              <li>Stored only when a dated, named source exists (press report, tracker page).</li>
              <li>Always labelled UNOFFICIAL next to the number.</li>
              <li>In Listing AI it carries 30% weight maximum, its score is capped at high values (froth), and the expected-return anchor is haircut by 50% against the comparable-IPO median.</li>
              <li>Every prediction repeats the warning: grey-market data is unverified.</li>
            </ol>
          </Card>
        </>
      )}
    </div>
  );
}
