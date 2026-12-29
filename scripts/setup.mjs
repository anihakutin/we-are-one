import pg from "pg";
import { readFile } from "node:fs/promises";
const connectionString = process.env.DATABASE_URL_UNPOOLED;
if (!connectionString)
  throw Error("Set DATABASE_URL_UNPOOLED for schema setup");
const db = new pg.Client({ connectionString });
await db.connect();
try {
  await db.query(
    await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
  );
} finally {
  await db.end();
}
