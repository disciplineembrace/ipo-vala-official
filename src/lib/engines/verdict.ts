/**
 * VERDECIDER — APPLY / CONSIDER / AVOID logic
 *
 * Decision table (fixed, shown to the user):
 *   - coverage < 60 of 100 assessable points  -> INSUFFICIENT_DATA (manual review)
 *   - score >= 70, no HIGH red flags          -> APPLY
 *   - score >= 70 with HIGH red flag          -> CONSIDER (capped)
 *   - score 50..70                            -> CONSIDER
 *   - score < 50                              -> AVOID
 *   - 2+ HIGH red flags, or MAJOR litigation  -> AVOID regardless of score
 *
 * Explanations are always returned so the user can audit the decision.
 */

import { RedFlagsOutput, Verdict } from "@/lib/types";

export function decideVerdict(args: {
  totalScore: number;
  coverage: number; // assessable points out of 100
  redFlags: RedFlagsOutput;
}): Verdict {
  const { totalScore, coverage, redFlags } = args;

  if (coverage < 60) return "INSUFFICIENT_DATA";
  if (redFlags.highCount >= 2) return "AVOID";
  if (
    redFlags.flags.some(
      (f) => f.id === "regulatory" && f.severity === "HIGH"
    )
  )
    return "AVOID";

  if (totalScore < 50) return "AVOID";
  if (totalScore >= 70) return redFlags.highCount > 0 ? "CONSIDER" : "APPLY";
  return "CONSIDER";
}

export function verdictExplanation(verdict: Verdict): string {
  switch (verdict) {
    case "APPLY":
      return "Score, cash-flow quality and red-flag screens all clear the fixed thresholds. Size the position within your own risk budget — this is research support, not a guarantee.";
    case "CONSIDER":
      return "Mixed evidence: either the score sits in the middle band or a HIGH-severity red flag caps an otherwise strong profile. Read the flagged section before deciding.";
    case "AVOID":
      return "Score and/or red-flag screen breach the fixed thresholds. The burden of proof is on the company, not the investor.";
    case "INSUFFICIENT_DATA":
      return "Fewer than 60 of 100 score points could be assessed from verified data. No verdict is issued — fill the data gaps or read the RHP yourself first.";
  }
}
