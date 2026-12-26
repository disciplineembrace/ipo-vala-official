/**
 * Prisma connectivity + record lifecycle test against the existing Neon
 * PostgreSQL database (over the HTTPS Neon driver — sandbox egress only
 * allows 443):
 *   1. SELECT 1                      (connectivity)
 *   2. Read existing IPO records     (no fake data — real reseached rows)
 *   3. Create a DISPOSABLE test record (slug __integration_test__, isDemo)
 *   4. Read it back
 *   5. Delete it and verify deletion (leaves DB exactly as before)
 * Run: . /tmp/.env.vercel && npx tsx scripts/test-records.ts
 */
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";

const url =
  process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL ?? "";
const adapter = new PrismaNeon({ connectionString: url });
const prisma = new PrismaClient({ adapter });

const TEST_SLUG = "__integration_test__";

async function main() {
  // 1. Connectivity
  const sel = (await prisma.$queryRawUnsafe("SELECT 1 AS ok")) as { ok: number }[];
  console.log("1. SELECT 1:", sel[0].ok === 1 ? "PASS" : "FAIL");

  // 2. Read existing records
  const total = await prisma.ipo.count();
  const open = await prisma.ipo.count({ where: { status: "OPEN" } });
  const icici = await prisma.ipo.findFirst({ where: { slug: "icici-prudential-amc" } });
  console.log(
    `2. READ: ipos=${total}, open=${open}, ICICI="`,
    icici?.name, `" listedGain=${icici?.listingGainPct}%`,
    total > 0 && icici !== null ? "PASS" : "FAIL",
  );

  // 3. Create disposable record
  const created = await prisma.ipo.create({
    data: {
      slug: TEST_SLUG,
      name: "Integration Test (disposable)",
      exchange: "TEST",
      board: "SME",
      sector: "Test",
      status: "UPCOMING",
      isDemo: true,
      dataAsOf: new Date(),
    },
  });
  console.log("3. CREATE disposable record id=", created.id, created.slug === TEST_SLUG ? "PASS" : "FAIL");

  // 4. Read it back
  const back = await prisma.ipo.findUnique({ where: { slug: TEST_SLUG } });
  console.log("4. READ BACK:", back?.id === created.id && back?.name === "Integration Test (disposable)" ? "PASS" : "FAIL");

  // 5. Cleanup + verify
  const del = await prisma.ipo.delete({ where: { slug: TEST_SLUG } });
  const after = await prisma.ipo.findUnique({ where: { slug: TEST_SLUG } });
  const finalCount = await prisma.ipo.count();
  const clean =
    del.slug === TEST_SLUG && after === null && finalCount === total;
  console.log(
    `5. DELETE + VERIFY: deleted=${del.slug === TEST_SLUG}, gone=${after === null}, count back to ${finalCount}:`,
    clean ? "PASS" : "FAIL",
  );

  await prisma.$disconnect();
  process.exit(clean ? 0 : 1);
}

main().catch((e) => {
  console.error("TEST FAIL:", e.message.slice(0, 200));
  process.exit(1);
});
