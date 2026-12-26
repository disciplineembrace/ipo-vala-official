/**
 * AI RESEARCH RUN API — /api/ai/analyze (POST, admin token).
 *
 * Runs a Listing-AI / Fundamental-AI narrative analysis on ONE IPO using
 * the multi-provider gateway, with strict anti-fabrication rules:
 *   - The prompt contains ONLY factual fields read from the database
 *     (the researched dataset). No model-provided numbers can enter it.
 *   - The system prompt forbids inventing data and requires every claim to
 *     carry a VERIFIED / PARTIALLY_VERIFIED / UNVERIFIED / DATA_UNAVAILABLE
 *     label; GMP must be marked UNOFFICIAL.
 *   - The output is saved as an AiResearchRun (audit artifact) and NEVER
 *     written back into Ipo / EvidenceItem / Prediction / Scorecard rows.
 */
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { gatewayChat } from "@/lib/ai/gateway";


function checkToken(req: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return false;
  return req.headers.get("x-admin-token") === token;
}

function deny() {
  return NextResponse.json({ error: "Admin token missing or invalid." }, { status: 401 });
}

const SYSTEM_PROMPT = `You are the research analyst of IPO VALA OFFICIAL ("Research Before You Invest"), analyzing Indian NSE/BSE mainboard and SME IPOs.

HARD RULES (violations invalidate the analysis):
1. Use ONLY the numbers in the provided DATA block. NEVER invent, estimate from outside knowledge, or "fill in" missing figures.
2. When a required figure is absent, write DATA_UNAVAILABLE for that item — that is a valid, expected answer.
3. Tag every material claim with one label: VERIFIED, PARTIALLY_VERIFIED, UNVERIFIED, or DATA_UNAVAILABLE.
4. GMP (grey market premium) is UNOFFICIAL by definition — always call it that.
5. No return guarantees, no "will list at X" certainty language. Probabilities and ranges only.
6. End with one line exactly: "OVERALL_VERIFICATION: <label>" where label is one of the four labels above, judging the data completeness behind your conclusions.
7. Be concise and specific; prefer bullet points; explain your reasoning.`;

function buildUserPrompt(
  ipo: Awaited<ReturnType<typeof prisma.ipo.findFirst>>,
  extras: {
    evidence: { claim: string; source: string; status: string }[];
    scorecard: { totalScore: number | null; coverage: number | null; verdict: string | null } | null;
    prediction: { probPct: number | null; expectedRange: string | null; confidence: number | null } | null;
  },
  engine: string,
  instruction?: string
): string {
  const d = (v: unknown) => (v === null || v === undefined ? "DATA_UNAVAILABLE" : v);
  const pct = (v: unknown) => (typeof v === "number" ? `${v}` : "DATA_UNAVAILABLE");

  const dataBlock = [
    `slug: ${d(ipo?.slug)}`,
    `name: ${d(ipo?.name)} | exchange: ${d(ipo?.exchange)} | board: ${d(ipo?.board)} | sector: ${d(ipo?.sector)}`,
    `status: ${d(ipo?.status)} | isDemo: ${d(ipo?.isDemo)} | dataAsOf: ${d(ipo?.dataAsOf)}`,
    `openDate: ${d(ipo?.openDate)} | closeDate: ${d(ipo?.closeDate)} | listingDate: ${d(ipo?.listingDate)}`,
    `issuePrice: ${d(ipo?.issuePrice)} | priceBand: ${d(ipo?.priceLow)}-${d(ipo?.priceHigh)} | lotSize: ${d(ipo?.lotSize)}`,
    `freshIssueCr: ${d(ipo?.freshIssueCr)} | ofsCr: ${d(ipo?.ofsCr)} | issueSizeCr: ${d(ipo?.issueSizeCr)}`,
    `pe: ${d(ipo?.pe)} | peerPe: ${d(ipo?.peerPe)} | pb: ${d(ipo?.pb)} | mcapPostCr: ${d(ipo?.mcapPostCr)}`,
    `promoterHoldingPct: ${pct(ipo?.promoterHoldingPct)} | pledgePct: ${pct(ipo?.pledgePct)}`,
    `topCustomerPct: ${pct(ipo?.topCustomerPct)} | top3CustomersPct: ${pct(ipo?.top3CustomersPct)} | topSupplierPct: ${pct(ipo?.topSupplierPct)}`,
    `relatedPartyTxnPct: ${pct(ipo?.relatedPartyTxnPct)}`,
    `auditorTier: ${d(ipo?.auditorTier)} | auditorChangedRecently: ${d(ipo?.auditorChangedRecently)} | boardIndependent: ${d(ipo?.boardIndependent)}`,
    `orderBookTrend: ${d(ipo?.orderBookTrend)} | orderBookToRevenue: ${pct(ipo?.orderBookToRevenue)} | ordersApplicable: ${d(ipo?.ordersApplicable)}`,
    `materialLitigation: ${d(ipo?.materialLitigation)}`,
    `subTotal(x): ${d(ipo?.subTotal)} | QIB: ${d(ipo?.subQib)} | NII: ${d(ipo?.subNii)} | Retail: ${d(ipo?.subRetail)} | subAsOf: ${d(ipo?.subAsOf)}`,
    `GMP (UNOFFICIAL): ${d(ipo?.gmp)} | gmpAsOf: ${d(ipo?.gmpAsOf)}`,
    ...(ipo?.isDemo ? ["NOTE: this row is flagged isDemo=true — synthetic demo data."] : []),
    "",
    "EVIDENCE ITEMS (researched, with verification labels):",
    extras.evidence.length
      ? extras.evidence.map((e) => `- [${e.status}] ${e.claim} (source: ${e.source})`).join("\n")
      : "- DATA_UNAVAILABLE: no evidence items recorded",
    "",
    extras.scorecard
      ? `FUNDAMENTAL SCORE: ${d(extras.scorecard.totalScore)}/100 (coverage ${pct(extras.scorecard.coverage)}%) — verdict ${d(extras.scorecard.verdict)}`
      : "FUNDAMENTAL SCORE: DATA_UNAVAILABLE",
    extras.prediction
      ? `LISTING-AI PREDICTION (deterministic model): positive-listing probability ${pct(extras.prediction.probPct)}%, expected return range ${d(extras.prediction.expectedRange)} %, confidence ${pct(extras.prediction.confidence)}`
      : "LISTING-AI PREDICTION: DATA_UNAVAILABLE",
  ].join("\n");

  const task =
    engine === "FUNDAMENTAL_AI"
      ? `Task: 360-degree due-diligence review. Cover: business model quality, financials & cash-flow signals visible in the data, promoter/management & governance, valuation (P/E vs peer), dependency/concentration risks, order book, litigation, IPO structure (OFS vs fresh), red flags from the data, and an overall verdict APPLY / CONSIDER / AVOID with reasoning.`
      : engine === "VALIDATION"
        ? `Task: validation audit. Cross-check the deterministic model outputs against the DATA block: does the prediction make sense given the inputs? List any input that looks inconsistent, stale, or missing, and judge whether the confidence level is justified.`
        : `Task: listing-day view. Given ONLY pre-listing data (subscription, GMP as UNOFFICIAL, sentiment-free), discuss the likely listing scenario as a probability range, key upsides, key risks, and what a conservative investor should watch on listing day.`;

  return [
    `ENGINE: ${engine}`,
    `DATA BLOCK (single source of truth — do not add external figures):`,
    dataBlock,
    "",
    instruction?.trim() ? `ADMIN INSTRUCTION: ${instruction.trim()}` : "",
    task,
  ].join("\n");
}

function extractOverallVerification(text: string): string | null {
  const m = text.match(/OVERALL_VERIFICATION:\s*(VERIFIED|PARTIALLY_VERIFIED|UNVERIFIED|DATA_UNAVAILABLE)/i);
  return m ? m[1].toUpperCase() : null;
}

export async function POST(req: Request) {
  if (!checkToken(req)) return deny();
  let body: { ipoSlug?: string; ipoId?: number; engine?: string; instruction?: string; preferredProvider?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const engine = (body.engine ?? "FUNDAMENTAL_AI").toUpperCase();
  if (!["FUNDAMENTAL_AI", "LISTING_AI", "VALIDATION"].includes(engine)) {
    return NextResponse.json({ error: "engine must be FUNDAMENTAL_AI | LISTING_AI | VALIDATION" }, { status: 400 });
  }

  const ipo = body.ipoSlug
    ? await prisma.ipo.findUnique({ where: { slug: body.ipoSlug } })
    : body.ipoId
      ? await prisma.ipo.findUnique({ where: { id: body.ipoId } })
      : null;
  if (!ipo) return NextResponse.json({ error: "IPO not found (ipoSlug or ipoId required)" }, { status: 404 });

  const [evidence, scorecard, prediction] = await Promise.all([
    prisma.evidenceItem.findMany({ where: { ipoId: ipo.id }, select: { claim: true, source: true, status: true } }),
    prisma.scorecard.findFirst({ where: { ipoId: ipo.id }, orderBy: { createdAt: "desc" } }),
    prisma.prediction.findFirst({ where: { ipoId: ipo.id }, orderBy: { createdAt: "desc" } }),
  ]);

  const userPrompt = buildUserPrompt(
    ipo,
    {
      evidence,
      scorecard: scorecard
        ? { totalScore: scorecard.totalScore, coverage: scorecard.coverage, verdict: scorecard.verdict }
        : null,
      prediction: prediction
        ? {
            probPct: prediction.probPositive === null ? null : prediction.probPositive * 100,
            expectedRange: `${prediction.expReturnLow ?? "?"} to ${prediction.expReturnHigh ?? "?"}`,
            confidence: prediction.confidence,
          }
        : null,
    },
    engine,
    body.instruction
  );
  const messages = [
    { role: "system" as const, content: SYSTEM_PROMPT },
    { role: "user" as const, content: userPrompt },
  ];
  const promptHash = createHash("sha256").update(userPrompt).digest("hex").slice(0, 16);

  const result = await gatewayChat({
    messages,
    feature: engine === "FUNDAMENTAL_AI" ? "fundamental-ai" : "listing-ai",
    maxTokens: 2200,
    preferredProvider: body.preferredProvider,
  });

  const run = await prisma.aiResearchRun.create({
    data: {
      ipoId: ipo.id,
      ipoSlug: ipo.slug,
      engine,
      providerKey: result.ok ? result.providerKey ?? "none" : "none",
      modelName: result.ok ? result.model ?? "unknown" : "unknown",
      promptHash,
      inputJson: JSON.stringify({ engine, instruction: body.instruction ?? null, promptChars: userPrompt.length }),
      outputText: result.ok ? result.text ?? "" : "",
      validationLabel: result.ok ? extractOverallVerification(result.text ?? "") : null,
      status: result.ok ? "OK" : "ERROR",
      error: result.ok ? null : result.error ?? "gateway failed",
    },
  });

  return NextResponse.json({ runId: run.id, ...result });
}
