import { readRecord } from "./record-reader.mjs";
import { documentation } from "./pilot.mjs";

const fold = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const contains = (hay, needle) =>
  needle && (" " + hay + " ").includes(" " + needle + " ");
const disputed =
  /\b(?:no evidence|not|never|possibly|possible|might|maybe|uncertain|alleged|disputed|conflict|unconfirmed|unverified|probably|stepfather|stepmother|adopted|adoptive)\b/i;
const death = /\b(?:died|buried|deceased|death of|burial of|passed away)\b/i;
const clue = /\b(?:father|mother|parent|son|daughter|child|born to)\b/i;
const clip = (s, n) => s.slice(0, n);
function identity(p, text) {
  return !!(
    p.born &&
    p.place &&
    contains(text, String(p.born)) &&
    contains(text, fold(p.place))
  );
}
function relation(p, c, t) {
  return (
    ["father", "mother", "parent"].some(
      (role) =>
        contains(t, p + " " + role + " of " + c) ||
        contains(t, p + " is the " + role + " of " + c) ||
        contains(t, c + " " + role + " " + p),
    ) ||
    ["son", "daughter", "child"].some(
      (role) =>
        contains(t, c + " " + role + " of " + p) ||
        contains(t, c + " is the " + role + " of " + p),
    ) ||
    contains(t, c + " was born to " + p) ||
    contains(t, c + " born to " + p)
  );
}
function deathQuote(person, text) {
  const n = fold(person.name);
  if (!identity(person, text) || !death.test(text) || disputed.test(text))
    return false;
  return (
    ["died", "passed away", "was buried", "deceased"].some((w) =>
      contains(text, n + " " + w),
    ) || ["death of", "burial of"].some((w) => contains(text, w + " " + n))
  );
}
function sentences(pages) {
  const rows = [];
  for (const [i, page] of pages.entries()) {
    for (const line of page.split(/(?<=[.!?])\s+/u)) {
      if (line.length > 990 || (!clue.test(line) && !death.test(line)))
        continue;
      rows.push({ text: fold(line), excerpt: line, page: i + 1 });
      if (rows.length >= 1200) return rows;
    }
  }
  return rows;
}
const refs = (p) => p.sourceIds || [];
function matcher(tree) {
  const names = tree.people.map((p) => fold(p.name));
  const namesSeen = new Set(),
    ambiguous = new Set();
  for (const name of names) {
    if (namesSeen.has(name)) ambiguous.add(name);
    namesSeen.add(name);
  }
  const linksBySource = new Map();
  for (const l of tree.links) {
    const ids = new Set([
      ...refs(tree.people[l.parent]),
      ...refs(tree.people[l.child]),
      ...refs(l),
    ]);
    for (const id of ids) {
      if (!linksBySource.has(id)) linksBySource.set(id, []);
      linksBySource.get(id).push(l);
    }
  }
  return (sources, pages) => {
    const rows = sentences(pages);
    for (const s of sources) {
      const links = linksBySource.get(s.id) || [];
      if (!links.length) {
        // A mention in an uncited document is only a private lead.
        const namesInText = names
          .map((n, i) =>
            n.length > 4 &&
            !ambiguous.has(n) &&
            rows.some((r) => contains(r.text, n))
              ? String(i)
              : null,
          )
          .filter(Boolean);
        if (namesInText.length) s.mentions = namesInText.slice(0, 20);
        continue;
      }
      const byPerson = new Map();
      for (const l of links) {
        const parent = tree.people[l.parent],
          child = tree.people[l.child],
          p = names[l.parent],
          c = names[l.child];
        if (!p || !c || p === c) continue;
        for (const who of [parent, child]) {
          if (!byPerson.has(who.id))
            byPerson.set(
              who.id,
              rows.filter((r) => contains(r.text, names[who.id])),
            );
          const hits = byPerson.get(who.id);
          if (hits.length) s.nameMatch = true;
          if (
            !who.deathRecord &&
            !/^(family|lead|pending|archive guide)$/i.test(s.status) &&
            !ambiguous.has(names[who.id]) &&
            refs(who).includes(s.id)
          ) {
            const row = hits.find((r) => deathQuote(who, r.text));
            if (row)
              who.deathRecord = {
                source: s.id,
                page: row.page,
                excerpt: row.excerpt,
              };
          }
        }
        for (const row of byPerson.get(child.id)) {
          const t = row.text;
          if (!contains(t, p) || !clue.test(t)) continue;
          const reversed = relation(c, p, t);
          if (disputed.test(t) || reversed) {
            l.conflict = true;
            continue;
          }
          if (!relation(p, c, t)) continue;
          const anchored =
            identity(parent, t) &&
            identity(child, t) &&
            !ambiguous.has(p) &&
            !ambiguous.has(c) &&
            !contains(p, c) &&
            !contains(c, p);
          const root =
            s.root && contains(t, fold(s.root))
              ? s.root
              : row.excerpt.match(
                  /\b(?:record|entry|certificate|act)\s+(?:no\.?\s*|#)?([a-z-]*\d[a-z0-9-]{2,38})\b/i,
                )?.[1];
          const hits = (l.hits ??= []);
          if (hits.length < 6 && !hits.some((h) => h.source === s.id))
            hits.push({
              source: s.id,
              excerpt: row.excerpt,
              page: row.page,
              anchored,
              root: root || "",
            });
        }
      }
    }
  };
}
function summarize(tree) {
  const sources = new Map(tree.catalog.sources.map((s) => [s.id, s]));
  const cite = (s, h) =>
    clip(s.name + " · " + s.url + " · page " + h.page, 600);
  function deathEvidence(p) {
    const h = p.deathRecord;
    return h
      ? clip(cite(sources.get(h.source), h) + " — " + h.excerpt, 2000)
      : "";
  }
  let ready = 0,
    matched = 0,
    conflicts = 0;
  for (const l of tree.links) {
    const p = tree.people[l.parent],
      c = tree.people[l.child];
    const references = new Set([...refs(p), ...refs(c), ...refs(l)]);
    if (!references.size) continue;
    const accepted = [],
      used = new Set();
    for (const h of l.hits || []) {
      const s = sources.get(h.source);
      if (
        !h.anchored ||
        !h.root ||
        !fold(h.root) ||
        /^(family|lead|pending|archive guide)$/i.test(s.status)
      )
        continue;
      const keys = [
        "root:" + fold(h.root),
        "text:" + fold(h.excerpt),
        "url:" + s.finalURL,
        "hash:" + s.hash,
      ];
      if (keys.some((k) => used.has(k))) continue;
      keys.forEach((k) => used.add(k));
      accepted.push({ root: h.root, citation: cite(s, h), excerpt: h.excerpt });
      if (accepted.length === 2) break;
    }
    if (l.hits?.length) matched++;

    const deaths = { parent: deathEvidence(p), child: deathEvidence(c) };
    const missing = [];
    if (
      [p, c].some(
        (person) =>
          person.living || /\b(?:living|alive)\b/i.test(person.note || ""),
      )
    )
      l.conflict = true;
    if (l.otherKind || (l.documents && l.documents.kind !== "recorded parent"))
      missing.push("Check the specified relationship type");
    if (l.conflict) conflicts++;
    if (l.conflict) missing.push("Resolve conflicting or uncertain parentage");
    if (
      !p.born ||
      !p.place ||
      !c.born ||
      !c.place ||
      c.born > new Date().getFullYear()
    )
      missing.push("Complete birth years and places");
    if (accepted.length < 2)
      missing.push(
        "Check " +
          (2 - accepted.length) +
          " more original record" +
          (accepted.length ? "" : "s") +
          " for this relationship",
      );
    if (!deaths.parent || !deaths.child)
      missing.push(
        "Document death for " +
          (!deaths.parent && !deaths.child
            ? "both people"
            : !deaths.parent
              ? "the parent"
              : "the child"),
      );
    l.assessment = { supported: accepted.length, missing };
    if (missing.length) continue;
    const packet = documentation.safeParse({
      kind: "recorded parent",
      sources: accepted,
      deathEvidence: deaths,
      research:
        "The linked texts each state the parent–child relationship and include both names, birth years and places. Two distinct record locators and death passages were found. Check the originals for independence, informants, competing identities and conflicts before approval.",
    });
    if (packet.success) {
      l.documents = packet.data;
      l.assessment.ready = true;
      ready++;
    } else missing.push("Check record locators and citations");
  }
  tree.catalog.summary = { ready, matched, conflicts };
}

// One download per URL per import. Each batch is checkpointed by the import lease.
export async function verifyCatalog(
  tree,
  fetcher,
  { limit = 32, ms = 35000 } = {},
) {
  const catalog = tree.catalog;
  if (!catalog) return true;
  const groups = new Map();
  for (const s of catalog.sources) {
    if (s.check !== "pending") continue;
    if (!groups.has(s.url)) groups.set(s.url, []);
    groups.get(s.url).push(s);
  }
  const match = matcher(tree),
    pending = [...groups.entries()].slice(0, limit),
    busy = new Set();
  const stop = Date.now() + ms;
  async function worker() {
    while (pending.length && Date.now() < stop) {
      const index = pending.findIndex(
        ([url]) => !busy.has(new URL(url).hostname),
      );
      if (index < 0) return;
      const [url, sources] = pending.splice(index, 1)[0];
      const host = new URL(url).hostname;
      busy.add(host);
      const { pages, ...meta } = await readRecord(url, fetcher);
      for (const source of sources) Object.assign(source, meta);
      if (pages) match(sources, pages);
      busy.delete(host);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  const count = (check) => catalog.sources.filter((s) => check(s.check)).length;
  catalog.progress = {
    total: catalog.sources.length,
    pending: count((c) => c === "pending"),
    read: count((c) => c === "read" || c === "partial"),
  };
  if (catalog.progress.pending) return false;
  summarize(tree);
  return true;
}
