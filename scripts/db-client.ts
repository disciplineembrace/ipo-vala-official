/**
 * Shared Prisma client factory for repo scripts (export / import).
 * Adapter is chosen automatically from DATABASE_URL protocol:
 *   postgres://… / postgresql://…  -> @prisma/adapter-pg  (Vercel / Neon)
 *   file:… (or unset)              -> better-sqlite3      (local)
 */
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const DEFAULT_SQLITE = "file:/home/z/my-project/db/custom.db";

export function makePrisma(): PrismaClient {
  const url = process.env.DATABASE_URL ?? DEFAULT_SQLITE;
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    // Postgres target: regenerate the client first ("npm run db:pg:generate").
    return new PrismaClient({
      adapter: new PrismaPg({ connectionString: url }),
    });
  }
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url }),
  });
}
