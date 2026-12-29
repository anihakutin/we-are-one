import { processOne } from "../../../lib/imports.mjs";
import { extractPeople } from "../../../lib/model.mjs";
import { database } from "../../../lib/database.mjs";
export const maxDuration = 90;
export async function GET(request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  const ran = await processOne(database(), extractPeople);
  return Response.json({ ran }, { headers: { "Cache-Control": "no-store" } });
}
