import { neighborhood } from "../../../lib/branches.mjs";
import {
  permissions,
  verifiedEmail,
  manage,
  AccessDenied,
} from "../../../lib/access.mjs";
import { reviewPage, overview } from "../../../lib/staff.mjs";
import { auth, currentUser, clerkClient } from "@clerk/nextjs/server";
import { after } from "next/server";
import { database } from "../../../lib/database.mjs";
import {
  enqueue,
  inbox,
  readImport,
  processOne,
  submitDraft,
} from "../../../lib/imports.mjs";
import { ImportProblem } from "../../../lib/link.mjs";
import { extractPeople } from "../../../lib/model.mjs";

import { z } from "zod";
import {
  dashboard,
  moderate,
  revise,
  latest,
  submit,
  review,
  ancestors,
  candidates,
  searchPeople,
  Invalid,
} from "../../../lib/pilot.mjs";
export const maxDuration = 90;
const reply = (body, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(req) {
  if (
    process.env.ENABLE_PILOT !== "true" ||
    !process.env.DATABASE_URL ||
    !process.env.CLERK_SECRET_KEY ||
    !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  )
    return reply({ error: "Accounts are unavailable" }, 403);
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({ error: "Invalid request" }, 403);
  const { userId } = await auth();
  const email = userId && verifiedEmail(await currentUser());
  if (!email)
    return reply({ error: "Sign in with a verified email address." }, 403);
  const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
  let db;
  try {
    const body = await req.text();
    if (body.length > 220000) return reply({ error: "Packet too large" }, 413);
    const { action, data } = JSON.parse(body);
    const pool = database();
    db = await pool.connect();
    await db.query("BEGIN");
    await db.query("SET LOCAL statement_timeout='5s'");
    let result;
    const access = await permissions(db, userId, email, owner);
    const reviewer = access.reviewer;
    switch (action) {
      case "dashboard":
        result = {
          ...(data === "links" || !data
            ? await dashboard(db, userId, !data && reviewer)
            : {}),
          ...access,
          email,
        };
        break;
      case "overview":
        result = await overview(db, userId, access);
        break;
      case "reviewPage":
        result = await reviewPage(db, userId, access, data);
        break;
      case "search":
        result = await searchPeople(db, data);
        break;
      case "submitDraft":
        result = await submitDraft(db, userId, data);
        break;
      case "enqueue":
        result = await enqueue(db, userId, data);
        break;
      case "imports":
        result = await inbox(db, userId);
        break;
      case "draft":
        result = await readImport(db, userId, data);
        break;
      case "latest":
        result = await latest(db);
        break;
      case "staff":
      case "assign":
        result = await manage(db, { id: userId, email }, owner, action, data);
        break;
      case "submit":
        result = await submit(db, userId, data);
        break;
      case "moderate":
        result = await moderate(db, userId, reviewer, data);
        break;
      case "revise":
        result = await revise(db, userId, data);
        break;
      case "review":
        result = await review(db, userId, reviewer, data);
        break;
      case "neighborhood":
        result = await neighborhood(db, data);
        break;
      case "ancestors":
        result = await ancestors(db, data);
        break;
      case "find":
        result = await candidates(
          db,
          z.string().trim().min(2).max(150).parse(data?.name),
          z.number().int().min(1).max(3000).parse(data?.born),
        );
        break;
      default:
        throw new Invalid("Unknown action");
    }
    await db.query("COMMIT");
    if (action === "overview") {
      db.release();
      db = null;
      result.counts.users = await clerkClient()
        .then((c) => c.users.getCount())
        .catch(() => null);
    }
    if (action === "enqueue")
      after(async () => {
        await processOne(pool, extractPeople, undefined, result.id);
      });
    return reply(result);
  } catch (e) {
    await db?.query("ROLLBACK").catch(() => {});
    if (e instanceof z.ZodError)
      return reply(
        { error: e.issues[0].path.join(" ") + " " + e.issues[0].message },
        400,
      );
    if (e instanceof AccessDenied) return reply({ error: e.message }, 403);
    if (e instanceof Invalid || e instanceof ImportProblem)
      return reply({ error: e.message }, 400);
    return reply({ error: "Unable to process this request." }, 500);
  } finally {
    db?.release();
  }
}
