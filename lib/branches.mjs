import { z } from "zod";

// Only read public projections. Expand at most two parent positions per
// generation. Keep every immediate parent reachable in the profile panel.
export async function neighborhood(db, raw) {
  const id = z.uuid().parse(raw);
  const { rows } = await db.query(
    `
 WITH RECURSIVE lineage(id,depth) AS (
 SELECT id,0 FROM published_people WHERE id=$1
 UNION
 SELECT parent.id,t.depth+1 FROM lineage t
 CROSS JOIN LATERAL (
 SELECT DISTINCT l.parent AS id FROM published_links l
 WHERE l.child=t.id ORDER BY l.parent LIMIT 2
 ) parent WHERE t.depth<5
 ), parents AS (
 SELECT DISTINCT parent FROM published_links WHERE child=$1 ORDER BY parent LIMIT 25
 ), edges AS (
 SELECT l.parent,l.child,l.kind FROM (SELECT DISTINCT id FROM lineage WHERE depth<5) t
 CROSS JOIN LATERAL (SELECT parent,child,kind FROM published_links WHERE child=t.id ORDER BY parent,kind LIMIT 25) l
 UNION
 (SELECT parent,child,kind FROM published_links WHERE parent=$1 ORDER BY child LIMIT 50)
 UNION
 (SELECT parent,child,kind FROM published_links WHERE parent IN (SELECT parent FROM parents) AND child<>$1 ORDER BY child LIMIT 100)
 ), ids AS (SELECT id FROM lineage UNION SELECT parent FROM edges UNION SELECT child FROM edges)
 SELECT p.id,p.name,p.place,p.born,COALESCE(json_agg(json_build_object('id',e.parent,'kind',e.kind) ORDER BY e.parent,e.kind) FILTER (WHERE e.parent IS NOT NULL),'[]') AS parents
 FROM ids JOIN published_people p ON p.id=ids.id LEFT JOIN edges e ON e.child=p.id
 GROUP BY p.id,p.name,p.place,p.born`,
    [id],
  );
  return rows;
}
