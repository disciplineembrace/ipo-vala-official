/**
 * NEON SQL RUNNER (HTTPS/443 — works where TCP 5432 is firewalled).
 *
 * Executes SQL against the existing Neon PostgreSQL database through the
 * Neon serverless HTTP driver. Intended for schema verification and
 * ADDITIVE DDL from restricted sandboxes. It never runs destructive
 * statements unless the operator explicitly passes them.
 *
 * Usage:
 *   DATABASE_URL=postgres://… npx tsx scripts/neon-sql.ts "SELECT 1"
 *   DATABASE_URL=postgres://… npx tsx scripts/neon-sql.ts --file scripts/neon-ddl.sql
 */
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";

const url = process.env.DATABASE_URL ?? "";
if (!url.startsWith("postgres")) {
  console.error("DATABASE_URL (Neon pooled postgres:// URL) required");
  process.exit(1);
}

async function main() {
  const arg = process.argv[2] ?? "";
  let statements: string[] = [];
  if (arg === "--file") {
    const file = process.argv[3];
    if (!file) {
      console.error("--file requires a path");
      process.exit(1);
    }
    statements = readFileSync(file, "utf8")
      .split(";")
      .map((s) => s.replace(/--[^\n]*$/gm, "").trim())
      .filter((s) => s.length > 0);
  } else if (arg) {
    statements = [arg];
  } else {
    console.error('Provide SQL in quotes or --file <path>');
    process.exit(1);
  }

  const sql = neon(url);
  for (const stmt of statements) {
    const head = stmt.replace(/\s+/g, " ").slice(0, 72);
    try {
      const rows = await sql.query(stmt);
      const n = Array.isArray(rows) ? rows.length : 0;
      console.log(`OK   ${head}${n ? `  [${n} row(s)]` : ""}`);
      if (n && n <= 30 && !/^CREATE|^ALTER|^COMMENT/i.test(stmt)) {
        console.log("     " + JSON.stringify(rows).slice(0, 400));
      }
    } catch (e) {
      console.error(`FAIL ${head}`);
      console.error("     " + (e instanceof Error ? e.message : String(e)).slice(0, 300));
      process.exit(1);
    }
  }
  console.log(`\n${statements.length} statement(s) executed.`);
}

main();
