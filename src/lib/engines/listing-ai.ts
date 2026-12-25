/**
 * LISTING AI — v1.0
 *
 * Transparent weighted model that estimates the probability of a positive
 * listing (listing price > issue price) and an expected listing-return range.
 *
 * Design principles:
 *  - Uses ONLY data available BEFORE listing (GMP, subscription, valuation,
 *    sentiment, comparable IPO outcomes). No post-listing inputs, no leakage.
 *  - Every factor score, weight and contribution is returned so the user can
 *    audit exactly why a prediction was made.
 *  - GMP is unofficial by nature; confidence drops sharply when inputs are
 *    missing. The output always carries warnings when data is incomplete.
 *
 * This is an estimation aid, NOT investment advice and NOT a guarantee.
 */

import {
  ListingAIInput,
  ListingAIOutput,
  FactorDetail,
  Sentiment,
} from "@/lib/types";
import { MODEL_REGISTRY } from "./weights";

const W = MODEL_REGISTRY.listingAI.weights;
const VERSION = MODEL_REGISTRY.listingAI.version;
const NAME = MODEL_REGISTRY.listingAI.name;

/** Linear interpolation on a piecewise curve: [x, score 0..100] points. */
function curve(points: [number, number][], x: number | null | undefined): number | null {
  if (x === null || x === undefined || !isFinite(x)) return null;
  const pts = points;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    if (x >= x0 && x <= x1) {
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return pts[pts.length - 1][1];
}

function logistic(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

/** GMP % -> factor score. Very high GMP is capped (speculative froth). */
const GMP_CURVE: [number, number][] = [
  [-10, 5],
  [-5, 25],
  [0, 40],
  [5, 55],
  [10, 68],
  [15, 76],
  [25, 84],
  [40, 88],
  [60, 82], // froth cap: extremely high GMP often mean-reverts
  [100, 70],
];

/** Total subscription (x) -> factor score. */
const SUB_CURVE: [number, number][] = [
  [0.2, 8],
  [1, 25],
  [2, 42],
  [5, 58],
  [10, 68],
  [30, 78],
  [80, 85],
  [200, 90],
  [400, 88], // extreme oversubscription can also signal froth
];

/** QIB subscription (x) -> factor score. */
const QIB_CURVE: [number, number][] = [
  [0.2, 8],
  [1, 25],
  [2, 45],
  [5, 60],
  [10, 70],
  [30, 80],
  [80, 88],
  [150, 90],
];

/** Valuation gap % (premium of IPO P/E over peer median) -> factor score. */
const VALUATION_CURVE: [number, number][] = [
  [-40, 88],
  [-20, 78],
  [-5, 68],
  [0, 58],
  [15, 46],
  [40, 30],
  [80, 18],
  [150, 8],
];

export function computeListingPrediction(input: ListingAIInput): ListingAIOutput {
  const factors: FactorDetail[] = [];
  const warnings: string[] = [];
  const rationale: string[] = [];

  // 1. GMP factor (weight 0.30)
  const gmpScore = curve(GMP_CURVE, input.gmpPct);
  factors.push({
    key: "gmp",
    weight: W.gmp,
    score: gmpScore,
    contribution: gmpScore === null ? null : gmpScore * W.gmp,
    status: input.gmpPct == null ? "DATA_UNAVAILABLE" : "UNVERIFIED",
    note:
      input.gmpPct == null
        ? "No GMP recorded — grey-market premium is unofficial and unverified."
        : `GMP ${input.gmpPct.toFixed(1)}% of issue price (unofficial grey market, unverified).`,
  });

  // 2. Subscription factor (weight 0.25): 60% total, 40% QIB
  const totalScore = curve(SUB_CURVE, input.subTotal);
  const qibScore = curve(QIB_CURVE, input.subQib);
  let subScore: number | null = null;
  if (totalScore !== null && qibScore !== null) {
    subScore = 0.6 * totalScore + 0.4 * qibScore;
  } else if (totalScore !== null) {
    subScore = totalScore;
  } else if (qibScore !== null) {
    subScore = qibScore;
  }
  factors.push({
    key: "subscription",
    weight: W.subscription,
    score: subScore,
    contribution: subScore === null ? null : subScore * W.subscription,
    status: subScore === null ? "DATA_UNAVAILABLE" : "VERIFIED",
    note:
      subScore === null
        ? "No subscription data."
        : `Total ${input.subTotal?.toFixed(2) ?? "n/a"}x, QIB ${input.subQib?.toFixed(2) ?? "n/a"}x (exchange data).`,
  });
  if (input.subTotal !== null && input.subTotal !== undefined && input.subTotal < 1) {
    warnings.push(
      "Total subscription below 1x — undersubscribed issues frequently list flat or negative."
    );
  }

  // 3. Valuation factor (weight 0.20)
  const valScore = curve(VALUATION_CURVE, input.valuationGapPct);
  factors.push({
    key: "valuation",
    weight: W.valuation,
    score: valScore,
    contribution: valScore === null ? null : valScore * W.valuation,
    status: valScore === null ? "DATA_UNAVAILABLE" : "PARTIALLY_VERIFIED",
    note:
      valScore === null
        ? "P/E or peer median P/E not verified — valuation factor not assessed."
        : `Issue P/E is ${input.valuationGapPct! >= 0 ? "+" : ""}${input.valuationGapPct!.toFixed(0)}% vs peer median.`,
  });

  // 4. Sentiment factor (weight 0.15)
  const sentimentMap: Record<Sentiment, number> = {
    RISK_ON: 72,
    NEUTRAL: 52,
    RISK_OFF: 28,
  };
  const sentScore = input.sentiment ? sentimentMap[input.sentiment] : null;
  factors.push({
    key: "sentiment",
    weight: W.sentiment,
    score: sentScore,
    contribution: sentScore === null ? null : sentScore * W.sentiment,
    status: sentScore === null ? "DATA_UNAVAILABLE" : "PARTIALLY_VERIFIED",
    note:
      sentScore === null
        ? "No verified market snapshot for the IPO window."
        : `Primary-market sentiment: ${input.sentiment} (index trend).`,
  });

  // 5. Comparables factor (weight 0.10)
  const compScore = curve(
    [
      [-15, 12],
      [-5, 25],
      [0, 42],
      [10, 62],
      [20, 76],
      [40, 85],
    ],
    input.comparableMedianPct
  );
  const compReliable =
    compScore !== null && (input.comparableCount ?? 0) >= 5;
  factors.push({
    key: "comparables",
    weight: W.comparables,
    score: compReliable ? compScore : null,
    contribution: compReliable && compScore !== null ? compScore * W.comparables : null,
    status:
      compScore === null || !compReliable
        ? (input.comparableMedianPct == null ? "DATA_UNAVAILABLE" : "UNVERIFIED")
        : "VERIFIED",
    note:
      compScore === null
        ? "No comparable listing data."
        : !compReliable
          ? `Only ${input.comparableCount} comparable IPOs — too few, factor excluded.`
          : `Median listing gain of ${input.comparableCount} recent comparable IPOs: ${input.comparableMedianPct!.toFixed(1)}%.`,
  });

  // Weighted composite over available factors only; renormalised weights.
  const available = factors.filter((f) => f.contribution !== null);
  const weightUsed = available.reduce((s, f) => s + f.weight, 0);
  const composite =
    weightUsed > 0
      ? available.reduce((s, f) => s + f.contribution!, 0) / weightUsed
      : null;

  // Confidence = data completeness, weighted by each factor's importance.
  const confidence = Math.round(
    100 *
      factors.reduce((s, f) => s + (f.contribution !== null ? f.weight : 0), 0)
  );

  // Probability of positive listing via logistic on composite.
  // Empirical-Bayes shrinkage: when IPO-specific inputs (GMP, subscription,
  // valuation = total weight 0.75) are missing, blend the logistic estimate
  // toward the empirical base rate so context-only inputs cannot masquerade
  // as a precise IPO-specific signal.
  const baseRate =
    input.baseRatePct !== null && input.baseRatePct !== undefined && isFinite(input.baseRatePct)
      ? Math.min(1, Math.max(0, input.baseRatePct))
      : 0.5;
  const ipoSpecificWeight = 0.75;
  const ipoSpecificAvailable = factors
    .filter((f) => ["gmp", "subscription", "valuation"].includes(f.key) && f.contribution !== null)
    .reduce((s, f) => s + f.weight, 0);
  const shrinkW = ipoSpecificAvailable / ipoSpecificWeight; // 0 = no IPO data, 1 = all
  const probPositive =
    composite === null
      ? baseRate
      : Math.min(0.98, Math.max(0.02, shrinkW * logistic((composite - 50) / 12) + (1 - shrinkW) * baseRate));

  // Expected listing-return range.
  // Anchor: 50% GMP-implied (GMP overstates listing day premium on average),
  // 50% comparable median. GMP is unverified, so this is a soft anchor.
  // With no IPO-specific inputs, the range is the comparable median ± a wide
  // band (a base-rate view, not an IPO-specific estimate).
  let expMid: number | null = null;
  if (input.gmpPct != null && input.comparableMedianPct != null) {
    expMid = 0.5 * input.gmpPct + 0.5 * input.comparableMedianPct;
  } else if (input.gmpPct != null) {
    expMid = 0.6 * input.gmpPct; // without comps, haircut the unofficial GMP further
  } else if (input.comparableMedianPct != null) {
    if (shrinkW > 0 && composite !== null) {
      // Shift the comparable median by how strong/weak demand looks vs neutral.
      expMid = input.comparableMedianPct * (0.6 + 0.8 * (composite / 100));
    } else {
      expMid = input.comparableMedianPct; // pure base-rate anchor
    }
  }
  const width =
    expMid === null
      ? null
      : shrinkW === 0
        ? Math.min(40, Math.max(10, 8 + 0.7 * Math.abs(expMid))) // wider without IPO data
        : Math.min(40, Math.max(6, 4 + 0.5 * Math.abs(expMid)));
  const expLow = expMid !== null && width !== null ? expMid - width : null;
  const expHigh = expMid !== null && width !== null ? expMid + width : null;

  // Risk level.
  let risk: ListingAIOutput["riskLevel"] = "MEDIUM";
  if (confidence < 40 || (expHigh !== null && expHigh < 0)) {
    risk = "HIGH";
  } else if (
    input.subTotal != null &&
    input.subTotal < 1
  ) {
    risk = "HIGH";
  } else if (
    confidence >= 70 &&
    (input.valuationGapPct == null || input.valuationGapPct <= 30)
  ) {
    risk = "LOW";
  }
  if (input.board === "SME" && risk === "LOW") risk = "MEDIUM";
  if (input.board === "SME" && risk === "MEDIUM") risk = "HIGH";

  // Rationale lines (auditable).
  if (composite !== null) {
    rationale.push(
      `Composite demand score ${composite.toFixed(1)}/100 from ${available.length} of 5 factors (weights renormalised over available data).`
    );
  }
  if (shrinkW < 1) {
    rationale.push(
      `IPO-specific data (GMP/subscription/valuation) covers only ${(shrinkW * 100).toFixed(0)}% of its model weight, so the probability is shrunk ${(100 - shrinkW * 100).toFixed(0)}% toward the empirical base rate ${(baseRate * 100).toFixed(0)}% (${input.comparableCount ?? "n/a"} recent IPOs listed positive ${(baseRate * 100).toFixed(0)}% of the time).`
    );
  }
  rationale.push(
    `Shrunk estimate: ${(probPositive * 100).toFixed(0)}% probability of listing above issue price.`
  );
  if (expMid !== null) {
    rationale.push(
      shrinkW === 0
        ? `No IPO-specific data: expected return falls back to the comparable-IPO median ${expMid.toFixed(1)}% ± a deliberately wide ${width!.toFixed(0)}pp band.`
        : `Expected listing return anchored 50% on unofficial GMP (haircut for unreliability) and 50% on comparable IPO median, giving a wide ${expLow!.toFixed(0)}% to ${expHigh!.toFixed(0)}% band.`
    );
  } else {
    rationale.push(
      "Expected-return range withheld — no GMP and no comparable data to anchor it."
    );
  }
  if (confidence < 70) {
    warnings.push(
      `Only ${confidence}% of model inputs available — treat this as indicative, not decision-grade.`
    );
  }
  if (input.gmpPct != null) {
    warnings.push(
      "GMP is grey-market data: unofficial, unregulated and frequently manipulated. It is never a verified input."
    );
  }

  return {
    model: NAME,
    version: VERSION,
    probPositive,
    expReturnLow: expLow,
    expReturnHigh: expHigh,
    expReturnMid: expMid,
    riskLevel: risk,
    confidence,
    compositeScore: composite,
    factors,
    rationale,
    warnings,
    computedAt: new Date().toISOString(),
  };
}
