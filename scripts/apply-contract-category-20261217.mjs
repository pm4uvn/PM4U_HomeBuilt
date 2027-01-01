import "dotenv/config";
import { readFile } from "node:fs/promises";
import pg from "pg";

const sql = await readFile(
  new URL("../prisma/migrations/20261217090000_add_contract_category/migration.sql", import.meta.url),
  "utf8",
);
const client = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
try {
  await client.query("BEGIN");
  await client.query(sql);
  const result = await client.query(`
    SELECT "category"::text, COUNT(*)::int AS count
    FROM "Contract"
    GROUP BY "category"
    ORDER BY "category"
  `);
  await client.query("COMMIT");
  console.log(result.rows);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
