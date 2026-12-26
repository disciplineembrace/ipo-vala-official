import path from "node:path";
import { defineConfig } from "prisma/config";

// Connection topology (Neon):
//   - Application queries (src/lib/prisma.ts): pooled DATABASE_URL.
//   - Prisma CLI (db push / db pull / migrate): DIRECT_DATABASE_URL
//     (Neon's unpooled endpoint) when available, falling back to
//     DATABASE_URL. Both strings point at the SAME database.
//   - Local SQLite development: neither var set -> file URL below.
//
// When the target is PostgreSQL, CLI commands use the Neon HTTP driver
// adapter (@prisma/adapter-neon, HTTPS/443) instead of a raw TCP/5432
// connection — required in hosting sandboxes where only 443 is open, and
// it also survives Neon's cold-start suspension. Set NEON_ALLOW_TCP=1 on
// networks where raw TCP is preferred.

const pgUrl =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
const isPostgres = pgUrl.startsWith("postgres://") || pgUrl.startsWith("postgresql://");

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: isPostgres
    ? {
        // CLI driver adapter (Prisma 7 pattern): db push / db pull /
        // migrate run through the Neon HTTP driver.
        adapter: async () => {
          const { PrismaNeon } = await import("@prisma/adapter-neon");
          return new PrismaNeon({ connectionString: pgUrl });
        },
      }
    : undefined,
  datasource: {
    url: isPostgres ? pgUrl : pgUrl || "file:/home/z/my-project/db/custom.db",
  },
});
