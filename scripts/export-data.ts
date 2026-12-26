/**
 * Exports every table of the live database to versioned JSON files under
 * data/. Run after any reseeds or data updates so the repository always
 * carries the current researched dataset:
 *
 *   npm run data:export
 *
 * Dates serialize to ISO-8601 strings via JSON.stringify. import-data.ts
 * converts them back to Date objects on load.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { makePrisma } from "./db-client";

const prisma = makePrisma();
const OUT = "data";

type TableSpec = {
  file: string;
  rows: () => Promise<unknown[]>;
};

const TABLES: TableSpec[] = [
  { file: "model-versions.json", rows: () => prisma.modelVersion.findMany({ orderBy: { id: "asc" } }) },
  { file: "market-snapshots.json", rows: () => prisma.marketSnapshot.findMany({ orderBy: { id: "asc" } }) },
  { file: "ipos.json", rows: () => prisma.ipo.findMany({ orderBy: { id: "asc" } }) },
  { file: "financials.json", rows: () => prisma.financial.findMany({ orderBy: { id: "asc" } }) },
  { file: "gmp-records.json", rows: () => prisma.gmpRecord.findMany({ orderBy: { id: "asc" } }) },
  { file: "subscription-records.json", rows: () => prisma.subscriptionRecord.findMany({ orderBy: { id: "asc" } }) },
  { file: "predictions.json", rows: () => prisma.prediction.findMany({ orderBy: { id: "asc" } }) },
  { file: "outcomes.json", rows: () => prisma.outcome.findMany({ orderBy: { id: "asc" } }) },
  { file: "scorecards.json", rows: () => prisma.scorecard.findMany({ orderBy: { id: "asc" } }) },
  { file: "evidence-items.json", rows: () => prisma.evidenceItem.findMany({ orderBy: { id: "asc" } }) },
  { file: "admin-actions.json", rows: () => prisma.adminAction.findMany({ orderBy: { id: "asc" } }) },
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const manifest: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    source:
      "Researched from published sources (exchange-reported / tracker reports, captured 2026-12-24). " +
      "GMP rows are UNOFFICIAL by definition. Rows with isDemo=true are synthetic DEMO data. " +
      "Verification labels live in evidence-items.json.",
    tables: {} as Record<string, number>,
  };

  for (const t of TABLES) {
    const rows = await t.rows();
    writeFileSync(`${OUT}/${t.file}`, JSON.stringify(rows, null, 2) + "\n");
    (manifest.tables as Record<string, number>)[t.file] = rows.length;
    console.log(`${t.file.padEnd(26)} ${rows.length} rows`);
  }

  writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 2) + "\n");
  console.log("manifest.json written");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
