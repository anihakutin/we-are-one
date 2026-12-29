import { z } from "zod";
import { validateLink, fetchTree, ImportProblem } from "./link.mjs";
import { structured, normalize } from "./extract.mjs";

const submission = z
  .object({
    mode: z.enum(["agent", "link"]),
    source: z.string().trim().min(8).max(180000),
    consent: z.literal(true),
    ai: z.boolean(),
    id: z.uuid(),
  })
  .strict();

export async function enqueue(db, user, raw) {
  const job = submission.parse(raw);
  if (job.mode === "link") {
    if (job.source.length > 2048) throw new ImportProblem("Link too long.");
    validateLink(job.source);
  }
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [user]);
  const { rows } = await db.query(
    "SELECT 1 FROM imports WHERE owner_id=$1 AND created_at>now()-interval '1 day' OFFSET 9 LIMIT 1",
    [user],
  );
  if (rows.length)
    throw new ImportProblem("Daily limit of ten imports reached.");
  const inserted = await db.query(
    "INSERT INTO imports(id,owner_id,mode,source,ai_allowed) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id",
    [job.id, user, job.mode, job.source, job.ai],
  );
  if (!inserted.rows.length) throw new ImportProblem("Import already queued.");
  return { id: job.id };
}
export async function inbox(db, user) {
  return (
    await db.query(
      `SELECT id,status,mode,created_at,issue,ai_allowed,result->>'method' AS method,
 jsonb_array_length(result->'people') AS people,jsonb_array_length(result->'links') AS links
 FROM imports WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [user],
    )
  ).rows;
}
export async function readImport(db, user, id) {
  const {
    rows: [job],
  } = await db.query(
    "SELECT result FROM imports WHERE id=$1 AND owner_id=$2 AND status='ready'",
    [z.uuid().parse(id), user],
  );
  if (!job) throw new ImportProblem("Import unavailable.");
  return job.result;
}
export async function processOne(
  db,
  extract,
  fetcher = fetchTree,
  onlyId = null,
) {
  const lease = crypto.randomUUID();
  const {
    rows: [job],
  } = await db.query(
    `UPDATE imports SET status='running',lease=$1,lease_until=now()+interval '3 minutes',attempts=attempts+1
 WHERE id=(SELECT id FROM imports WHERE (status='queued' OR (status='running' AND lease_until<now()))
 AND ($2::uuid IS NULL OR id=$2) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
 RETURNING id,source,mode,ai_allowed,attempts`,
    [lease, onlyId],
  );
  if (!job) return false;
  let result = null,
    issue = null;
  try {
    if (job.attempts > 3)
      throw new ImportProblem("Processing timed out. Try a smaller tree.");
    const input = job.mode === "link" ? await fetcher(job.source) : job.source;
    const raw = structured(input);
    if (raw.prose !== undefined) {
      if (!job.ai_allowed)
        throw new ImportProblem(
          "No structured tree found. Paste an agent export, or enable AI for readable text.",
        );
      if (raw.prose.length < 25 || raw.prose.length > 24000)
        throw new ImportProblem(
          "Use a readable excerpt of 25–24,000 characters or an agent export.",
        );
      const proposal = await extract(raw.prose);
      result = { ...normalize(proposal), method: "DeepSeek" };
    } else result = { ...normalize(raw), method: "Structured data" };
    if (result.links.length === 0)
      issue =
        "No parent links identified. Check the source or submit the connections individually.";
  } catch (err) {
    issue =
      err instanceof ImportProblem
        ? err.message
        : "Unable to process this source. Try a public tree link or paste a structured agent export.";
  }
  await db.query(
    "UPDATE imports SET status=$3,result=$4,issue=$5,source='',finished_at=now(),lease=NULL,lease_until=NULL WHERE id=$1 AND lease=$2",
    [
      job.id,
      lease,
      result ? "ready" : "failed",
      result ? JSON.stringify(result) : null,
      issue,
    ],
  );
  return true;
}
