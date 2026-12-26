import path from "node:path";
import { defineConfig } from "prisma/config";

// Connection topology (Neon):
//   - Application queries (src/lib/prisma.ts): pooled DATABASE_URL.
//   - Prisma CLI (db push / db pull / migrate): DIRECT_DATABASE_URL
//     (Neon's unpooled endpoint) when available, falling back to
//     DATABASE_URL. Both strings point at the SAME database.
//   - Local SQLite development: neither var set -> file URL below.
//
// Prisma 7.10 CLI talks to PostgreSQL natively (bundled postgres.js
// executor created from datasource.url) — no CLI adapter config exists
// or is needed in this version. NOTE: this requires TCP/5432 egress.
// In sandboxes where only 443 is open, use scripts/neon-sql.ts instead
// (Neon HTTP driver) for introspection / DDL / data verification.

const pgUrl =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
const isPostgres = pgUrl.startsWith("postgres://") || pgUrl.startsWith("postgresql://");

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  datasource: {
    url: isPostgres ? pgUrl : pgUrl || "file:/home/z/my-project/db/custom.db",
  },
});
