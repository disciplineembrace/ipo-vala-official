/**
 * Imports the versioned JSON dataset under data/ into the database pointed
 * at by DATABASE_URL (SQLite locally, Neon/Supabase Postgres in production):
 *
 *   npm run data:import
 *   DATABASE_URL="postgresql://…" npm run data:import
 *
 * Replaces ALL rows (delete + insert, ids preserved), so the target database
 * ends up in exactly the state captured by export-data.ts. On Postgres the
 * id sequences are re-synced after import so future inserts cannot collide.
 */
import { readFileSync } from "node:fs";
import { makePrisma } from "./db-client";

const prisma = makePrisma();

const load = <T>(file: string): T[] =>
  JSON.parse(readFileSync(`data/${file}`, "utf8")) as T[];

// ISO-8601 strings -> Date for DateTime columns.
const dt = (v: unknown): unknown =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v) : v;
const dates = <T extends object>(row: T, fields: string[]): T => {
  const out: Record<string, unknown> = { ...row };
  for (const f of fields) out[f] = dt(out[f]);
  return out as T;
};

const TABLES: {
  file: string;
  table: string;
  dateFields: string[];
}[] = [
  { file: "model-versions.json", table: "modelVersion", dateFields: ["createdAt"] },
  { file: "market-snapshots.json", table: "marketSnapshot", dateFields: ["date"] },
  { file: "ipos.json", table: "ipo", dateFields: ["dataAsOf", "openDate", "closeDate", "allotmentDate", "listingDate", "subAsOf", "gmpAsOf", "createdAt", "updatedAt"] },
  { file: "financials.json", table: "financial", dateFields: [] },
  { file: "gmp-records.json", table: "gmpRecord", dateFields: ["date"] },
  { file: "subscription-records.json", table: "subscriptionRecord", dateFields: ["asOf"] },
  { file: "predictions.json", table: "prediction", dateFields: ["createdAt"] },
  { file: "outcomes.json", table: "outcome", dateFields: ["recordedAt"] },
  { file: "scorecards.json", table: "scorecard", dateFields: ["createdAt"] },
  { file: "evidence-items.json", table: "evidenceItem", dateFields: [] },
  { file: "admin-actions.json", table: "adminAction", dateFields: ["createdAt"] },
];

// FK-safe delete order (children first), reverse of import order below.
const DELETE_ORDER = [
  "outcome", "prediction", "scorecard", "evidenceItem",
  "subscriptionRecord", "gmpRecord", "financial",
  "adminAction", "ipo", "marketSnapshot", "modelVersion",
] as const;

async function main() {
  const isPg = (process.env.DATABASE_URL ?? "").startsWith("postgres");

  console.log("Clearing target tables...");
  for (const t of [...DELETE_ORDER].reverse()) {
    // @ts-expect-error — dynamic delegate access across all models
    await prisma[t].deleteMany();
  }

  for (const t of TABLES) {
    const rows = load<Record<string, unknown>>(t.file).map((r) =>
      dates(r, t.dateFields),
    );
    if (rows.length === 0) continue;
    // @ts-expect-error — dynamic delegate access across all models
    await prisma[t.table].createMany({ data: rows });
    console.log(`${t.file.padEnd(26)} ${rows.length} rows imported`);
  }

  // Postgres: explicit-id inserts do not advance serial sequences — sync them.
  if (isPg) {
    const ID_TABLES = ["Ipo", "Financial", "GmpRecord", "SubscriptionRecord", "Scorecard", "Prediction", "Outcome", "EvidenceItem", "ModelVersion", "MarketSnapshot", "AdminAction"];
    for (const t of ID_TABLES) {
      await prisma.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), (SELECT COALESCE(MAX(id), 1) FROM "${t}"))`,
      );
    }
    console.log("Postgres id sequences re-synced");
  }

  console.log("Import complete.");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
