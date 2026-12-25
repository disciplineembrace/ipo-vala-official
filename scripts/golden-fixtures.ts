/** Golden-parity fixtures: run TS engines on fixed inputs, print JSON.
 *  Output is embedded in python-engine/tests/test_engines.py so the Python
 *  mirror is verified to produce identical numbers.
 */
import { computeListingPrediction } from "../src/lib/engines/listing-ai";
import { computeFundamentalScore } from "../src/lib/engines/fundamental-ai";
import { computeAccuracy } from "../src/lib/engines/accuracy";

const listingInput = {
  gmpPct: 12.5,
  subTotal: 8.4,
  subQib: 12.16,
  subRetail: 10.33,
  valuationGapPct: -18.5,
  sentiment: "RISK_ON" as const,
  comparableMedianPct: 8.2,
  comparableCount: 12,
  baseRatePct: 0.62,
  board: "MAINBOARD",
};

const fundamentalInput = {
  revenue: [412.5, 530.2, 690.4],
  pat: [31.2, 48.1, 66.3],
  cfo: [18.4, 42.5, 55.2],
  receivables: [90.2, 120.5, 160.8],
  debt: 120.5,
  equity: 300.2,
  ebitda: 98.3,
  roe: 22.1,
  pe: 32.0,
  peerPe: 45.0,
  topCustomerPct: 38.2,
  top3CustomersPct: 61.5,
  topSupplierPct: 44.0,
  relatedPartyTxnPct: 9.2,
  promoterHoldingPct: 72.0,
  pledgePct: 0,
  auditorChangedRecently: false,
  auditorTier: "BIG" as const,
  boardIndependent: true,
  orderBookToRevenue: 2.4,
  orderBookTrend: "GROWING" as const,
  ordersApplicable: true,
  ofsPct: 25.0,
  freshForGrowthPct: 60.0,
  materialLitigation: "MINOR" as const,
  businessQuality: "B" as const,
  industryTailwind: "STRONG" as const,
  managementTrackRecord: "A" as const,
  growthVisibility: "B" as const,
};

const accuracyRows = [
  { probPositive: 0.82, expReturnMid: 12.0, actualListingGainPct: 14.2, isBacktest: true },
  { probPositive: 0.65, expReturnMid: 7.5, actualListingGainPct: -2.1, isBacktest: true },
  { probPositive: 0.35, expReturnMid: -4.0, actualListingGainPct: -6.3, isBacktest: true },
  { probPositive: 0.74, expReturnMid: 9.0, actualListingGainPct: 5.5, isBacktest: true },
  { probPositive: 0.55, expReturnMid: 3.0, actualListingGainPct: 1.2, isBacktest: true },
];

const out = {
  listing: computeListingPrediction(listingInput),
  fundamental: computeFundamentalScore(fundamentalInput),
  accuracy: computeAccuracy(accuracyRows, "LISTING", "v1.0-test"),
};
console.log(JSON.stringify(out, null, 2));
