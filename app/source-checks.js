"use client";
import { useState } from "react";
import { ExternalLink, BookOpen } from "lucide-react";

const outcomes = {
  read: "Text retrieved",
  partial: "Partial text retrieved",
  unsafe: "Link excluded by safety checks",
  offline: "No public link",
  scan: "No usable text · inspect manually",
  unsupported: "File type requires manual review",
  blocked: "Access restricted",
  unavailable: "Could not retrieve",
  limit: "Beyond download limit",
  pending: "Waiting for check",
};
function Citation({ source: s }) {
  return (
    <article className="citation">
      <b>
        {s.id} · {s.name}
      </b>
      <div className="resultLabels">
        <span className={"badge " + (s.check === "read" ? "ready" : "")}>
          {outcomes[s.check]}
        </span>
        {s.status && <small>Submitter’s label · {s.status}</small>}
      </div>
      {s.note && <p>{s.note}</p>}
      {s.url && (
        <a
          className="textLink"
          href={s.locator || s.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          Inspect source <ExternalLink size={14} />
        </a>
      )}
      {s.checkedAt && (
        <small>Checked {new Date(s.checkedAt).toLocaleDateString()}</small>
      )}
    </article>
  );
}

export function Catalog({ catalog }) {
  const [q, find] = useState(""),
    [limit, more] = useState(20);
  const { sources, facts, progress, summary } = catalog;
  const matches = sources.filter((s) =>
    [s.id, s.name, s.note, s.status, outcomes[s.check]]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  const unmatched = facts.filter((f) => f.person === null);
  return (
    <div className="sourcePanel">
      <h3>
        <BookOpen /> Source checks
      </h3>
      <div className="progressCounts">
        <span>
          <b>{sources.length}</b>Sources
        </span>
        <span>
          <b>{facts.length}</b>Facts
        </span>
        <span>
          <b>{progress.read}</b>With readable text
        </span>
        <span>
          <b>{summary.ready}</b>Links passing checks
        </span>
      </div>
      <p>
        Matched explicit parentage wording for {summary.matched} proposed links.
        Scans, other languages and spelling variants may need manual review.
        Source labels come from the original tree. Checking a page does not
        establish that its records prove a relationship.
      </p>
      <p>
        {sources.filter((s) => s.check === "scan").length} without readable text
        · {sources.filter((s) => s.check === "offline").length} without a public
        link ·{" "}
        {
          sources.filter((s) =>
            [
              "unavailable",
              "blocked",
              "unsupported",
              "unsafe",
              "limit",
            ].includes(s.check),
          ).length
        }{" "}
        unavailable or skipped
      </p>
      <details>
        <summary>Browse all sources</summary>
        <input
          type="search"
          aria-label="Find a source"
          placeholder="Title, source ID, note or status…"
          value={q}
          onChange={(e) => {
            find(e.target.value);
            more(20);
          }}
        />
        {!matches.length && <p>No matching sources.</p>}
        {matches.slice(0, limit).map((s) => (
          <Citation key={s.id} source={s} />
        ))}
        {matches.length > limit && (
          <button className="outline" onClick={() => more(limit + 20)}>
            More sources
          </button>
        )}
      </details>
      {!!unmatched.length && (
        <details>
          <summary>Unassigned facts ({unmatched.length})</summary>
          {unmatched.map((f, i) => (
            <p key={i}>
              {f.date} {f.note} · {f.sourceIds.join(", ")}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

export function sourceChoices(catalog, people, link) {
  const ids = new Set([
    ...people.flatMap((p) => p.sourceIds || []),
    ...(link.sourceIds || []),
  ]);
  const related = (s) => people.some((p) => s.mentions?.includes(p.id));
  return catalog.sources.filter((s) => ids.has(s.id) || related(s));
}
export function ConnectionChecks({ catalog, people, link }) {
  const ids = new Set([
    ...people.flatMap((p) => p.sourceIds || []),
    ...(link.sourceIds || []),
  ]);
  const sources = sourceChoices(catalog, people, link);
  const facts = catalog.facts.filter((f) =>
    people.some((p) => p.id === f.person),
  );
  return (
    <div className="checks">
      {link.assessment && (
        <>
          <b>
            {link.assessment.ready
              ? "Record checks passed · confirm before sharing"
              : link.assessment.supported + " of 2 record checks passed"}
          </b>
          <ul>
            {link.assessment.missing.map((m) => (
              <li key={m}>
                {m === "Resolve conflicting or uncertain parentage"
                  ? "Check living status, conflicting statements and uncertain parentage"
                  : m}
              </li>
            ))}
          </ul>
        </>
      )}
      {link.hits?.map((h) => (
        <blockquote key={h.source}>
          {h.excerpt}
          <br />
          <small>
            {h.source} · page {h.page} ·{" "}
            {h.anchored ? "Birth details found" : "Check identities"}
          </small>
        </blockquote>
      ))}
      <details>
        <summary>
          Sources and facts ({sources.length} sources · {facts.length} facts)
        </summary>
        {people.map((p) => (
          <div key={p.id}>
            <b>{p.name}</b>
            {p.note && <p>{p.note}</p>}
            {facts
              .filter((f) => f.person === p.id)
              .map((f, i) => (
                <p key={i}>
                  {f.date} {f.note} · {f.sourceIds.join(", ")}
                </p>
              ))}
            {p.deathRecord && (
              <blockquote>
                {p.deathRecord.excerpt} · {p.deathRecord.source}
              </blockquote>
            )}
          </div>
        ))}
        {sources.map((s) => (
          <div key={s.id}>
            {!ids.has(s.id) && <small>Possible name match only</small>}
            <Citation source={s} />
          </div>
        ))}
      </details>
    </div>
  );
}
