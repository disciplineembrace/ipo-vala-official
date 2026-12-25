/**
 * IPO VALA OFFICIAL — Fixed model weights (single source of truth)
 *
 * Model registry: every weight used by every engine is defined here,
 * stored verbatim in the ModelVersion table, mirrored in the Python
 * FastAPI service (python-engine/) and shown in the UI. No hidden tuning.
 *
 * Version: v1.0 (2026-12-24)
 */

export const MODEL_REGISTRY = {
  listingAI: {
    name: "listing-ai",
    version: "v1.0",
    modelType: "LISTING" as const,
    notes:
      "Transparent weighted score -> logistic probability of positive listing. Uses ONLY pre-listing data (GMP, subscription, valuation gap, sentiment, comparable IPOs). No leakage: inputs are frozen at IPO close.",
    weights: {
      gmp: 0.3,
      subscription: 0.25, // blend: 60% total subscription, 40% QIB subscription
      valuation: 0.2,
      sentiment: 0.15,
      comparables: 0.1,
    } as Record<string, number>,
  },
  fundamentalAI: {
    name: "fundamental-ai",
    version: "v1.0",
    modelType: "FUNDAMENTAL" as const,
    notes:
      "Fixed 100-point due-diligence score. Missing inputs score 0 and are listed separately; coverage = share of the 100 points assessable from available data.",
    weights: {
      business: 10,
      financials: 15,
      cashflow: 10,
      management: 10,
      governance: 8,
      valuation: 10,
      dependency: 8,
      orders: 5,
      debt: 8,
      litigation: 4,
      growth: 8,
      ipoStructure: 4,
    } as Record<string, number>,
  },
  longTermAI: {
    name: "long-term-ai",
    version: "v1.0",
    modelType: "LONG_TERM" as const,
    notes:
      "Separate model (do not reuse listing weights). Tracks 30/90/180/365-day performance against the fundamental score only. Under construction: activated once >= 30 recorded outcomes exist.",
    weights: {
      fundamentalScore: 0.6,
      sectorTrend: 0.2,
      promoterAndGovernance: 0.2,
    } as Record<string, number>,
  },
} as const;

/** Fixed 100-point fundamental score category order (display + storage). */
export const FUNDAMENTAL_CATEGORIES = [
  "business",
  "financials",
  "cashflow",
  "management",
  "governance",
  "valuation",
  "dependency",
  "orders",
  "debt",
  "litigation",
  "growth",
  "ipoStructure",
] as const;

export type FundamentalCategory = (typeof FUNDAMENTAL_CATEGORIES)[number];
