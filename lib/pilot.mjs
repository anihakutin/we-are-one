import { z } from "zod";
const text = z.string().trim().min(2).max(150);
const person = z
  .object({
    name: text,
    born: z.number().int().min(1).max(new Date().getFullYear()),
    place: text,
    existing: z.uuid().optional(),
  })
  .strict();
const proof = z
  .object({
    root: text,
    citation: z.string().trim().min(10).max(600),
    excerpt: z.string().trim().min(10).max(1000),
  })
  .strict();
const note = z.string().trim().min(30).max(2000);
export const documentation = z.object({
  kind: z.enum(["recorded parent", "adoptive parent", "biological parent"]),
  sources: z.array(proof).length(2),
  research: note,
  deathEvidence: z.object({ parent: note, child: note }).strict(),
});
export const packet = z
  .object({
    id: z.uuid(),
    parent: person,
    child: person,
    ...documentation.shape,
    publish: z.literal(true),
    deceased: z.literal(true),
  })
  .strict()
  .refine((p) => p.parent.born < p.child.born, "Check the birth years")
  .refine(
    (p) => !p.parent.existing || p.parent.existing !== p.child.existing,
    "A person cannot be their own parent",
  )
  .refine(
    (p) =>
      ["root", "citation", "excerpt"].every(
        (k) => normalize(p.sources[0][k]) !== normalize(p.sources[1][k]),
      ),
    "Duplicate evidence. Provide independent original sources.",
  );
function normalize(s) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{Z}\s]/gu, "");
}
const decision = z
  .object({
    id: z.uuid(),
    verdict: z.enum(["approve", "hold"]),
    conclusion: note,
    checked: z.boolean(),
  })
  .strict()
  .refine(
    (d) => d.verdict === "hold" || d.checked,
    "Review the original evidence and both identities first",
  );
export class Invalid extends Error {}
function ensure(ok, msg) {
  if (!ok) throw new Invalid(msg);
}
export async function candidates(db, name, year) {
  return (
    await db.query(
      "SELECT id,name,born,place FROM published_people WHERE lower(name)=lower($1) AND born BETWEEN $2 AND $3 ORDER BY born,id LIMIT 12",
      [name, year - 2, year + 2],
    )
  ).rows;
}
export async function searchPeople(db, raw) {
  const { query, born } = z
    .object({
      query: z.string().trim().min(2).max(150),
      born: z.number().int().min(1).max(3000).nullable(),
    })
    .parse(raw);
  return (
    await db.query(
      `SELECT id,name,born,place FROM published_people
  WHERE to_tsvector('simple',name || ' ' || place) @@ plainto_tsquery('simple',$1)
  AND ($2::int IS NULL OR born BETWEEN $2-2 AND $2+2) ORDER BY name,born,id LIMIT 30`,
      [query, born],
    )
  ).rows;
}
export async function submit(db, actor, raw) {
  const p = packet.parse(raw);
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [actor]);
  const limit = await db.query(
    "SELECT 1 FROM packets WHERE owner_id=$1 AND created_at>now()-interval '1 day' AND id<>$2 OFFSET 49 LIMIT 1",
    [actor, p.id],
  );
  ensure(!limit.rows.length, "Daily limit of 50 submissions reached.");
  for (const who of [p.parent, p.child])
    if (who.existing) {
      const match = await db.query(
        "SELECT id FROM published_people WHERE id=$1 AND lower(name)=lower($2) AND born=$3 AND lower(place)=lower($4)",
        [who.existing, who.name, who.born, who.place],
      );
      ensure(match.rows.length, "Existing person details changed");
    }
  const inserted = await db.query(
    "INSERT INTO packets(id,owner_id,data) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id",
    [p.id, actor, JSON.stringify(p)],
  );
  if (!inserted.rows.length) {
    const retry = await db.query(
      "SELECT id FROM packets WHERE id=$1 AND owner_id=$2 AND data=$3::jsonb",
      [p.id, actor, JSON.stringify(p)],
    );
    ensure(retry.rows.length, "Packet ID already used");
  }
  return { id: p.id };
}
// Caller wraps the locked packet, vote and edge creation in one transaction.
export async function review(db, actor, reviewer, raw) {
  ensure(reviewer, "Reviewer access required");
  const d = decision.parse(raw);
  const {
    rows: [item],
  } = await db.query(
    "SELECT owner_id,data,status FROM packets WHERE id=$1 FOR UPDATE",
    [d.id],
  );
  ensure(
    item &&
      item.data.publish === true &&
      item.data.deceased === true &&
      item.owner_id !== actor &&
      item.status === "pending",
    "Unavailable for review",
  );
  const vote = await db.query(
    "INSERT INTO votes(packet,reviewer,verdict,conclusion) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING packet",
    [d.id, actor, d.verdict, d.conclusion],
  );
  ensure(vote.rows.length, "Already reviewed");
  let status = "held";
  if (d.verdict === "approve") {
    const votes = await db.query(
      "SELECT reviewer FROM votes WHERE packet=$1 AND verdict='approve'",
      [d.id],
    );
    if (votes.rows.length < 2) return { status: "pending" };
    const p = packet.parse(item.data);
    async function resolve(who) {
      if (who.existing) return who.existing;
      const id = crypto.randomUUID();
      await db.query(
        "INSERT INTO people(id,name,born,place,origin) VALUES($1,$2,$3,$4,$5)",
        [id, who.name, who.born, who.place, p.id],
      );
      return id;
    }
    // Immutable birth years strictly increase along every edge, excluding cycles.
    const parent = await resolve(p.parent),
      child = await resolve(p.child);
    await db.query(
      "INSERT INTO links(packet,parent,child,kind) VALUES($1,$2,$3,$4)",
      [p.id, parent, child, p.kind],
    );
    status = "approved";
  }
  await db.query("UPDATE packets SET status=$2 WHERE id=$1", [d.id, status]);
  return { status };
}
export async function moderate(db, actor, reviewer, raw) {
  ensure(reviewer, "Reviewer access required");
  const { id, action } = z
    .object({ id: z.uuid(), action: z.enum(["archive", "restore", "delete"]) })
    .strict()
    .parse(raw);
  const {
    rows: [item],
  } = await db.query(
    "SELECT status FROM packets WHERE id=$1 AND owner_id<>$2 AND data @> '{\"publish\":true,\"deceased\":true}' AND NOT (data ? 'synthetic') FOR UPDATE",
    [id, actor],
  );
  const valid =
    action === "restore"
      ? ["archived"]
      : action === "archive"
        ? ["pending"]
        : ["pending", "archived"];
  ensure(item && valid.includes(item.status), "Unavailable for moderation");
  const status = { archive: "archived", restore: "pending", delete: "deleted" }[
    action
  ];
  if (action === "delete") {
    await db.query("DELETE FROM votes WHERE packet=$1", [id]);
    await db.query(
      "UPDATE packets SET data='{}',status='deleted' WHERE id=$1",
      [id],
    );
  } else
    await db.query("UPDATE packets SET status=$2 WHERE id=$1", [id, status]);
  await db.query(
    "INSERT INTO moderation_events(packet,actor,action) VALUES($1,$2,$3)",
    [id, actor, action],
  );
  return { status };
}
export async function revise(db, actor, raw) {
  const { id, replacement } = z
    .object({ id: z.uuid(), replacement: packet })
    .strict()
    .parse(raw);
  const locked = await db.query(
    "SELECT id FROM packets WHERE id=$1 AND owner_id=$2 AND status='held' AND NOT (data ? 'synthetic') FOR UPDATE",
    [id, actor],
  );
  ensure(locked.rows.length, "Revision unavailable");
  const exists = await db.query("SELECT id FROM packets WHERE id=$1", [
    replacement.id,
  ]);
  ensure(!exists.rows.length, "Use a new submission for this revision");
  await submit(db, actor, replacement);
  await db.query("UPDATE packets SET status='revised' WHERE id=$1", [id]);
  await db.query(
    "INSERT INTO moderation_events(packet,actor,action,replacement) VALUES($1,$2,'revise',$3)",
    [id, actor, replacement.id],
  );
  await db.query("UPDATE import_submissions SET packet=$1 WHERE packet=$2", [
    replacement.id,
    id,
  ]);
  return { id: replacement.id };
}
export async function dashboard(db, actor, reviewer) {
  const mine = await db.query(
    "SELECT id,data,status,(SELECT json_agg(conclusion) FROM votes WHERE packet=packets.id AND verdict='hold') AS feedback FROM packets WHERE owner_id=$1 AND status<>'deleted' ORDER BY created_at DESC LIMIT 50",
    [actor],
  );
  const queue = reviewer
    ? (
        await db.query(
          "SELECT id,data FROM packets WHERE owner_id<>$1 AND status='pending' AND data->>'publish'='true' AND NOT (data ? 'synthetic') AND NOT EXISTS(SELECT 1 FROM votes WHERE packet=packets.id AND reviewer=$1) ORDER BY created_at LIMIT 20",
          [actor],
        )
      ).rows
    : [];
  const archived = reviewer
    ? (
        await db.query(
          "SELECT id,data->'parent'->>'name' AS parent,data->'child'->>'name' AS child FROM packets WHERE owner_id<>$1 AND status='archived' ORDER BY created_at DESC LIMIT 50",
          [actor],
        )
      ).rows
    : [];
  return { mine: mine.rows, queue, reviewer, archived };
}
export async function ancestors(db, id) {
  return (
    await db.query(
      `SELECT p.id,p.name,p.born,p.place,l.kind
FROM published_links l JOIN published_people p ON p.id=l.parent
WHERE l.child=$1 ORDER BY p.name LIMIT 25`,
      [z.uuid().parse(id)],
    )
  ).rows;
}
export async function latest(db) {
  return (
    await db.query(`SELECT c.id,c.name,c.born,c.place,l.kind,p.name AS parent
 FROM published_links l JOIN published_people c ON c.id=l.child JOIN published_people p ON p.id=l.parent
 ORDER BY l.created_at DESC LIMIT 10`)
  ).rows;
}
