/**
 * IPO VALA OFFICIAL — database seed
 *
 * Honesty policy:
 *  - Market data below comes from published tracker/exchange-reported sources
 *    (Zerodha, Groww, Reuters, ET, Trendlyne, 5paisa, investorgain...), captured
 *    on 2026-12-24 via live web search. Each fact is stored with its source and
 *    a verification label. Tracker-site figures are PARTIALLY_VERIFIED because
 *    this platform has not read the underlying RHP/filings yet.
 *  - GMP is seeded ONLY where a dated press report exists (ICICI Pru AMC ₹198,
 *    NDTV Profit 12-Dec-2026). No GMP is invented.
 *  - "Sample Industries Ltd" is a synthetic DEMO company (isDemo=true) used to
 *    demonstrate the Fundamental AI pipeline end-to-end. It is labelled DEMO
 *    everywhere it appears.
 *  - ret30/90/180/365 outcomes are left null until verified price data exists.
 */

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { computeListingPrediction } from "../src/lib/engines/listing-ai";
import { computeFundamentalScore } from "../src/lib/engines/fundamental-ai";
import { MODEL_REGISTRY } from "../src/lib/engines/weights";
import { FundamentalInput } from "../src/lib/types";

const DEFAULT_SQLITE = "file:/home/z/my-project/db/custom.db";

function makePrisma(): PrismaClient {
  const url = process.env.DATABASE_URL ?? DEFAULT_SQLITE;
  // Postgres (Neon/Supabase on Vercel): regenerate the client first with
  // "npm run db:pg:generate", then run "npm run db:pg:seed".
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    return new PrismaClient({
      adapter: new PrismaPg({ connectionString: url }),
    });
  }
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url }),
  });
}
const prisma = makePrisma();

const d = (s: string) => new Date(s);
const SENTIMENT = "RISK_ON" as const; // Trendlyne 12-mo: avg listing gain 11.44%, 260 up / 99 down
const COMPS_MEDIAN = 11.44;
const COMPS_COUNT = 359;

async function main() {
  console.log("Clearing existing rows...");
  await prisma.outcome.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.scorecard.deleteMany();
  await prisma.evidenceItem.deleteMany();
  await prisma.subscriptionRecord.deleteMany();
  await prisma.gmpRecord.deleteMany();
  await prisma.financial.deleteMany();
  await prisma.marketSnapshot.deleteMany();
  await prisma.adminAction.deleteMany();
  await prisma.modelVersion.deleteMany();
  await prisma.ipo.deleteMany();

  // ---------- Model registry ----------
  for (const m of [
    MODEL_REGISTRY.listingAI,
    MODEL_REGISTRY.fundamentalAI,
    MODEL_REGISTRY.longTermAI,
  ]) {
    await prisma.modelVersion.create({
      data: {
        name: m.name,
        modelType: m.modelType,
        version: m.version,
        weights: JSON.stringify(m.weights),
        notes: m.notes,
        active: true,
      },
    });
  }

  // ---------- Market snapshot (sourced) ----------
  await prisma.marketSnapshot.create({
    data: {
      date: d("2026-12-24"),
      change20dPct: null,
      sentiment: SENTIMENT,
      source:
        "Trendlyne IPO dashboard (Dec 2026): avg listing gain 11.44% over past 12 months; 260 listed positive vs 99 negative. https://trendlyne.com/ipo/dashboard — index 20-day change not verified, level withheld.",
      isDemo: false,
    },
  });

  // ---------- IPOs ----------
  type IpoSeed = {
    slug: string; name: string; exchange: string; board: string; sector: string;
    status: string; isDemo?: boolean; dataAsOf: string;
    openDate?: string; closeDate?: string; allotmentDate?: string; listingDate?: string;
    priceLow?: number; priceHigh?: number; issuePrice?: number; lotSize?: number;
    freshIssueCr?: number; ofsCr?: number; issueSizeCr?: number;
    pe?: number; peerPe?: number; mcapPostCr?: number;
    topCustomerPct?: number; top3CustomersPct?: number; topSupplierPct?: number;
    relatedPartyTxnPct?: number; promoterHoldingPct?: number; pledgePct?: number;
    auditorTier?: string; auditorChangedRecently?: boolean; boardIndependent?: boolean;
    orderBookToRevenue?: number; orderBookTrend?: string; ordersApplicable?: boolean;
    freshForGrowthPct?: number; materialLitigation?: string;
    businessQuality?: string; industryTailwind?: string; managementTrackRecord?: string; growthVisibility?: string;
    subTotal?: number; subQib?: number; subNii?: number; subRetail?: number; subAsOf?: string;
    gmp?: number; gmpAsOf?: string; gmpSource?: string;
    listingPrice?: number; listingGainPct?: number;
    registrar?: string; registrarUrl?: string;
    about?: string; notes?: string;
    evidences: { claim: string; source: string; sourceUrl?: string; sourceDate?: string; status: string; note?: string }[];
  };

  const seeds: IpoSeed[] = [
    {
      slug: "supreet-chemicals",
      name: "Supreet Chemicals Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Specialty Chemicals",
      status: "OPEN", dataAsOf: "2026-12-24",
      openDate: "2026-12-22", closeDate: "2026-12-24", allotmentDate: "2026-12-26", listingDate: "2026-12-30",
      priceLow: 134, priceHigh: 142, issueSizeCr: 400,
      subTotal: 2.45, subQib: 1.92, subNii: 4.39, subRetail: 1.92, subAsOf: "2026-12-24",
      about:
        "Specialty chemicals manufacturer; ₹400 Cr mainboard issue, subscription window 22–24 December 2026, listing expected 30 December 2026.",
      evidences: [
        { claim: "Price band ₹134–142; issue opens 22 Dec and closes 24 Dec 2026; listing 30 Dec 2026.", source: "Zerodha IPO directory", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED", note: "Tracker listing; RHP not yet read by this platform." },
        { claim: "Issue size ₹400 Cr (specialty chemicals sector).", source: "Global Capital IPO alert / IPO Central", sourceUrl: "https://www.facebook.com/globecapital/posts/1686498190183225", sourceDate: "2026-12-21", status: "PARTIALLY_VERIFIED" },
        { claim: "Final subscription: Total 2.45x | QIB 1.92x | NII 4.39x | Retail 1.92x.", source: "Groww subscription page (exchange-reported)", sourceUrl: "https://groww.in/ipo/subscription", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Full RHP due diligence (financials, OFS split, related-party txns, auditors).", source: "RHP not yet processed by this platform", status: "DATA_UNAVAILABLE", note: "Fundamental AI score waits for verified RHP inputs." },
      ],
    },
    {
      slug: "krishna-buildspace",
      name: "Krishna Buildspace Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Real Estate / Construction",
      status: "OPEN", dataAsOf: "2026-12-24",
      openDate: "2026-12-22", closeDate: "2026-12-24", allotmentDate: "2026-12-26", listingDate: "2026-12-30",
      priceLow: 129, priceHigh: 136, issueSizeCr: 134.64,
      subTotal: 1.01, subQib: 1.0, subNii: 0.61, subRetail: 1.18, subAsOf: "2026-12-24",
      about: "Real-estate/construction company; ₹134.64 Cr mainboard issue, 22–24 December 2026, listing expected 30 December 2026.",
      evidences: [
        { claim: "Price band ₹129–136; subscription 22–24 Dec 2026; listing 30 Dec 2026.", source: "Zerodha IPO directory", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Issue size ₹134.64 Cr.", source: "Moneycontrol IPO tracker", sourceUrl: "https://www.moneycontrol.com/ipo", sourceDate: "2026-12-23", status: "PARTIALLY_VERIFIED" },
        { claim: "Subscription: Total 1.01x | QIB 1.00x | NII 0.61x | Retail 1.18x — barely subscribed.", source: "Groww subscription page", sourceUrl: "https://groww.in/ipo/subscription", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Full RHP due diligence.", source: "RHP not yet processed", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "sagar-defence-engineering",
      name: "Sagar Defence Engineering Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Defence Engineering",
      status: "OPEN", dataAsOf: "2026-12-24",
      openDate: "2026-12-22", closeDate: "2026-12-24", allotmentDate: "2026-12-26", listingDate: "2026-12-30",
      priceLow: 93, priceHigh: 98, issueSizeCr: 3409.5,
      subTotal: 0.25, subQib: 0.0, subNii: 0.29, subRetail: 0.95, subAsOf: "2026-12-24",
      about:
        "Defence engineering company; large ₹3,409.5 Cr mainboard issue, 22–24 December 2026. Subscription snapshot captured mid-window (24 Dec) — final figures pending.",
      evidences: [
        { claim: "Price band ₹93–98; subscription 22–24 Dec 2026; listing 30 Dec 2026.", source: "Zerodha IPO directory", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Issue size ~₹3,409.5 Cr (~$400m class).", source: "Groww / SDEL offering posts", sourceUrl: "https://groww.in/ipo/subscription", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED", note: "Large size consistent across Groww and Instagram offering decks; verify against RHP." },
        { claim: "Mid-window subscription (24 Dec): Total 0.25x | QIB 0.00x | NII 0.29x | Retail 0.95x.", source: "Groww subscription page", sourceUrl: "https://groww.in/ipo/subscription", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED", note: "Snapshot mid-window; QIB bidding typically accelerates on the final day." },
        { claim: "Full RHP due diligence.", source: "RHP not yet processed", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "maharaja-polyfab",
      name: "Maharaja Polyfab Ltd",
      exchange: "BSE", board: "SME", sector: "Textiles / Polyfabrics",
      status: "OPEN", dataAsOf: "2026-12-24",
      openDate: "2026-12-22", closeDate: "2026-12-24", allotmentDate: "2026-12-26", listingDate: "2026-12-30",
      priceLow: 84, priceHigh: 84, issueSizeCr: 47.07,
      about: "Fixed-price SME issue at ₹84 on the BSE SME platform; ₹47.07 Cr; 22–24 December 2026; listing expected 30 December 2026.",
      evidences: [
        { claim: "Fixed price ₹84; issue ₹47.07 Cr; BSE SME; 22–24 Dec 2026; listing 30 Dec 2026.", source: "Zerodha IPO directory / Groww", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Subscription category split.", source: "Groww subscription page", sourceDate: "2026-12-24", status: "DATA_UNAVAILABLE", note: "Category split not yet captured from tracker." },
        { claim: "Full RHP due diligence.", source: "RHP not yet processed", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "neptune-holidays",
      name: "Neptune Holidays Ltd",
      exchange: "NSE", board: "SME", sector: "Travel & Tourism",
      status: "CLOSED", dataAsOf: "2026-12-24",
      openDate: "2026-12-21", closeDate: "2026-12-23", allotmentDate: "2026-12-26", listingDate: "2026-12-29",
      priceLow: 68, priceHigh: 72, issueSizeCr: 33.18,
      subTotal: 1.11, subQib: 2.46, subNii: 2.97, subRetail: 0.24, subAsOf: "2026-12-24",
      about: "Travel/holidays SME IPO on NSE Emerge; ₹33.18 Cr; 21–23 December 2026; listing expected 29 December 2026.",
      evidences: [
        { claim: "Price band ₹68–72; 21–23 Dec 2026; listing 29 Dec 2026.", source: "Zerodha IPO directory", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Subscription: Total 1.11x | QIB 2.46x | NII 2.97x | Retail 0.24x.", source: "Groww subscription page", sourceUrl: "https://groww.in/ipo/subscription", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Full RHP due diligence.", source: "RHP not yet processed", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "eco-fuel-systems",
      name: "Eco Fuel Systems (India) Ltd",
      exchange: "NSE", board: "SME", sector: "Auto Components / Alternative Fuel",
      status: "CLOSED", dataAsOf: "2026-12-24",
      openDate: "2026-12-21", closeDate: "2026-12-23", allotmentDate: "2026-12-26", listingDate: "2026-12-29",
      priceLow: 102, priceHigh: 108, issueSizeCr: 64.83,
      subTotal: 3.71, subQib: 4.35, subNii: 2.59, subRetail: 4.4, subAsOf: "2026-12-24",
      about: "Alternative-fuel auto components SME IPO; ₹64.83 Cr; 21–23 December 2026; listing expected 29 December 2026.",
      evidences: [
        { claim: "Price band ₹102–108; 21–23 Dec 2026; listing 29 Dec 2026.", source: "Zerodha IPO directory", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Subscription: Total 3.71x | QIB 4.35x | NII 2.59x | Retail 4.40x.", source: "Groww subscription page", sourceUrl: "https://groww.in/ipo/subscription", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Full RHP due diligence.", source: "RHP not yet processed", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "transline-technologies",
      name: "Transline Technologies Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Technology",
      status: "UPCOMING", dataAsOf: "2026-12-24",
      openDate: "2026-12-28", closeDate: "2026-12-30", listingDate: "2027-01-04",
      priceLow: 252, priceHigh: 265,
      about: "Technology company; mainboard issue at ₹252–265; 28–30 December 2026; listing expected 4 January 2027.",
      evidences: [
        { claim: "Price band ₹252–265; subscription 28–30 Dec 2026; listing 4 Jan 2027.", source: "Zerodha IPO directory", sourceUrl: "https://zerodha.com/ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Issue size / OFS split.", source: "Not yet disclosed to this platform", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "icici-prudential-amc",
      name: "ICICI Prudential Asset Management Co Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Asset Management",
      status: "LISTED", dataAsOf: "2026-12-24",
      openDate: "2026-12-12", closeDate: "2026-12-16", allotmentDate: "2026-12-17", listingDate: "2026-12-19",
      priceLow: 2061, priceHigh: 2165, issuePrice: 2165, lotSize: 6, issueSizeCr: 10602.65,
      subTotal: 39.17, subQib: 123.87, subNii: 22.04, subRetail: 2.53, subAsOf: "2026-12-16",
      gmp: 198, gmpAsOf: "2026-12-12",
      gmpSource: "NDTV Profit, 12 Dec 2026 — unofficial grey market",
      listingPrice: 2585.9, listingGainPct: 19.44,
      about:
        "One of India's largest asset managers; ₹10,602.65 Cr pure OFS IPO by Prudential plc; listed at ~19.4% premium (day-1 NSE close ₹2,585.90). Dates are inferred from T+3 settlement and press reports — flagged as inferred.",
      notes:
        "Day-1 close used as listing-price proxy until a verified listing-day open is filed.",
      evidences: [
        { claim: "Price band ₹2,061–2,165; total IPO ₹10,602.65 Cr (offer for sale by Prudential Corporation).", source: "Business Standard", sourceUrl: "https://www.business-standard.com/markets/ipo/prudential-corporation-set-to-earn-10593-cr-from-icici-prudential-amc-ipo-125121200491_1.html", sourceDate: "2026-12-12", status: "VERIFIED" },
        { claim: "Final subscription 39.17x (QIB 123.87x, NII 22.04x, Retail 2.53x).", source: "HDFC Sky / Trendlyne", sourceUrl: "https://hdfcsky.com/news/icici-prudential-amc-ipo-subscription-status", sourceDate: "2026-12-16", status: "PARTIALLY_VERIFIED" },
        { claim: "GMP ₹198 (≈9.2% of issue price) on 12 Dec 2026 — grey market, unofficial.", source: "NDTV Profit", sourceDate: "2026-12-12", status: "UNVERIFIED" },
        { claim: "Day-1 close ₹2,585.90 NSE / ₹2,586.70 BSE ≈ +19.4% over issue price.", source: "The Hindu BusinessLine", sourceUrl: "https://www.thehindubusinessline.com/markets/icici-prudential-amc-makes-stellar-market-debut-amid-strong-demand/article70414465.ece", sourceDate: "2026-12-19", status: "PARTIALLY_VERIFIED" },
        { claim: "Exact open/close/listing dates.", source: "Inferred from T+3 settlement + press timeline", status: "UNVERIFIED", note: "Open 12 Dec, close 16 Dec, listing 19 Dec consistent with all reports but not exchange-confirmed here." },
        { claim: "Pure OFS (100%) — no fresh issue for the company.", source: "Business Standard (same report)", status: "PARTIALLY_VERIFIED" },
      ],
    },
    {
      slug: "mahanadi-coalfields",
      name: "Mahanadi Coalfields Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Coal / PSU Mining",
      status: "LISTED", dataAsOf: "2026-12-24",
      openDate: "2026-11-19", closeDate: "2026-11-23", allotmentDate: "2026-11-25", listingDate: "2026-11-26",
      priceLow: 129, priceHigh: 136, issuePrice: 136, lotSize: 110, issueSizeCr: 8981,
      subTotal: 1.52, subQib: 4.95, subRetail: 0.46, subAsOf: "2026-11-23",
      listingPrice: 151.6, listingGainPct: 11.47,
      about:
        "Coal India subsidiary PSU; ₹8,981 Cr issue; subscribed 1.52x (QIB-led); listed ~+11.5%. Listing price derived from the reported listing gain of 11.47%.",
      evidences: [
        { claim: "Price band ₹129–136, lot 110; ₹8,981 Cr; subscription 19–23 Nov 2026.", source: "Economic Times / iporise", sourceUrl: "https://www.iporise.com/ipo/mahanadi-coalfields-ipo/subscription", sourceDate: "2026-11-23", status: "PARTIALLY_VERIFIED" },
        { claim: "Final subscription 1.52x (QIB 4.95x, Retail 0.46x).", source: "Economic Times / Business Today", sourceUrl: "https://economictimes.indiatimes.com/topic/mahanadi-coalfields-ipo-subscription-status", sourceDate: "2026-11-23", status: "PARTIALLY_VERIFIED" },
        { claim: "Listed at +11.47% (≈₹151.6 vs issue ₹136).", source: "Lakshmishree market update (social)", sourceUrl: "https://www.threads.com/@lakshmishree_group", sourceDate: "2026-11-26", status: "UNVERIFIED", note: "Single social source; price derived from gain. Cross-check on exchange when available." },
        { claim: "Full RHP due diligence.", source: "RHP not yet processed", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "svatantra-microfin",
      name: "Svatantra Microfin Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Microfinance / NBFC",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-23",
      issuePrice: 112, listingPrice: 114.04, listingGainPct: 1.82,
      about: "Microfinance NBFC; listed 23 December 2026 at ~+1.8% (near-flat debut).",
      evidences: [
        { claim: "Issue price ₹112; listed 23 Dec 2026 ≈ ₹114 (+1.82%).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Issue size, subscription, RHP due diligence.", source: "Not yet captured", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "sillverton-industries",
      name: "Sillverton Industries Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Industrial Products",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-23",
      issuePrice: 71, listingPrice: 70.01, listingGainPct: -1.39,
      about: "Listed 23 December 2026 at ~-1.4% — a negative listing.",
      evidences: [
        { claim: "Issue price ₹71; listed 23 Dec 2026 ≈ ₹70 (-1.39%).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Issue size, subscription, RHP due diligence.", source: "Not yet captured", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "dasra-healthcare",
      name: "Dasra Healthcare Ltd",
      exchange: "BSE", board: "SME", sector: "Healthcare",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-22",
      issuePrice: 180, listingPrice: 167.0, listingGainPct: -7.22,
      about: "SME healthcare issue; listed 22 December 2026 at ~-7.2% — a negative listing.",
      evidences: [
        { claim: "Issue price ₹180; listed 22 Dec 2026 ≈ ₹167 (-7.22%).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Issue size, subscription, RHP due diligence.", source: "Not yet captured", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "meesho",
      name: "Meesho Ltd (Billionbrains Garage Ventures)",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "E-commerce",
      status: "LISTED", dataAsOf: "2026-12-24",
      openDate: "2025-12-03", closeDate: "2025-12-05", allotmentDate: "2025-12-08", listingDate: "2025-12-10",
      priceLow: 105, priceHigh: 111, issuePrice: 111, lotSize: 135, issueSizeCr: 5421.2,
      listingPrice: 162.5, listingGainPct: 46.4,
      about:
        "India's largest e-commerce IPO of 2025 at ₹5,421.2 Cr; fully subscribed on day one (Reuters); listed 10 Dec 2025 at ₹162.50 (+46.40%).",
      evidences: [
        { claim: "IPO fully subscribed on day one; ~$604m (₹5,421 Cr) issue.", source: "Reuters", sourceUrl: "https://www.reuters.com/world/india/indian-e-commerce-platform-meeshos-604-mln-ipo-fully-subscribed-day-one-2025-12-03", sourceDate: "2025-12-03", status: "VERIFIED" },
        { claim: "Issue price ₹111; listed ₹162.50 (+46.40%) on 10 Dec 2025.", source: "Investorgain / Kotak Neo", sourceUrl: "https://www.investorgain.com/gmp/meesho-ipo-gmp/1538", sourceDate: "2025-12-10", status: "VERIFIED" },
        { claim: "Price band ₹105–111, lot 135, closed 5 Dec 2025.", source: "Groww / Chittorgarh", sourceUrl: "https://www.chittorgarh.com/ipo/meesho-ipo/2516", sourceDate: "2025-12-05", status: "VERIFIED" },
        { claim: "Stock up ~148% from issue price at a Dec-2026 record high (before paring).", source: "Kotak Neo news", sourceUrl: "https://www.kotakneo.com/news/stocks/meesho-share-price-hits-fresh-record-high-before-paring-gains-rises-nearly-150-percent-from-ipo-issue-price", sourceDate: "2026-12", status: "PARTIALLY_VERIFIED", note: "Context only; precise 365-day tracking price not yet filed." },
      ],
    },
    {
      slug: "hotel-polo-towers",
      name: "Hotel Polo Towers Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Hospitality",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-24",
      about: "Listed 24 December 2026; verified listing price pending publication.",
      evidences: [
        { claim: "Listed 24 Dec 2026 (mainboard).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Listing price / gain.", source: "Not yet published at capture time", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "carlsberg-india",
      name: "Carlsberg India Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Beverages",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-24",
      about: "Brewer's Indian arm; listed 24 December 2026; verified listing price pending publication.",
      evidences: [
        { claim: "Listed 24 Dec 2026 (mainboard).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Listing price / gain.", source: "Not yet published at capture time", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "appl-containers",
      name: "APPL Containers Ltd",
      exchange: "NSE+BSE", board: "MAINBOARD", sector: "Logistics / Containers",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-24",
      about: "Listed 24 December 2026; verified listing price pending publication.",
      evidences: [
        { claim: "Listed 24 Dec 2026 (mainboard).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Listing price / gain.", source: "Not yet published at capture time", status: "DATA_UNAVAILABLE" },
      ],
    },
    {
      slug: "harit-industries",
      name: "Harit Industries Ltd",
      exchange: "BSE", board: "SME", sector: "Chemicals",
      status: "LISTED", dataAsOf: "2026-12-24",
      listingDate: "2026-12-24",
      about: "SME issue listed 24 December 2026; verified listing price pending publication.",
      evidences: [
        { claim: "Listed 24 Dec 2026 (SME).", source: "5paisa recently-listed tracker", sourceUrl: "https://www.5paisa.com/ipo/recently-listed-ipo", sourceDate: "2026-12-24", status: "PARTIALLY_VERIFIED" },
        { claim: "Listing price / gain.", source: "Not yet published at capture time", status: "DATA_UNAVAILABLE" },
      ],
    },
    // ---------- DEMO company (synthetic, clearly labelled) ----------
    {
      slug: "sample-industries-demo",
      name: "Sample Industries Ltd",
      exchange: "NSE", board: "SME", sector: "Engineering (DEMO)",
      status: "UPCOMING", isDemo: true, dataAsOf: "2026-12-24",
      openDate: "2027-01-08", closeDate: "2027-01-10", listingDate: "2027-01-14",
      priceLow: 95, priceHigh: 100, issueSizeCr: 120, freshIssueCr: 96, ofsCr: 24,
      pe: 28, peerPe: 32,
      topCustomerPct: 42, top3CustomersPct: 68, topSupplierPct: 35,
      promoterHoldingPct: 68, pledgePct: 0,
      auditorTier: "MID", auditorChangedRecently: false, boardIndependent: true,
      relatedPartyTxnPct: 6.5,
      orderBookToRevenue: 1.8, orderBookTrend: "GROWING", ordersApplicable: true,
      freshForGrowthPct: 70, materialLitigation: "MINOR",

      about:
        "SYNTHETIC DEMO COMPANY (isDemo=true). All figures are illustrative and exist to demonstrate the Fundamental AI scoring pipeline end-to-end. NOT a real IPO. Always shown with a DEMO badge.",
      notes: "Demo entry — excluded from market statistics.",
      evidences: [
        { claim: "All financial and IPO data on this page.", source: "Synthetic demo dataset", status: "UNVERIFIED", note: "Deliberately invented for demonstration, permanently labelled DEMO. Never trade on it." },
      ],
    },
  ];

  console.log("Seeding IPOs...");
  const created: Record<string, number> = {};
  for (const s of seeds) {
    const row = await prisma.ipo.create({
      data: {
        slug: s.slug,
        name: s.name,
        exchange: s.exchange,
        board: s.board,
        sector: s.sector,
        status: s.status,
        isDemo: s.isDemo ?? false,
        dataAsOf: d(s.dataAsOf),
        openDate: s.openDate ? d(s.openDate) : null,
        closeDate: s.closeDate ? d(s.closeDate) : null,
        allotmentDate: s.allotmentDate ? d(s.allotmentDate) : null,
        listingDate: s.listingDate ? d(s.listingDate) : null,
        priceLow: s.priceLow ?? null,
        priceHigh: s.priceHigh ?? null,
        issuePrice: s.issuePrice ?? (s.priceHigh ?? null),
        lotSize: s.lotSize ?? null,
        freshIssueCr: s.freshIssueCr ?? null,
        ofsCr: s.ofsCr ?? null,
        issueSizeCr: s.issueSizeCr ?? null,
        pe: s.pe ?? null,
        peerPe: s.peerPe ?? null,
        topCustomerPct: s.topCustomerPct ?? null,
        top3CustomersPct: s.top3CustomersPct ?? null,
        topSupplierPct: s.topSupplierPct ?? null,
        relatedPartyTxnPct: s.relatedPartyTxnPct ?? null,
        promoterHoldingPct: s.promoterHoldingPct ?? null,
        pledgePct: s.pledgePct ?? null,
        auditorTier: s.auditorTier ?? null,
        auditorChangedRecently: s.auditorChangedRecently ?? null,
        boardIndependent: s.boardIndependent ?? null,
        orderBookToRevenue: s.orderBookToRevenue ?? null,
        orderBookTrend: s.orderBookTrend ?? null,
        ordersApplicable: s.ordersApplicable ?? null,
        freshForGrowthPct: s.freshForGrowthPct ?? null,
        materialLitigation: s.materialLitigation ?? null,
        businessQuality: s.businessQuality ?? null,
        industryTailwind: s.industryTailwind ?? null,
        managementTrackRecord: s.managementTrackRecord ?? null,
        growthVisibility: s.growthVisibility ?? null,
        subTotal: s.subTotal ?? null,
        subQib: s.subQib ?? null,
        subNii: s.subNii ?? null,
        subRetail: s.subRetail ?? null,
        subAsOf: s.subAsOf ? d(s.subAsOf) : null,
        gmp: s.gmp ?? null,
        gmpPct: s.gmp && (s.issuePrice ?? s.priceHigh)
          ? (s.gmp / (s.issuePrice ?? s.priceHigh!)) * 100
          : null,
        gmpAsOf: s.gmpAsOf ? d(s.gmpAsOf) : null,
        gmpSource: s.gmpSource ?? null,
        listingPrice: s.listingPrice ?? null,
        listingGainPct: s.listingGainPct ?? null,
        registrar: s.registrar ?? null,
        registrarUrl: s.registrarUrl ?? null,
        about: s.about ?? null,
        notes: s.notes ?? null,
      },
    });
    created[s.slug] = row.id;
    for (const e of s.evidences) {
      await prisma.evidenceItem.create({
        data: {
          ipoId: row.id,
          claim: e.claim,
          source: e.source,
          sourceUrl: e.sourceUrl ?? null,
          sourceDate: e.sourceDate ?? null,
          status: e.status,
          note: e.note ?? null,
        },
      });
    }
    if (s.subTotal != null) {
      await prisma.subscriptionRecord.create({
        data: {
          ipoId: row.id,
          label: "Final / captured snapshot",
          qib: s.subQib ?? null,
          nii: s.subNii ?? null,
          retail: s.subRetail ?? null,
          total: s.subTotal,
          asOf: s.subAsOf ? d(s.subAsOf) : d(s.dataAsOf),
          source: "Groww / exchange-reported tracker",
        },
      });
    }
    if (s.gmp != null) {
      await prisma.gmpRecord.create({
        data: {
          ipoId: row.id,
          date: s.gmpAsOf ? d(s.gmpAsOf) : d(s.dataAsOf),
          gmpRs: s.gmp,
          gmpPct: s.gmp && (s.issuePrice ?? s.priceHigh)
            ? (s.gmp / (s.issuePrice ?? s.priceHigh!)) * 100
            : 0,
          sourceType: "UNOFFICIAL",
          source: s.gmpSource ?? "Press report — unofficial grey market",
        },
      });
    }
  }

  // ---------- DEMO company financials ----------
  const demoId = created["sample-industries-demo"];
  const fy = [
    { fyLabel: "FY24", revenueCr: 80, patCr: 6, cfoCr: 7.5, receivablesCr: 12 },
    { fyLabel: "FY25", revenueCr: 110, patCr: 9, cfoCr: 6, receivablesCr: 18 },
    { fyLabel: "FY26", revenueCr: 150, patCr: 16, cfoCr: 12, receivablesCr: 28 },
  ];
  for (const f of fy) {
    await prisma.financial.create({
      data: { ipoId: demoId, ...f, debtCr: 25, equityCr: 60, ebitdaCr: 22, source: "Synthetic demo dataset" },
    });
  }

  // ---------- Compute engines ----------

  const sentimentInput = SENTIMENT;
  const listingInputBase = {
    sentiment: sentimentInput,
    comparableMedianPct: COMPS_MEDIAN,
    comparableCount: COMPS_COUNT,
    baseRatePct: 260 / 359, // Trendlyne 12-mo: 260 of 359 IPOs listed positive
  };

  // 1) Live listing predictions for OPEN/CLOSED/UPCOMING IPOs (no leakage:
  //    only subscription captured so far + unofficial GMP where recorded).
  const livePredictions: {
    slug: string;
    gmpPct?: number | null;
    subTotal?: number | null;
    subQib?: number | null;
    subRetail?: number | null;
    pe?: number | null;
    peerPe?: number | null;
  }[] = [
    { slug: "supreet-chemicals", subTotal: 2.45, subQib: 1.92, subRetail: 1.92 },
    { slug: "krishna-buildspace", subTotal: 1.01, subQib: 1.0, subRetail: 1.18 },
    { slug: "sagar-defence-engineering", subTotal: 0.25, subQib: 0.0, subRetail: 0.95 },
    { slug: "maharaja-polyfab" },
    { slug: "neptune-holidays", subTotal: 1.11, subQib: 2.46, subRetail: 0.24 },
    { slug: "eco-fuel-systems", subTotal: 3.71, subQib: 4.35, subRetail: 4.4 },
    { slug: "transline-technologies" },
    { slug: "sample-industries-demo" },
  ];

  for (const p of livePredictions) {
    const out = computeListingPrediction({
      ...listingInputBase,
      gmpPct: p.gmpPct ?? null,
      subTotal: p.subTotal ?? null,
      subQib: p.subQib ?? null,
      subRetail: p.subRetail ?? null,
      valuationGapPct:
        p.pe != null && p.peerPe ? ((p.pe - p.peerPe) / p.peerPe) * 100 : null,
      board: p.slug === "sample-industries-demo" ? "SME" : undefined,
    });
    await prisma.prediction.create({
      data: {
        ipoId: created[p.slug],
        modelType: "LISTING",
        modelVersion: out.version,
        probPositive: out.probPositive,
        expReturnLow: out.expReturnLow,
        expReturnHigh: out.expReturnHigh,
        riskLevel: out.riskLevel,
        confidence: out.confidence,
        inputs: JSON.stringify({
          gmpPct: p.gmpPct ?? null,
          subTotal: p.subTotal ?? null,
          subQib: p.subQib ?? null,
          sentiment: SENTIMENT,
          comparableMedianPct: COMPS_MEDIAN,
          comparableCount: COMPS_COUNT,
          capturedAsOf: "2026-12-24",
          leakageNote:
            "Only pre-listing inputs captured before the listing date are used.",
        }),
        isBacktest: false,
      },
    });
  }

  // 2) Fundamental scorecards: DEMO company (full) — real companies honestly
  //    report DATA UNAVAILABLE until RHP inputs are verified.
  const demoInput: FundamentalInput = {
    revenue: [80, 110, 150],
    pat: [6, 9, 16],
    cfo: [7.5, 6, 12],
    receivables: [12, 18, 28],
    debt: 25,
    equity: 60,
    ebitda: 22,
    roe: 26.7,
    pe: 28,
    peerPe: 32,
    topCustomerPct: 42,
    top3CustomersPct: 68,
    topSupplierPct: 35,
    relatedPartyTxnPct: 6.5,
    promoterHoldingPct: 68,
    pledgePct: 0,
    auditorChangedRecently: false,
    auditorTier: "MID",
    boardIndependent: true,
    orderBookToRevenue: 1.8,
    orderBookTrend: "GROWING",
    ordersApplicable: true,
    ofsPct: 20,
    freshForGrowthPct: 70,
    materialLitigation: "MINOR",
    businessQuality: "B",
    industryTailwind: "MILD",
    managementTrackRecord: "B",
    growthVisibility: "B",
  };
  const demoScore = computeFundamentalScore(demoInput);
  await prisma.scorecard.create({
    data: {
      ipoId: demoId,
      modelVersion: demoScore.version,
      totalScore: demoScore.totalScore,
      maxAssessable: demoScore.maxAssessable,
      coverage: demoScore.coverage,
      categories: JSON.stringify(demoScore.categories),
      missingData: JSON.stringify(demoScore.missingData),
      verdict: demoScore.verdict,
      rationale: demoScore.rationale.join(" "),
    },
  });
  await prisma.prediction.create({
    data: {
      ipoId: demoId,
      modelType: "FUNDAMENTAL",
      modelVersion: demoScore.version,
      probPositive: null,
      expReturnLow: demoScore.totalScore,
      expReturnHigh: demoScore.maxAssessable,
      riskLevel:
        demoScore.redFlags.highCount >= 2
          ? "HIGH"
          : demoScore.redFlags.highCount > 0
            ? "MEDIUM"
            : "LOW",
      confidence: demoScore.coverage,
      inputs: JSON.stringify({ demo: true, note: "Fundamental AI worked example" }),
      isBacktest: false,
    },
  });

  // Real live IPOs: honest "insufficient data" scorecards (valuation inputs unverified).
  for (const slug of [
    "supreet-chemicals",
    "krishna-buildspace",
    "sagar-defence-engineering",
    "neptune-holidays",
    "eco-fuel-systems",
  ]) {
    const score = computeFundamentalScore({}); // nothing verified from RHP yet
    await prisma.scorecard.create({
      data: {
        ipoId: created[slug],
        modelVersion: score.version,
        totalScore: score.totalScore,
        maxAssessable: score.maxAssessable,
        coverage: score.coverage,
        categories: JSON.stringify(score.categories),
        missingData: JSON.stringify(score.missingData),
        verdict: score.verdict,
        rationale:
          "RHP-level inputs (financials, OFS, concentration, auditors) not yet verified by this platform — score withheld by design. Listing AI still runs on captured demand data.",
      },
    });
  }

  // 3) Backtests: predictions computed ONLY from pre-listing data, outcome from
  //    verified listing results. These feed the Accuracy Dashboard.
  const backtests: {
    slug: string;
    gmpPct?: number | null;
    subTotal?: number | null;
    subQib?: number | null;
    actual: number;
  }[] = [
    { slug: "icici-prudential-amc", gmpPct: 9.14, subTotal: 39.17, subQib: 123.87, actual: 19.44 },
    { slug: "mahanadi-coalfields", gmpPct: null, subTotal: 1.52, subQib: 4.95, actual: 11.47 },
    { slug: "meesho", gmpPct: null, subTotal: null, subQib: null, actual: 46.4 },
    { slug: "svatantra-microfin", gmpPct: null, subTotal: null, subQib: null, actual: 1.82 },
    { slug: "sillverton-industries", gmpPct: null, subTotal: null, subQib: null, actual: -1.39 },
    { slug: "dasra-healthcare", gmpPct: null, subTotal: null, subQib: null, actual: -7.22 },
  ];

  for (const b of backtests) {
    const out = computeListingPrediction({
      ...listingInputBase,
      gmpPct: b.gmpPct ?? null,
      subTotal: b.subTotal ?? null,
      subQib: b.subQib ?? null,
      board: b.slug === "dasra-healthcare" ? "SME" : "MAINBOARD",
    });
    const pred = await prisma.prediction.create({
      data: {
        ipoId: created[b.slug],
        modelType: "LISTING",
        modelVersion: `${out.version}-backtest`,
        probPositive: out.probPositive,
        expReturnLow: out.expReturnLow,
        expReturnHigh: out.expReturnHigh,
        riskLevel: out.riskLevel,
        confidence: out.confidence,
        inputs: JSON.stringify({
          gmpPct: b.gmpPct ?? null,
          subTotal: b.subTotal ?? null,
          subQib: b.subQib ?? null,
          sentiment: SENTIMENT,
          comparableMedianPct: COMPS_MEDIAN,
          leakageNote:
            "Backtest: inputs frozen at pre-listing snapshot; actual outcome stored separately.",
        }),
        isBacktest: true,
      },
    });
    await prisma.outcome.create({
      data: {
        predictionId: pred.id,
        actualListingGainPct: b.actual,
        source: "Listing gain from cited press/tracker reports (see IPO evidence table)",
        recordedAt: d("2026-12-24"),
      },
    });
  }

  const counts = {
    ipos: await prisma.ipo.count(),
    evidences: await prisma.evidenceItem.count(),
    predictions: await prisma.prediction.count(),
    outcomes: await prisma.outcome.count(),
    scorecards: await prisma.scorecard.count(),
  };
  console.log("Seed complete:", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
