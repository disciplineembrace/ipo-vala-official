/**
 * Seeds the 12 provider rows into the Neon AiProvider table over HTTPS,
 * using the SAME registry module as the app (single source of truth).
 * ON CONFLICT DO NOTHING — never overwrites admin config in existing rows.
 *
 * Run: DATABASE_URL=… npx tsx scripts/seed-neon-ai.ts
 */
import { neon } from "@neondatabase/serverless";
import { PROVIDER_SPECS, freePermanent } from "../src/lib/ai/registry";

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("postgres")) {
  console.error("DATABASE_URL (Neon pooled URL) required");
  process.exit(1);
}
const sql = neon(url);

async function main() {
  let inserted = 0;
  let existing = 0;
  for (const spec of PROVIDER_SPECS) {
    const notes = `${spec.freeNotes} | LIMITS: ${spec.limits}`;
    const r = await sql`
      INSERT INTO "AiProvider"
        ("key","name","protocol","baseUrl","model","enabled","role","priority",
         "status","isFreeTier","freeNotes","paidApproved","updatedAt")
      VALUES (
        ${spec.key}, ${spec.name}, ${spec.protocol}, ${spec.baseUrl},
        ${spec.model || null}, false, 'fallback', 100,
        'INACTIVE', ${freePermanent(spec)}, ${notes}, false, now()
      )
      ON CONFLICT ("key") DO NOTHING
      RETURNING id`;
    if (r.length > 0) inserted++;
    else existing++;
    console.log(`  ${spec.key.padEnd(12)} ${r.length > 0 ? "seeded" : "exists (kept)"}`);
  }
  const total = await sql`SELECT COUNT(*)::int c FROM "AiProvider"`;
  console.log(`\ninserted=${inserted} kept=${existing} total=${total[0].c}`);
}

main().catch((e) => {
  console.error("SEED FAIL:", e.message?.slice(0, 300));
  process.exit(1);
});
