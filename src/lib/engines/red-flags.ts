/**
 * RED FLAG DETECTOR — v1.0
 *
 * Rule-based detection of the mission's nine red-flag families.
 * Each flag returns severity, the evidence used and a plain explanation.
 * If the underlying inputs are missing, the flag family reports
 * "not assessable" rather than pretending the risk is absent.
 */

import { FundamentalInput, RedFlag, RedFlagsOutput } from "@/lib/types";

const num = (v: number | null | undefined): v is number =>
  v !== null && v !== undefined && isFinite(v);

export function detectRedFlags(input: FundamentalInput): RedFlagsOutput {
  const flags: RedFlag[] = [];
  const notAssessable: string[] = [];
  const rev = Array.isArray(input.revenue) ? input.revenue : [];
  const pat = Array.isArray(input.pat) ? input.pat : [];
  const cfo = Array.isArray(input.cfo) ? input.cfo : [];
  const rec = Array.isArray(input.receivables) ? input.receivables : [];

  const rev2 = rev.filter(num);
  const pat2 = pat.filter(num);
  const cfo2 = cfo.filter(num);

  // 1. Poor cash flow (CFO vs PAT)
  if (cfo2.length && pat2.length) {
    const cfoSum = cfo2.reduce((s, v) => s + v, 0);
    const patSum = pat2.reduce((s, v) => s + v, 0);
    if (patSum > 0) {
      const ratio = cfoSum / patSum;
      if (cfo2[cfo2.length - 1] < 0 || ratio < 0.5) {
        flags.push({
          id: "cash-flow",
          severity: "HIGH",
          title: "Poor operating cash flow",
          evidence: `Cumulative CFO ₹${cfoSum.toFixed(1)} Cr vs cumulative PAT ₹${patSum.toFixed(1)} Cr (ratio ${ratio.toFixed(2)}).`,
          explanation:
            "Reported profit is not converting into cash. Companies where profit consistently outruns cash flow are a classic earnings-quality warning.",
        });
      } else if (ratio < 0.8) {
        flags.push({
          id: "cash-flow",
          severity: "MEDIUM",
          title: "Weak cash conversion",
          evidence: `CFO/PAT ratio ${ratio.toFixed(2)} over the disclosed period.`,
          explanation:
            "Profit is only partially backed by operating cash; check working-capital terms and receivable ageing in the RHP.",
        });
      }
    }
  } else {
    notAssessable.push("cash-flow");
  }

  // 2. Rising receivables
  if (rec.filter(num).length >= 2 && rev2.length >= 2) {
    const recGrowth = (rec[rec.length - 1]! / Math.max(rec[0]!, 0.01) - 1) * 100;
    const revGrowth = (rev2[rev2.length - 1] / Math.max(rev2[0], 0.01) - 1) * 100;
    const recRatio = (rec[rec.length - 1]! / rev2[rev2.length - 1]) * 100;
    if (recGrowth > revGrowth + 10) {
      flags.push({
        id: "receivables",
        severity: recRatio > 25 ? "HIGH" : "MEDIUM",
        title: "Receivables growing faster than revenue",
        evidence: `Receivables grew ${recGrowth.toFixed(0)}% vs revenue ${revGrowth.toFixed(0)}%; receivables are ${recRatio.toFixed(0)}% of latest revenue.`,
        explanation:
          "When trade receivables outrun sales, revenue quality deteriorates and can indicate channel stuffing or lenient credit terms.",
      });
    }
  } else {
    notAssessable.push("receivables");
  }

  // 3. Sudden profit growth
  if (pat2.length >= 2 && rev2.length >= 2 && rev2[0] > 0 && pat2[0] > 0) {
    const revGrowth = (rev2[rev2.length - 1] / rev2[0] - 1) * 100;
    const patGrowth = (pat2[pat2.length - 1] / pat2[0] - 1) * 100;
    const mNow = (pat2[pat2.length - 1] / rev2[rev2.length - 1]) * 100;
    const mPrev = (pat2[0] / rev2[0]) * 100;
    if (patGrowth - revGrowth > 25 && mNow - mPrev > 3) {
      flags.push({
        id: "profit-jump",
        severity: "MEDIUM",
        title: "Sudden margin / profit jump",
        evidence: `PAT grew ${patGrowth.toFixed(0)}% vs revenue ${revGrowth.toFixed(0)}%; net margin moved from ${mPrev.toFixed(1)}% to ${mNow.toFixed(1)}%.`,
        explanation:
          "Profit rising far faster than revenue deserves scrutiny: one-off gains, accounting changes or unsustainable pricing should be ruled out in the RHP.",
      });
    }
  }

  // 4. Customer concentration
  if (num(input.topCustomerPct)) {
    if (input.topCustomerPct! > 50) {
      flags.push({
        id: "customer-concentration",
        severity: "HIGH",
        title: "Heavy customer concentration",
        evidence: `Single largest customer contributes ${input.topCustomerPct}% of revenue.`,
        explanation:
          "Losing this one relationship would remove more than half of revenue. Check contract tenures and renewals in the RHP risk section.",
      });
    } else if (input.topCustomerPct! > 30) {
      flags.push({
        id: "customer-concentration",
        severity: "MEDIUM",
        title: "Meaningful customer concentration",
        evidence: `Single largest customer contributes ${input.topCustomerPct}% of revenue.`,
        explanation: "Dependence on a dominant client raises renewal and pricing risk.",
      });
    }
  } else {
    notAssessable.push("customer-concentration");
  }
  if (num(input.top3CustomersPct) && input.top3CustomersPct! > 80) {
    flags.push({
      id: "customer-concentration-3",
      severity: "MEDIUM",
      title: "Top-3 customers dominate revenue",
      evidence: `Top 3 customers contribute ${input.top3CustomersPct}% of revenue.`,
      explanation: "A very narrow revenue base magnifies any single customer shock.",
    });
  }

  // 5. Related-party transactions
  if (num(input.relatedPartyTxnPct)) {
    if (input.relatedPartyTxnPct! > 10) {
      flags.push({
        id: "rpt",
        severity: "HIGH",
        title: "Heavy related-party transactions",
        evidence: `RPTs equal ${input.relatedPartyTxnPct}% of revenue.`,
        explanation:
          "Large related-party sales can hide transfer-pricing distortions; check arm's-length disclosures in the RHP.",
      });
    } else if (input.relatedPartyTxnPct! > 5) {
      flags.push({
        id: "rpt",
        severity: "MEDIUM",
        title: "Material related-party transactions",
        evidence: `RPTs equal ${input.relatedPartyTxnPct}% of revenue.`,
        explanation: "Monitor whether RPTs are declining post-IPO as promised in the RHP.",
      });
    }
  } else {
    notAssessable.push("rpt");
  }

  // 6. Auditor change / quality
  if (input.auditorChangedRecently === true) {
    flags.push({
      id: "auditor-change",
      severity: "MEDIUM",
      title: "Auditor changed recently",
      evidence: "Statutory auditor replaced within the last two years (per RHP).",
      explanation:
        "Auditor exits or switches just before an IPO occasionally precede disagreements over accounting policies.",
    });
  }
  if (input.auditorTier === "SMALL") {
    flags.push({
      id: "auditor-quality",
      severity: "LOW",
      title: "Small / lesser-known audit firm",
      evidence: "Statutory auditor is not an established mid-tier or large firm.",
      explanation: "Audit depth for complex accounting matters may be limited.",
    });
  }
  if (input.auditorTier == null && input.auditorChangedRecently == null) {
    notAssessable.push("auditor");
  }

  // 7. Large OFS (promoter selling)
  if (num(input.ofsPct)) {
    if (input.ofsPct! > 75) {
      flags.push({
        id: "ofs",
        severity: "HIGH",
        title: "Issue is mostly an Offer for Sale",
        evidence: `OFS is ${input.ofsPct}% of the issue size.`,
        explanation:
          "Almost all money exits to selling shareholders instead of funding the business — strong cash-out signal.",
      });
    } else if (input.ofsPct! > 50) {
      flags.push({
        id: "ofs",
        severity: "MEDIUM",
        title: "Majority-OfS structure",
        evidence: `OFS is ${input.ofsPct}% of the issue size.`,
        explanation:
          "More than half the proceeds go to existing holders rather than the company. Check promoter stake retained post-issue.",
      });
    }
  } else {
    notAssessable.push("ofs");
  }

  // 8. Excessive valuation
  if (num(input.pe) && num(input.peerPe) && input.peerPe! > 0) {
    const ratio = input.pe! / input.peerPe!;
    if (ratio > 2) {
      flags.push({
        id: "valuation",
        severity: "HIGH",
        title: "Valuation far above peers",
        evidence: `Issue P/E ${input.pe!.toFixed(1)} is ${ratio.toFixed(1)}x the peer median ${input.peerPe!.toFixed(1)}.`,
        explanation:
          "Paying twice the peer group leaves little margin of safety; the price already discounts flawless execution.",
      });
    } else if (ratio > 1.5) {
      flags.push({
        id: "valuation",
        severity: "MEDIUM",
        title: "Valuation premium over peers",
        evidence: `Issue P/E ${input.pe!.toFixed(1)} is ${ratio.toFixed(1)}x the peer median ${input.peerPe!.toFixed(1)}.`,
        explanation: "A premium price demands above-average growth delivery from day one.",
      });
    }
  } else {
    notAssessable.push("valuation");
  }

  // 9. Regulatory / litigation risk
  if (input.materialLitigation === "SIGNIFICANT" || input.materialLitigation === "MAJOR") {
    flags.push({
      id: "regulatory",
      severity: input.materialLitigation === "MAJOR" ? "HIGH" : "MEDIUM",
      title: "Material legal / regulatory proceedings",
      evidence: `RHP legal chapter discloses ${input.materialLitigation} proceedings.`,
      explanation:
        "Pending actions against the company or promoters can impair operations, reputation or licence conditions.",
    });
  } else if (input.materialLitigation == null) {
    notAssessable.push("regulatory");
  }

  const highCount = flags.filter((f) => f.severity === "HIGH").length;
  const mediumCount = flags.filter((f) => f.severity === "MEDIUM").length;
  const lowCount = flags.filter((f) => f.severity === "LOW").length;

  return {
    flags,
    highCount,
    mediumCount,
    lowCount,
    assessed: notAssessable.length === 0 || flags.length > 0,
    note:
      notAssessable.length > 0
        ? `Not assessable from current data: ${Array.from(new Set(notAssessable)).join(", ")}. Absence of a flag here is NOT evidence of absence of risk.`
        : "All nine red-flag families assessed from disclosed data.",
  };
}
