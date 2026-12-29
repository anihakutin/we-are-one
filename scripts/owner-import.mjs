// Run once in an authorized server environment with a private source URL.
// Never print the address, credentials, source text, or family records.
import pg from "pg";
import { validateLink } from "../lib/link.mjs";
const url = validateLink(process.env.OWNER_TREE_URL);
const email = process.env.OWNER_EMAIL.trim().toLowerCase();
const api = new URL("https://api.clerk.com/v1/users");
api.searchParams.set("email_address", email);
const response = await fetch(api, {
  headers: { Authorization: "Bearer " + process.env.CLERK_SECRET_KEY },
});
if (!response.ok) throw Error("Clerk account lookup unavailable");
const accounts = await response.json();
const owner = accounts.find((a) =>
  a.email_addresses.some(
    (e) =>
      e.id === a.primary_email_address_id &&
      e.email_address.toLowerCase() === email &&
      e.verification?.status === "verified",
  ),
);
if (!owner) throw Error("Verified owner sign-in required");
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED,
});
await db.connect();
try {
  const { rows } = await db.query(
    "SELECT id,status FROM imports WHERE owner_id=$1 AND source=$2",
    [owner.id, url.href],
  );
  if (!rows.length)
    await db.query(
      "INSERT INTO imports(id,owner_id,mode,source) VALUES($1,$2,'link',$3)",
      [crypto.randomUUID(), owner.id, url.href],
    );
  console.log("Verified owner import", rows[0]?.status || "queued");
} finally {
  await db.end();
}
