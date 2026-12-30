import { validateLink, ImportProblem } from "./link.mjs";

const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const text = (v, n = 150) =>
  typeof v === "string" || typeof v === "number"
    ? String(v).trim().slice(0, n)
    : "";
export function recordURL(input, base) {
  if (
    typeof input !== "string" ||
    !input.trim() ||
    input.length > 2048 ||
    input.startsWith("#")
  )
    return "";
  try {
    const url = validateLink(new URL(input, base));
    url.hash = "";
    if (
      [...url.searchParams.keys()].some((k) =>
        /token|password|secret|signature|api[_-]?key/i.test(k),
      )
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}

// All source and fact references remain local to this private import.
export function attachCatalog(tree, raw, base) {
  const sources = [],
    facts = [],
    byId = new Map(),
    people = new Map(raw.people.map((p, i) => [text(p.id), tree.people[i]]));
  function add(source, id) {
    if (sources.length >= 1000)
      throw new ImportProblem(
        "Split the tree into branches with up to 1,000 sources each.",
      );
    if (byId.has(id))
      throw new ImportProblem(
        "Duplicate source ID. Use unique source identifiers.",
      );
    const address =
      source.url ||
      source.href ||
      source.citation?.match?.(/https:\/\/[^\s]+/i)?.[0];
    const url = recordURL(address, base);
    const s = {
      id,
      name: text(source.name || source.title || source.citation, 600) || id,
      note: text(source.note || source.excerpt, 2400),
      status: text(source.status),
      root: text(source.root || source.recordId),
      url,
      locator: url ? new URL(address, base).href : "",
      check: url ? "pending" : address ? "unsafe" : "offline",
    };
    byId.set(id, s);
    sources.push(s);
    return id;
  }
  for (const s of list(raw.sources)) {
    const id = text(s?.id);
    if (id) add(s, id);
  }
  function refs(item) {
    const ids = new Set();
    for (const entry of [
      ...list(item?.source),
      ...list(item?.sources),
      ...list(item?.sourceIds),
    ]) {
      if (!entry) continue;
      const id = text(entry.id ?? entry);
      if (byId.has(id)) ids.add(id);
      else if (
        entry.url ||
        entry.href ||
        entry.citation?.match?.(/https:\/\//i) ||
        id.startsWith("https://")
      ) {
        ids.add(
          add(
            typeof entry === "string" ? { url: entry } : entry,
            id && !id.startsWith("https://") ? id : "@url-" + sources.length,
          ),
        );
      }
    }
    return [...ids];
  }
  for (const [i, rawPerson] of raw.people.entries()) {
    const person = tree.people[i];
    const ids = refs(rawPerson);
    if (ids.length) person.sourceIds = ids;
    if (rawPerson.note) person.note = text(rawPerson.note, 2000);
    if (
      rawPerson.living === true ||
      rawPerson.deceased === false ||
      rawPerson.living_status === "living"
    )
      person.living = true;
    if (rawPerson.alias) person.alias = text(rawPerson.alias, 300);
  }
  for (const f of list(raw.facts)) {
    if (!f) continue;
    if (facts.length >= 5000)
      throw new ImportProblem(
        "Split the tree into branches with up to 5,000 facts each.",
      );
    const person = people.get(text(f.person));
    const sourceIds = refs(f);
    facts.push({
      id: text(f.id),
      person: person?.id ?? null,
      date: text(f.date),
      note: text(f.note, 2000),
      sourceIds,
    });
    if (person)
      person.sourceIds = [
        ...new Set([...(person.sourceIds || []), ...sourceIds]),
      ];
  }
  const edges = new Map(tree.links.map((l) => [l.parent + "/" + l.child, l]));
  for (const e of list(raw.links)) {
    const link = edges.get(
      people.get(text(e?.parent))?.id + "/" + people.get(text(e?.child))?.id,
    );
    if (!link) continue;
    if (e.kind && e.kind !== "recorded parent") link.otherKind = true;
    const ids = refs(e);
    if (ids.length) link.sourceIds = ids;
  }
  if (!sources.length && !facts.length) return;
  if (JSON.stringify({ sources, facts }).length > 1500000)
    throw new ImportProblem("Split the source list into smaller branches.");
  tree.catalog = { sources, facts };
  const addresses = new Set();
  for (const s of sources) {
    if (!s.url) continue;
    if (addresses.size >= 200 && !addresses.has(s.url)) s.check = "limit";
    else addresses.add(s.url);
  }
}
