import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: InstanceType<typeof PrismaClient> | undefined;
};

const DEFAULT_SQLITE = "file:/home/z/my-project/db/custom.db";

function createClient() {
  const url = process.env.DATABASE_URL ?? DEFAULT_SQLITE;

  // Local sandbox / self-hosting: SQLite via better-sqlite3.
  // Production (Vercel + Neon/Supabase): DATABASE_URL is a postgres:// or
  // postgresql:// connection string -> use the PrismaPg driver adapter.
  // The generated client in src/generated/prisma must match the datasource
  // provider (npm run db:pg:generate regenerates it for postgres).
  if (url.startsWith("postgres://") || url.startsWith("postgresql://")) {
    return new PrismaClient({
      adapter: new PrismaPg({ connectionString: url }),
    });
  }

  const adapter = new PrismaBetterSqlite3({ url });
  return new PrismaClient({ adapter });
}

// Local SQLite uses a file lock: one shared instance per process.
// With PostgreSQL/Supabase/Neon, the same singleton works via pooled connection string.
export const prisma =
  globalForPrisma.prisma ??
  (process.env.NODE_ENV === "production"
    ? createClient()
    : (globalForPrisma.prisma ??= createClient()));
