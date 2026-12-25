"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/context";
import { Card, SectionTitle, Loading, VerdictBadge, StatusPill, DemoBadge } from "@/components/ui";

interface Row {
  slug: string;
  name: string;
  board: string;
  sector: string;
  status: string;
  isDemo: boolean;
  scoreVerdict: string | null;
  scoreTotal: number | null;
  scoreCoverage: number | null;
  prediction: { probPositive: number | null; confidence: number | null; riskLevel: string | null } | null;
}

export default function AnalysisListPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [showDemo, setShowDemo] = useState(false);

  useEffect(() => {
    fetch("/api/ipos")
      .then((r) => r.json())
      .then((d) => setRows(d.ipos ?? []))
      .catch(() => setRows([]));
  }, []);

  return (
    <div>
      <SectionTitle
        title={t("nav_analysis")}
        sub="Every report pairs a Listing AI demand model with a Fundamental AI 100-point score, a red-flag screen, and a labelled evidence table. Verdicts are APPLY / CONSIDER / AVOID — with INSUFFICIENT DATA shown honestly where the RHP work is not done."
      />
      <div className="mb-3 flex items-center justify-between">
        <label className="flex items-center gap-1 text-[11px] text-slate-600">
          <input type="checkbox" checked={showDemo} onChange={(e) => setShowDemo(e.target.checked)} />
          include DEMO report (worked example)
        </label>
        <span className="text-[11px] text-slate-500">{rows?.length ?? 0} records</span>
      </div>
      {rows === null ? (
        <Loading />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows
            .filter((r) => showDemo || !r.isDemo)
            .map((r) => (
              <Card key={r.slug} className="p-4 transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/analysis/${r.slug}`}
                      className="text-[15px] font-extrabold text-[#16264A] hover:underline"
                    >
                      {r.name}
                    </Link>
                    {r.isDemo && <> <DemoBadge /></>}
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {r.sector} · {r.board}
                    </div>
                  </div>
                  <StatusPill status={r.status} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                  <span className="text-slate-600">
                    Fundamental:{" "}
                    {r.scoreCoverage != null && r.scoreCoverage > 0 ? (
                      <b>{r.scoreTotal}/{r.scoreCoverage} pts</b>
                    ) : (
                      <span className="italic text-slate-500">RHP inputs pending</span>
                    )}
                  </span>
                  <span className="text-slate-600">
                    Listing prob.:{" "}
                    <b>{r.prediction?.probPositive != null ? `${(r.prediction.probPositive * 100).toFixed(0)}%` : "—"}</b>
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <VerdictBadge verdict={r.scoreVerdict} />
                  <Link
                    href={`/analysis/${r.slug}`}
                    className="rounded bg-[#16264A] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#22355F]"
                  >
                    {t("view_report")} →
                  </Link>
                </div>
              </Card>
            ))}
        </div>
      )}
    </div>
  );
}
