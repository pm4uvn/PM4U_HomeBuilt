import "dotenv/config";
import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();
try {
  // PostgreSQL cần commit giá trị enum mới trước khi dùng nó trong UPDATE.
  await client.query(`ALTER TYPE "ContractCategory" ADD VALUE IF NOT EXISTS 'DESIGN'`);
  await client.query("BEGIN");
  await client.query(`
    UPDATE "Contract" c
    SET "category" = 'DESIGN'::"ContractCategory"
    FROM "Vendor" v
    WHERE v.id = c."vendorId"
      AND (
        v.type = 'DESIGN'
        OR lower(c.title) LIKE '%thiết kế%'
        OR lower(c.title) LIKE '%thiet ke%'
      )
  `);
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
