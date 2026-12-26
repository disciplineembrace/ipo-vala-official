/**
 * Full non-destructive live verification protocol against the EXISTING
 * Neon PostgreSQL database, over HTTPS/443 (@neondatabase/serverless).
 *
 * Protocol (no reset, no destructive migration, no data replacement):
 *   1. HTTPS connection to the pooled endpoint
 *   2. Introspect: list public tables
 *   3. Row counts of every known table (baseline snapshot)
 *   4. SELECT read test: read IPO rows (17 real + 1 DEMO expected)
 *   5. One-time test record: INSERT -> SELECT -> DELETE -> count restored
 *      (marked rows are fully removed afterwards; sequence not rewound)
 *   6. Post-cleanup count equality check (nothing else touched)
 *
 * Env: DATABASE_URL (pooled). Run:
 *   node -e "load env" && npx tsx scripts/verify-neon-live.ts
 */
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("postgres")) {
  console.error("Set DATABASE_URL (pooled Neon URL) before running.");
  process.exit(1);
}
const sql = neon(url);

const KNOWN_TABLES = [
  "AdminAction",
  "EvidenceItem",
  "Financial",
  "GmpRecord",
  "Ipo",
  "MarketSnapshot",
  "ModelVersion",
  "Outcome",
  "Prediction",
  "Scorecard",
  "SubscriptionRecord",
] as const;

let failures = 0;
function ok(label: string, pass: boolean, detail = "") {
  console.log(`  ${pass ? "PASS" : "FAIL"}  ${label}${detail ? " — " + detail : ""}`);
  if (!pass) failures++;
}

async function main() {
  console.log("== 1. Connection (HTTPS/443, pooled endpoint) ==");
  const ver = await sql`SELECT version() v, current_database() db, now() ts`;
  const v = ver[0];
  ok("SELECT version()", true, String(v.v).slice(0, 60));
  console.log(`        database=${v.db} server_now=${new Date(String(v.ts)).toISOString()}`);

  console.log("\n== 2. Introspection: public tables ==");
  const tables = await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name`;
  const actual = tables.map((t) => String(t.table_name));
  console.log("  detected:", actual.join(", "));
  ok("all 11 known tables present", KNOWN_TABLES.every((t) => actual.includes(t)));

  console.log("\n== 3. Baseline row counts (preserved data) ==");
  const baseline: Record<string, number> = {};
  for (const t of KNOWN_TABLES) {
    // t comes from the fixed KNOWN_TABLES whitelist above — safe to embed.
    const r = await sql.query(`SELECT COUNT(*)::int c FROM "${t}"`);
    baseline[t] = Number(r.rows?.[0]?.c ?? r[0]?.c);
    console.log(`  ${t.padEnd(20)} ${baseline[t]}`);
  }

  console.log("\n== 4. Read test: Ipo rows ==");
  const ipos = await sql`
    SELECT id, name, slug, board, "isDemo" FROM "Ipo" ORDER BY id`;
  const real = ipos.filter((r) => !r.isDemo);
  const demo = ipos.filter((r) => r.isDemo);
  ok("total IPOs = 18", ipos.length === 18, `got ${ipos.length}`);
  ok("17 researched real IPOs", real.length === 17, `got ${real.length}`);
  ok("exactly 1 DEMO-flagged row", demo.length === 1, demo.map((d) => String(d.slug)).join(","));
  ok("no missing name/slug", ipos.every((r) => r.name && r.slug));
  console.log(
    "  sample:",
    ipos.slice(0, 3).map((r) => `${r.slug} (${r.board})`).join(" | ") + " …",
  );

  const preds = await sql`SELECT COUNT(*)::int c FROM "Prediction"`;
  const outs = await sql`SELECT COUNT(*)::int c FROM "Outcome"`;
  const scs = await sql`SELECT COUNT(*)::int c FROM "Scorecard"`;
  const evs = await sql`SELECT COUNT(*)::int c FROM "EvidenceItem"`;
  ok("predictions >= 15", Number(preds[0].c) >= 15, String(preds[0].c));
  ok("outcomes >= 6", Number(outs[0].c) >= 6, String(outs[0].c));
  ok("scorecards >= 6", Number(scs[0].c) >= 6, String(scs[0].c));
  ok("evidence items >= 52", Number(evs[0].c) >= 52, String(evs[0].c));

  console.log("\n== 5. One-time test record (create -> read -> delete) ==");
  const token = `verify_${Date.now()}`;
  const detail = `one-time verification token ${token}`;
  const ins = await sql`
    INSERT INTO "AdminAction" (action, detail, "createdAt")
    VALUES ('LIVE_VERIFY', ${detail}, now())
    RETURNING id`;
  const testId = Number(ins[0].id);
  ok("INSERT succeeded", Number.isFinite(testId), `id=${testId}`);
  const back = await sql`
    SELECT id, action, detail FROM "AdminAction" WHERE id = ${testId}`;
  ok("SELECT round-trip", back.length === 1 && String(back[0].detail).endsWith(token));
  const del = await sql`
    DELETE FROM "AdminAction" WHERE id = ${testId} AND detail = ${detail}
    RETURNING id`;
  ok("DELETE removed the test row", del.length === 1);

  console.log("\n== 6. Post-cleanup equality (nothing else touched) ==");
  let clean = true;
  for (const t of KNOWN_TABLES) {
    const r = await sql.query(`SELECT COUNT(*)::int c FROM "${t}"`);
    const now = Number(r.rows?.[0]?.c ?? r[0]?.c);
    if (t === "AdminAction") {
      if (now !== baseline[t]) { clean = false; console.log(`  ✗ ${t}: ${baseline[t]} -> ${now} (test row leaked!)`); }
    } else if (now !== baseline[t]) {
      clean = false;
      console.log(`  ✗ ${t}: ${baseline[t]} -> ${now} (unexpected drift)`);
    }
  }
  ok("all table counts restored to baseline", clean);

  console.log(
    failures === 0
      ? "\nRESULT: ALL CHECKS PASSED — Neon live database verified, zero data loss."
      : `\nRESULT: ${failures} check(s) FAILED.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("VERIFY FAIL:", e.message?.slice(0, 300));
  process.exit(1);
});
