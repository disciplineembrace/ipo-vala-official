"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, StatusPill, Loading, DemoBadge, GmpBadge } from "@/components/ui";
import { fmtCr, fmtDateShort, fmtRs } from "@/lib/format";
import { IpoRow } from "@/components/ipo-table";

export default function CalendarPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<IpoRow[] | null>(null);

  useEffect(() => {
    fetch("/api/ipos")
      .then((r) => r.json())
      .then((d) => setRows(d.ipos ?? []))
      .catch(() => setRows([]));
  }, []);

  const groups = useMemo(() => {
    const f = (rows ?? []).filter((r) => !r.isDemo);
    const byStatus = (s: string[]) => f.filter((r) => s.includes(r.status));
    return [
      { label: "Open for subscription", items: byStatus(["OPEN"]) },
      { label: "Upcoming", items: byStatus(["UPCOMING"]) },
      { label: "Closed — awaiting allotment/listing", items: byStatus(["CLOSED"]) },
      { label: "Recently listed", items: byStatus(["LISTED"]).slice(0, 10) },
    ];
  }, [rows]);

  return (
    <div>
      <SectionTitle
        title={t("calendar_title")}
        sub={t("calendar_sub")}
      />
      {rows === null ? (
        <Loading />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.label}>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-[#C8102E]">
                {g.label}
                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
                  {g.items.length}
                </span>
              </h3>
              {g.items.length === 0 ? (
                <p className="text-sm text-slate-500">—</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {g.items.map((i) => (
                    <Card key={i.slug} className="p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/analysis/${i.slug}`}
                          className="text-sm font-bold text-[#16264A] hover:underline"
                        >
                          {i.name}
                        </Link>
                        <StatusPill status={i.status} />
                      </div>
                      {i.isDemo && <div className="mt-1"><DemoBadge /></div>}
                      <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                        <span>
                          Open <b>{fmtDateShort(i.openDate)}</b>
                        </span>
                        <span>
                          Close <b>{fmtDateShort(i.closeDate)}</b>
                        </span>
                        <span>
                          List <b>{fmtDateShort(i.listingDate)}</b>
                        </span>
                        <span>
                          Band{" "}
                          <b>
                            {fmtRs(i.priceLow, 0)}–{fmtRs(i.priceHigh, 0)}
                          </b>
                        </span>
                        <span>
                          Size <b>{fmtCr(i.issueSizeCr)}</b>
                        </span>
                        <span>
                          GMP{" "}
                          <b>
                            {i.gmp != null ? (
                              <>
                                {fmtRs(i.gmp, 0)} <GmpBadge />
                              </>
                            ) : (
                              "—"
                            )}
                          </b>
                        </span>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
