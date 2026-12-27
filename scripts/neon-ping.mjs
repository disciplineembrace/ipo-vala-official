// Read-only connectivity probe against the production Neon database.
// Uses pg over the direct (unpooled) endpoint; credentials come from env only.
import pg from "pg";

const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
await client.connect();

const ping = await client.query("select 1 as ok");
console.log("PING:", ping.rows[0].ok === 1 ? "OK" : "FAIL");

const tables = await client.query("select table_name from information_schema.tables where table_schema='public' order by table_name");
console.log("TABLES:", tables.rows.map((t) => t.table_name).join(", "));

const counts = {};
for (const t of tables.rows.map((x) => x.table_name)) {
  if (!/^[A-Za-z_]+$/.test(t)) continue; // identifier safety for read-only count
  try {
    const r = await client.query(`select count(*)::int as c from "${t}"`);
    counts[t] = r.rows[0].c;
  } catch (e) {
    counts[t] = `err: ${String(e.message).slice(0, 60)}`;
  }
}
console.log("ROW_COUNTS:", JSON.stringify(counts));

await client.end();
