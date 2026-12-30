import { z } from "zod";
import { AccessDenied } from "./access.mjs";

const queues = {
  eligible:
    "p.status='pending' AND NOT EXISTS(SELECT 1 FROM votes WHERE packet=p.id AND reviewer=$1)",
  second:
    "p.status='pending' AND EXISTS(SELECT 1 FROM votes WHERE packet=p.id AND verdict='approve')",
  held: "p.status='held'",
  approved: "p.status='approved'",
  archived: "p.status='archived'",
};
export async function reviewPage(db, user, access, raw) {
  if (!access.reviewer) throw new AccessDenied("Reviewer access required.");
  const { queue, page } = z
    .object({
      queue: z.enum(Object.keys(queues)),
      page: z.number().int().min(0).max(1000000),
    })
    .parse(raw);
  const { rows } = await db.query(
    `SELECT p.id,p.status,
 CASE WHEN p.status='pending' AND NOT EXISTS (SELECT 1 FROM votes WHERE packet=p.id AND reviewer=$1)
 THEN p.data ELSE jsonb_build_object('parent',jsonb_build_object('name',p.data->'parent'->>'name'),'child',jsonb_build_object('name',p.data->'child'->>'name')) END AS data,
 (SELECT count(*)::int FROM votes WHERE packet=p.id AND verdict='approve') AS approvals
 FROM packets p WHERE p.owner_id<>$1 AND p.data @> '{"publish":true,"deceased":true}' AND NOT(p.data ? 'synthetic')
 AND ${queues[queue]} ORDER BY p.created_at ${queue === "eligible" ? "ASC" : "DESC"},p.id LIMIT 21 OFFSET $2`,
    [user, page * 20],
  );
  return { items: rows.slice(0, 20), more: rows.length > 20 };
}
export async function overview(db, user, access) {
  if (!access.admin) throw new AccessDenied("Administrator access required.");
  const {
    rows: [counts],
  } = await db.query(
    `SELECT
 (SELECT count(*) FROM staff) AS staff,
 (SELECT count(*) FROM published_people) AS people,
 (SELECT count(*) FROM published_links) AS links,
 (SELECT count(*) FROM (SELECT owner_id FROM imports UNION SELECT owner_id FROM packets WHERE NOT(data ? 'synthetic') AND status<>'deleted') contributors) AS contributors,
 (SELECT count(*) FROM packets WHERE status='pending' AND data->>'publish'='true' AND NOT(data ? 'synthetic')) AS pending,
 (SELECT count(*) FROM packets p WHERE status='pending' AND owner_id<>$1 AND data->>'publish'='true' AND NOT(data ? 'synthetic') AND NOT EXISTS(SELECT 1 FROM votes WHERE packet=p.id AND reviewer=$1)) AS eligible,
 (SELECT count(*) FROM imports WHERE status IN ('running','queued')) AS processing,
 (SELECT count(*) FROM imports WHERE status='failed' AND created_at>now()-interval '1 day') AS failed`,
    [user],
  );
  const { rows: history } = await db.query(`SELECT * FROM (
 SELECT packet,action,created_at FROM moderation_events
 UNION ALL SELECT packet,verdict AS action,created_at FROM votes
 ) log ORDER BY created_at DESC LIMIT 20`);
  const { rows: jobs } = await db.query(
    "SELECT mode,status,created_at,attempts FROM imports ORDER BY created_at DESC LIMIT 10",
  );
  return { counts, history, jobs };
}
