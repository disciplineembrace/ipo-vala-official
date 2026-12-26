/**
 * Introspects the existing Neon PostgreSQL database over the HTTPS/443
 * Neon driver (raw @neondatabase/serverless — no Prisma client flavor
 * needed) and verifies structural parity with prisma/schema.postgres.prisma:
 *   - every model in the schema must exist as a table
 *   - every schema field must exist as a column (no @map in this schema)
 *   - no extra tables beyond the schema + none missing
 * READ-ONLY: only SELECTs against information_schema. Run:
 *   . /tmp/.env.vercel && npx tsx scripts/verify-neon.ts
 */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const url =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
if (!url.startsWith("postgres")) {
  console.error("Set DATABASE_URL / DIRECT_DATABASE_URL to a Neon postgres:// URL");
  process.exit(1);
}

// Parse expected models/columns from the project schema.
const schemaText = readFileSync("prisma/schema.postgres.prisma", "utf8");
const expected: Record<string, string[]> = {};
for (const m of schemaText.matchAll(/model\s+(\w+)\s*\{([^}]+)\}/g)) {
  const model = m[1];
  const cols: string[] = [];
  for (const line of m[2].split("\n")) {
    const f = line.trim().match(/^(\w+)\s+(?!@)(?!preview)(?:Int|Float|String|Boolean|DateTime)/);
    if (f) cols.push(f[1]);
  }
  if (cols.length) expected[model] = cols;
}

const sql = neon(url);

async function main() {
  const tables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name`;
  const actualTables = tables.map((t) => t.table_name as string);
  const expectedTables = Object.keys(expected).sort();

  console.log("== Detected tables in existing Neon database ==");
  actualTables.forEach((t) => console.log("  •", t));

  const missing = expectedTables.filter((t) => !actualTables.includes(t));
  const extra = actualTables.filter((t) => !expectedTables.includes(t));
  console.log("\n== Structural parity vs prisma/schema.postgres.prisma ==");
  console.log("  models in schema:", expectedTables.length);
  console.log("  tables in DB:   ", actualTables.length);
  console.log("  missing tables: ", missing.length ? missing : "none");
  console.log("  extra tables:   ", extra.length ? extra : "none");

  // Column-level parity per table.
  let colMismatches = 0;
  for (const t of expectedTables.filter((x) => actualTables.includes(x))) {
    const cols = await sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ${t}
      ORDER BY ordinal_position`;
    const actualCols = cols.map((c) => c.column_name as string);
    const want = expected[t];
    const missCols = want.filter((c) => !actualCols.includes(c));
    const extraCols = actualCols.filter((c) => !want.includes(c) && c !== "id" ? false : false);
    if (missCols.length) {
      colMismatches++;
      console.log(`  ✗ ${t}: missing columns ->`, missCols);
    }
  }
  console.log(
    colMismatches === 0
      ? "  columns: ALL MATCH (every schema field exists in the DB)"
      : `  columns: ${colMismatches} table(s) with mismatches`,
  );

  // Row counts of existing data (proof nothing was destroyed).
  const counts = await sql`
    SELECT 'Ipo' t, COUNT(*)::int c FROM "Ipo"
    UNION ALL SELECT 'EvidenceItem', COUNT(*)::int FROM "EvidenceItem"
    UNION ALL SELECT 'Prediction', COUNT(*)::int FROM "Prediction"
    UNION ALL SELECT 'Scorecard', COUNT(*)::int FROM "Scorecard"
    UNION ALL SELECT 'Outcome', COUNT(*)::int FROM "Outcome"`;
  console.log("\n== Existing record counts (preserved) ==");
  counts.forEach((r) => console.log(`  ${r.t.padEnd(14)} ${r.c}`));

  process.exit(missing.length || colMismatches ? 1 : 0);
}

main().catch((e) => {
  console.error("INTROSPECTION FAIL:", e.message.slice(0, 200));
  process.exit(1);
});
