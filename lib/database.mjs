import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
let pool;
export function database() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 4,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 5000,
    });
    attachDatabasePool(pool);
  }
  return pool;
}
