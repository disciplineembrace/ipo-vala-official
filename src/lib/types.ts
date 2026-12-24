/**
 * Shared types for IPO VALA OFFICIAL engines and APIs.
 */

export type DataStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "UNVERIFIED"
  | "DATA_UNAVAILABLE";

export type Verdict = "APPLY" | "CONSIDER" | "AVOID" | "INSUFFICIENT_DATA";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH";

export type Sentiment = "RISK_ON" | "NEUTRAL" | "RISK_OFF";

/** ---- Listing AI ---- */

export interface ListingAIInput {
  /** GMP as % of issue price (unofficial grey market). null if unknown. */
  gmpPct?: number | null;
  /** Final total subscription (x). null if unknown. */
  subTotal?: number | null;
  /** QIB subscription (x). null if unknown. */
  subQib?: number | null;
  /** Retail subscription (x), used for confidence only. */
  subRetail?: number | null;
  /** Valuation gap: (IPO P/E - peer median P/E) / peer median, in %. null if unknown. */
  valuationGapPct?: number | null;
  /** Market sentiment 20-day trend. null if unknown. */
  sentiment?: Sentiment | null;
  /** Median listing gain % of comparable recent IPOs (same board). null if unknown. */
  comparableMedianPct?: number | null;
  /** Number of comparable IPOs used. */
  comparableCount?: number | null;
  /**
   * Empirical base rate: share of recent comparable IPOs that listed positive
   * (0..1). Predictions are shrunk toward it when IPO-specific inputs
   * (GMP / subscription / valuation) are missing, so a no-data IPO falls back
   * to the market base rate instead of a spuriously precise number.
   * Defaults to 0.5 when unknown.
   */
  baseRatePct?: number | null;
  /** Board — SME adds a risk notch. */
  board?: "MAINBOARD" | "SME" | string | null;
}

export interface FactorDetail {
  key: string;
  weight: number;
  score: number | null; // 0..100, null = missing input
  contribution: number | null; // weight * score
  status: DataStatus;
  note: string;
}

export interface ListingAIOutput {
  model: string;
  version: string;
  probPositive: number | null; // 0..1
  expReturnLow: number | null; // %
  expReturnHigh: number | null; // %
  expReturnMid: number | null; // %
  riskLevel: RiskLevel;
  confidence: number; // 0..100 data completeness
  compositeScore: number | null; // 0..100
  factors: FactorDetail[];
  rationale: string[];
  warnings: string[];
  computedAt: string;
}

/** ---- Fundamental AI ---- */

export interface FundamentalInput {
  // Financial (₹ crore, last 3 FY) — numeric, from RHP/annual reports
  revenue?: (number | null)[]; // [FY-2, FY-1, FY0] oldest first
  pat?: (number | null)[];
  cfo?: (number | null)[];
  receivables?: (number | null)[];
  debt?: number | null; // FY0
  equity?: number | null; // FY0
  ebitda?: number | null; // FY0
  roe?: number | null; // FY0 %
  // Valuation
  pe?: number | null;
  peerPe?: number | null;
  // Concentration
  topCustomerPct?: number | null;
  top3CustomersPct?: number | null;
  topSupplierPct?: number | null;
  relatedPartyTxnPct?: number | null; // % of revenue
  // Promoters / governance
  promoterHoldingPct?: number | null;
  pledgePct?: number | null;
  auditorChangedRecently?: boolean | null;
  auditorTier?: "BIG" | "MID" | "SMALL" | null;
  boardIndependent?: boolean | null;
  // Orders
  orderBookToRevenue?: number | null; // x
  orderBookTrend?: "GROWING" | "FLAT" | "DECLINING" | null;
  ordersApplicable?: boolean | null; // false for consumer/services cos
  // IPO structure
  ofsPct?: number | null; // OFS as % of total issue
  freshForGrowthPct?: number | null; // fresh issue earmarked for growth capex (% of fresh)
  // Litigation / regulatory
  materialLitigation?: "NONE" | "MINOR" | "SIGNIFICANT" | "MAJOR" | null;
  // Qualitative analyst inputs (from RHP reading; each requires a source note)
  businessQuality?: "A" | "B" | "C" | "D" | null; // business model & moat
  industryTailwind?: "STRONG" | "MILD" | "FLAT" | "HEADWIND" | null;
  managementTrackRecord?: "A" | "B" | "C" | "D" | null;
  growthVisibility?: "A" | "B" | "C" | "D" | null;
}

export interface CategoryScore {
  key: string;
  score: number; // 0..max
  max: number;
  status: DataStatus;
  missingInputs: string[];
  rationale: string;
}

export interface RedFlag {
  id: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  evidence: string;
  explanation: string;
}

export interface RedFlagsOutput {
  flags: RedFlag[];
  highCount: number;
  mediumCount: number;
  lowCount: number;
  assessed: boolean;
  note: string;
}

export interface FundamentalAIOutput {
  model: string;
  version: string;
  totalScore: number; // 0..100 (missing categories score 0)
  maxAssessable: number; // sum of max weights for categories with data
  coverage: number; // maxAssessable, as % of 100
  assessedScore: number | null; // score / maxAssessable (null if nothing assessable)
  categories: CategoryScore[];
  missingData: string[];
  redFlags: RedFlagsOutput;
  verdict: Verdict;
  rationale: string[];
  computedAt: string;
}

/** ---- Accuracy ---- */

export interface AccuracyMetrics {
  modelType: string;
  modelVersion: string;
  sampleSize: number;
  coverage: number; // % predictions with recorded outcomes
  directionalAccuracy: number | null; // %
  precision: number | null; // %
  recall: number | null; // %
  mae: number | null; // percentage points
  rmse: number | null;
  brier: number | null;
  calibration: {
    bin: string;
    predicted: number; // mean predicted prob
    actual: number; // realised positive rate
    n: number;
  }[];
  note: string;
}
