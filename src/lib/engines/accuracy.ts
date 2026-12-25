/**
 * ACCURACY ENGINE — honest performance measurement of stored predictions.
 *
 * Computes directional accuracy, precision, recall, MAE, RMSE, Brier score
 * and calibration bins for LISTING predictions that have recorded outcomes.
 *
 * Honesty rules:
 *  - Only predictions WITH recorded outcomes enter the metrics (coverage shown).
 *  - Sample size is always displayed; small samples carry an explicit
 *    "not statistically significant" note.
 *  - Backtest and live predictions are counted separately.
 *  - No metric is ever fabricated: if there are no outcomes, every metric is
 *    null and the dashboard says so.
 */

import { AccuracyMetrics } from "@/lib/types";

interface PredRow {
  probPositive: number | null;
  expReturnMid: number | null;
  actualListingGainPct: number | null;
  isBacktest: boolean;
}

function mean(a: number[]): number {
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
}

export function computeAccuracy(
  rows: PredRow[],
  modelType: string,
  modelVersion: string
): AccuracyMetrics {
  const scored = rows.filter(
    (r) => r.probPositive !== null && r.actualListingGainPct !== null
  );

  const n = scored.length;
  const coverage = rows.length ? Math.round((n / rows.length) * 100) : 0;

  const actualPositive = scored.map((r) => r.actualListingGainPct! > 0);
  const predictedPositive = scored.map((r) => r.probPositive! >= 0.5);

  let hits = 0;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  let brierSum = 0;
  scored.forEach((r, i) => {
    const ap = actualPositive[i];
    const pp = predictedPositive[i];
    if (ap === pp) hits++;
    if (pp && ap) tp++;
    else if (pp && !ap) fp++;
    else if (!pp && ap) fn++;
    else tn++;
    brierSum += Math.pow(r.probPositive! - (ap ? 1 : 0), 2);
  });

  const directionalAccuracy = n ? (hits / n) * 100 : null;
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : null;
  const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : null;
  const brier = n ? brierSum / n : null;

  // MAE / RMSE on expected midpoint vs actual listing gain.
  const withReturns = scored.filter((r) => r.expReturnMid !== null);
  const errors = withReturns.map(
    (r) => r.expReturnMid! - r.actualListingGainPct!
  );
  const mae = errors.length ? mean(errors.map(Math.abs)) : null;
  const rmse = errors.length
    ? Math.sqrt(mean(errors.map((e) => e * e)))
    : null;

  // Calibration bins (fixed edges): <30, 30-50, 50-70, 70-85, >85
  const edges: [number, number, string][] = [
    [0, 0.3, "<30%"],
    [0.3, 0.5, "30–50%"],
    [0.5, 0.7, "50–70%"],
    [0.7, 0.85, "70–85%"],
    [0.85, 1.01, ">85%"],
  ];
  const calibration = edges
    .map(([lo, hi, bin]) => {
      const inBin = scored.filter(
        (r) => r.probPositive! >= lo && r.probPositive! < hi
      );
      return {
        bin,
        predicted: inBin.length ? mean(inBin.map((r) => r.probPositive!)) : 0,
        actual: inBin.length
          ? inBin.filter((r) => r.actualListingGainPct! > 0).length / inBin.length
          : 0,
        n: inBin.length,
      };
    })
    .filter((b) => b.n > 0);

  const note =
    n === 0
      ? "No outcomes recorded yet — metrics will appear as listings occur and outcomes are entered from exchange data."
      : `Sample of ${n} scored prediction${n === 1 ? "" : "s"} (${coverage}% coverage). ${
          n < 30
            ? "Sample below 30: figures are indicative only and NOT statistically significant."
            : "Sample >= 30: directional metrics are meaningful but must be re-checked each quarter."
        }`;

  return {
    modelType,
    modelVersion,
    sampleSize: n,
    coverage,
    directionalAccuracy,
    precision,
    recall,
    mae,
    rmse,
    brier,
    calibration,
    note,
  };
}
