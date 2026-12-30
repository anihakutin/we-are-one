import { documentation } from "./pilot.mjs";
import { parse as parseHTML } from "parse5";
import { parse } from "acorn";
import { readGedcom } from "./gedcom.mjs";
import { ImportProblem } from "./link.mjs";

const key = (p) => p.key?.name ?? p.key?.value;
function literal(node, depth = 0) {
  if (!node || depth > 6) return;
  if (node.type === "Literal") return node.value;
  if (node.type === "ArrayExpression")
    return node.elements.map((x) => literal(x, depth + 1));
  if (node.type === "ObjectExpression")
    return Object.fromEntries(
      node.properties
        .filter((p) => p.type === "Property" && !p.computed)
        .map((p) => [key(p), literal(p.value, depth + 1)]),
    );
}
// Read literal data only. Never execute submitted scripts or follow embedded URLs.
export function structured(text) {
  const str = text
    .trim()
    .replace(/^```(?:json|gedcom)?\s*/i, "")
    .replace(/\s*```$/, "");
  if (/^0\s+(@[^@]+@\s+INDI|HEAD)/.test(str)) {
    try {
      return readGedcom(str);
    } catch {
      throw new ImportProblem(
        "Could not read that GEDCOM. Try a smaller UTF-8 branch.",
      );
    }
  }
  try {
    const obj = JSON.parse(str);
    if (Array.isArray(obj.people)) return obj;
  } catch {}
  if (!str.startsWith("<")) return { prose: str };
  // Walk the tree iteratively. Only visible body text may enter prose extraction.
  const pending = [parseHTML(str)];
  const ignore = new Set([
    "style",
    "svg",
    "iframe",
    "noscript",
    "nav",
    "footer",
    "template",
  ]);
  const textParts = [];
  let inBody = false;
  while (pending.length) {
    const node = pending.pop();
    if (ignore.has(node.tagName)) continue;
    if (node.tagName === "body") inBody = true;
    if (node.tagName !== "script") {
      if (inBody && node.nodeName === "#text") textParts.push(node.value);
      for (let i = (node.childNodes?.length || 0) - 1; i >= 0; i--)
        pending.push(node.childNodes[i]);
      continue;
    }
    const src = node.childNodes.map((part) => part.value).join("");
    if (!src?.includes("people")) continue;
    try {
      const obj = JSON.parse(src);
      if (Array.isArray(obj.people)) return obj;
    } catch {}
    try {
      for (const statement of parse(src, {
        ecmaVersion: "latest",
        sourceType: "module",
      }).body) {
        for (const decl of statement.declarations || [
          { init: statement.expression?.right },
        ]) {
          const props = decl.init?.properties;
          if (
            props?.some(
              (p) => key(p) === "people" && p.value?.type === "ArrayExpression",
            )
          )
            return literal(decl.init);
        }
      }
    } catch {}
  }
  return { prose: textParts.join(" ").replace(/\s+/g, " ").trim() };
}

const clean = (value, n = 150) =>
  ["number", "string"].includes(typeof value)
    ? String(value).trim().slice(0, n)
    : "";
const year = (v) => Number(clean(v).match(/\b\d{4}\b/)?.[0]) || null;
export function normalize(raw) {
  if (!Array.isArray(raw.people) || !raw.people.length)
    throw new ImportProblem(
      "No people found. Paste an agent export containing people and parent IDs.",
    );
  if (raw.people.length > 2500)
    throw new ImportProblem("Submit a smaller branch of up to 2,500 people.");
  const map = new Map(),
    people = [],
    pairs = [],
    links = [];
  let skipped = raw.warnings?.length || 0;
  for (const item of raw.people) {
    const id = clean(item?.id),
      name = clean(item?.name);
    if (!id || !name)
      throw new ImportProblem("Every person needs a name and a unique ID.");
    if (map.has(id))
      throw new ImportProblem(
        "Duplicate person ID. Use a unique ID for each person.",
      );
    const birth = clean(item.born ?? item.birth ?? item.birthYear, 60);
    const p = {
      id: String(people.length),
      name,
      born: year(birth),
      birth,
      place: clean(item.place ?? item.birthPlace),
      source: clean(item.source, 600),
      parents: [],
    };
    map.set(id, p);
    people.push(p);
    for (const parent of Array.isArray(item.parents) ? item.parents : [])
      pairs.push([clean(parent?.id ?? parent), id]);
  }
  const evidence = new Map();
  for (const edge of Array.isArray(raw.links) ? raw.links : []) {
    const pair = [clean(edge?.parent), clean(edge?.child)];
    pairs.push(pair);
    const key = JSON.stringify(pair);
    evidence.set(key, evidence.has(key) ? null : edge);
  }
  if (pairs.length > 10000)
    throw new ImportProblem(
      "Too many connections. Split the tree into branches.",
    );
  for (const [a, b] of pairs) {
    if (!a) continue;
    const parent = map.get(a),
      child = map.get(b);
    if (!parent || !child || child === parent || child.parents.length >= 10) {
      skipped++;
      continue;
    }
    if (child.parents.some((x) => x.id === parent.id)) continue;
    if (parent.born && child.born && parent.born >= child.born) {
      skipped++;
      continue;
    }
    const pending = [parent],
      seen = new Set();
    while (pending.length) {
      const next = pending.pop();
      if (seen.has(next)) continue;
      seen.add(next);
      for (const prev of next.parents) pending.push(people[prev.id]);
    }
    if (seen.has(child)) {
      skipped++;
      continue;
    }
    child.parents.push({ id: parent.id, kind: "proposed parent" });
    const link = { parent: parent.id, child: child.id };
    links.push(link);
    const edge = evidence.get(JSON.stringify([a, b]));
    if (!edge?.sources) continue;
    // Only accept the allowed documentary fields. Never import permissions or public IDs.
    const docs = documentation.safeParse(edge);
    if (docs.success) link.documents = docs.data;
  }
  return { people, links, skipped };
}
