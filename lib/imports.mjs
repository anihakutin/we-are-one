import { Invalid, packet, submit } from "./pilot.mjs";
import { attachCatalog } from "./catalog.mjs";
import { verifyCatalog } from "./verify.mjs";
import { z } from "zod";
import { validateLink, fetchTree, ImportProblem } from "./link.mjs";
import { structured, normalize } from "./extract.mjs";

const submission = z
  .object({
    mode: z.enum(["agent", "link"]),
    source: z.string().trim().min(8).max(180000),
    consent: z.literal(true),
    ai: z.boolean(),
    autoSubmit: z.boolean().default(false),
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
    "INSERT INTO imports(id,owner_id,mode,source,ai_allowed,auto_submit) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id",
    [job.id, user, job.mode, job.source, job.ai, job.autoSubmit],
  );
  if (!inserted.rows.length) throw new ImportProblem("Import already queued.");
  return { id: job.id };
}
export async function inbox(db, user) {
  return (
    await db.query(
      `SELECT i.id,i.status,i.mode,i.created_at,i.issue,i.ai_allowed,i.result->>'method' AS method,i.result->'catalog'->'progress' AS checks,i.result->'catalog'->'summary' AS assessment,
 jsonb_array_length(i.result->'people') AS people,jsonb_array_length(i.result->'links') AS links,
 stats.*
 FROM (SELECT * FROM imports WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 50) i
 CROSS JOIN LATERAL (
  SELECT count(*)::int AS submitted,
  count(*) FILTER(WHERE p.status='pending')::int AS pending,
  count(*) FILTER(WHERE p.status='held')::int AS held,
  count(*) FILTER(WHERE p.status='archived')::int AS archived,
  count(*) FILTER(WHERE p.status='approved')::int AS approved
  FROM import_submissions s JOIN packets p ON p.id=s.packet
  WHERE s.import_id=i.id AND p.owner_id=$1 AND p.status<>'deleted'
 ) stats ORDER BY i.created_at DESC`,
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
  const { rows } = await db.query(
    "SELECT s.position,p.id,p.status FROM import_submissions s JOIN packets p ON p.id=s.packet WHERE s.import_id=$1 AND p.owner_id=$2",
    [id, user],
  );
  for (const { position, id: packet, status } of rows) {
    const link = job.result.links[position];
    if (status === "deleted") {
      delete link.packet;
      delete link.reason;
    } else Object.assign(link, { packet, status });
  }
  return job.result;
}
export async function submitDraft(db, user, raw) {
  const { id, position, data } = z
    .object({
      id: z.uuid(),
      position: z.number().int().min(0).max(9999),
      data: packet,
    })
    .strict()
    .parse(raw);
  const job = await db.query(
    "SELECT id FROM imports WHERE id=$1 AND owner_id=$2 AND status='ready' AND jsonb_array_length(result->'links')>$3 FOR UPDATE",
    [id, user, position],
  );
  if (!job.rows.length) throw new ImportProblem("Connection unavailable.");
  const { id: packetId } = await submit(db, user, data);
  const saved = await db.query(
    `INSERT INTO import_submissions(import_id,position,packet) VALUES($1,$2,$3)
  ON CONFLICT (import_id,position) DO UPDATE SET packet=EXCLUDED.packet
  WHERE import_submissions.packet=EXCLUDED.packet OR EXISTS(SELECT 1 FROM packets WHERE id=import_submissions.packet AND status='deleted') RETURNING packet`,
    [id, position, packetId],
  );
  if (!saved.rows.length)
    throw new ImportProblem("Already sent. Check My submissions.");
  return { id: packetId };
}
export async function processOne(
  db,
  extract,
  fetcher = fetchTree,
  onlyId = null,
  recordFetcher,
) {
  const lease = crypto.randomUUID();
  const {
    rows: [job],
  } = await db.query(
    `UPDATE imports SET status='running',lease=$1,lease_until=now()+interval '3 minutes',attempts=attempts+1
 WHERE id=(SELECT id FROM imports WHERE (status='queued' OR (status='running' AND lease_until<now()))
 AND ($2::uuid IS NULL OR id=$2) ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
 RETURNING id,owner_id,source,mode,ai_allowed,attempts,auto_submit AS authorized,result AS checkpoint`,
    [lease, onlyId],
  );
  if (!job) return false;
  let complete = true;
  let result = null,
    issue = null;
  try {
    if (job.attempts > 3)
      throw new ImportProblem("Processing timed out. Try a smaller tree.");
    if (job.checkpoint?.catalog) result = job.checkpoint;
    else {
      const input =
        job.mode === "link" ? await fetcher(job.source) : job.source;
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
      } else {
        result = { ...normalize(raw), method: "Structured data" };
        attachCatalog(
          result,
          raw,
          job.mode === "link" ? job.source : undefined,
        );
      }
    }
    complete = await verifyCatalog(result, recordFetcher);
    if (Buffer.byteLength(JSON.stringify(result)) > 3900000)
      throw new ImportProblem(
        "This draft is too large. Import smaller branches.",
      );
    if (result.links.length === 0)
      issue =
        "No parent links identified. Check the source or submit the connections individually.";
  } catch (err) {
    result = null;
    complete = true;
    issue =
      err instanceof ImportProblem
        ? err.message
        : "Unable to process this source. Try a public tree link or paste a structured agent export.";
  }
  async function finish(tx) {
    const locked = await tx.query(
      "SELECT id FROM imports WHERE id=$1 AND lease=$2 FOR UPDATE",
      [job.id, lease],
    );
    if (!locked.rows.length) return;
    if (!complete) {
      await tx.query(
        "UPDATE imports SET status='queued',result=$3,source='',attempts=0,lease=NULL,lease_until=NULL WHERE id=$1 AND lease=$2",
        [job.id, lease, JSON.stringify(result)],
      );
      return;
    }
    if (result) {
      result.autoSubmit = job.authorized === true;
      result.submitted = 0;
      if (result.autoSubmit && result.method === "Structured data") {
        await routeDocumented(tx, job.owner_id, result);
        const sent = result.links.flatMap((link, position) =>
          link.packet ? [{ position, packet: link.packet }] : [],
        );
        if (sent.length)
          await tx.query(
            "INSERT INTO import_submissions SELECT $1,position,packet FROM jsonb_to_recordset($2::jsonb) AS s(position int,packet uuid)",
            [job.id, JSON.stringify(sent)],
          );
      }
    }
    await tx.query(
      "UPDATE imports SET status=$3,result=$4,issue=$5,source='',finished_at=now(),lease=NULL,lease_until=NULL WHERE id=$1 AND lease=$2",
      [
        job.id,
        lease,
        result ? "ready" : "failed",
        result ? JSON.stringify(result) : null,
        issue,
      ],
    );
  }
  if (db.transaction) await db.transaction(finish);
  else {
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await finish(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  return true;
}

// A complete packet can enter independent review. No import can approve a link.
async function routeDocumented(db, owner, tree) {
  const identity = ({ name, born, place }) => ({ name, born, place });
  const fold = (s) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [owner]);
  for (const link of tree.links) {
    if (!link.documents) continue;
    if (link.assessment && !link.assessment.ready) {
      link.reason = "The linked sources still need manual verification.";
      continue;
    }
    const parent = identity(tree.people[link.parent]),
      child = identity(tree.people[link.child]);
    if (tree.people[link.parent].living || tree.people[link.child].living) {
      link.reason = "Check living status before sharing.";
      continue;
    }
    const candidate = packet.safeParse({
      ...link.documents,
      parent,
      child,
      id: crypto.randomUUID(),
      publish: true,
      deceased: true,
    });
    if (!candidate.success) {
      link.reason = candidate.error.issues[0].path.length
        ? "Check birth years and birthplaces."
        : candidate.error.issues[0].message;
      continue;
    }
    const names = [fold(parent.name), fold(child.name)];
    if (
      names[0] === names[1] ||
      !candidate.data.sources.every((s) =>
        names.every(
          (n) => n && (" " + fold(s.excerpt) + " ").includes(" " + n + " "),
        ),
      )
    ) {
      link.reason = "Check both identities in each record passage.";
      continue;
    }
    const duplicate = await db.query(
      "SELECT id FROM packets WHERE owner_id=$1 AND (data - 'id')=($2::jsonb - 'id') LIMIT 1",
      [owner, JSON.stringify(candidate.data)],
    );
    if (duplicate.rows.length) {
      link.packet = duplicate.rows[0].id;
      link.reason = "Already submitted.";
      continue;
    }
    try {
      link.packet = (await submit(db, owner, candidate.data)).id;
      tree.submitted++;
    } catch (e) {
      if (!(e instanceof Invalid)) throw e;
      link.reason = e.message;
      break;
    }
  }
}
