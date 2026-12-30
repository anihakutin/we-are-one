"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bot,
  Link2,
  GitFork,
  Clock3,
  LockKeyhole,
} from "lucide-react";
import AgentButton from "./agent-button";
import { Catalog, ConnectionChecks } from "./source-checks";
import Chart from "./chart";

export function SubmitTree({ call }) {
  const router = useRouter();
  const [mode, choose] = useState("agent"),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function send(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    wait(true);
    fail("");
    try {
      const job = await call("enqueue", {
        id: crypto.randomUUID(),
        mode,
        source: form.get("source"),
        consent: form.has("consent"),
        ai: form.has("ai"),
        autoSubmit: form.has("autoSubmit"),
      });
      router.push("/dashboard?import=" + job.id);
    } catch (e) {
      wait(false);
      fail(e.message);
    }
  }
  return (
    <div className="pane">
      <div className="tabs">
        {["agent", "link"].map((x) => (
          <button
            key={x}
            aria-pressed={x === mode}
            disabled={busy}
            onClick={() => {
              choose(x);
              fail("");
            }}
          >
            {x === "agent" ? (
              <>
                <Bot />
                Use your agent
              </>
            ) : (
              <>
                <Link2 />
                Provide a link
              </>
            )}
          </button>
        ))}
      </div>
      <form key={mode} onSubmit={send}>
        {mode === "agent" ? (
          <>
            <p>
              Copy the prompt into your preferred AI chat. Ask for an export,
              then paste the JSON it returns below. You can also paste GEDCOM
              text.
            </p>
            <AgentButton />
            <label>
              Agent output
              <textarea
                name="source"
                rows={8}
                required
                minLength={8}
                maxLength={180000}
                placeholder="Paste your tree here…"
              />
            </label>
          </>
        ) : (
          <>
            <p>
              Use a publicly readable Family Folio page or a direct link to JSON
              or GEDCOM. Password-protected sites and pages that require running
              scripts cannot be read.
            </p>
            <label>
              Tree link
              <input
                type="url"
                required
                name="source"
                maxLength={2048}
                placeholder="https://…"
              />
            </label>
          </>
        )}
        <div className="note">
          <LockKeyhole />
          The full tree stays private. Only connections you authorize go to
          reviewers. We check up to 200 distinct public source links and keep
          the results in your private draft.
        </div>
        <label className="tick">
          <input type="checkbox" name="consent" required />I have permission to
          import this tree. I’ve removed private details about living people.
        </label>
        <label className="tick">
          <input type="checkbox" name="ai" />
          If there is no structured tree, send the readable text to DeepSeek via
          Vercel AI Gateway to extract proposed links. Use only for authorized
          records about deceased people.
        </label>
        <label className="tick">
          <input type="checkbox" name="autoSubmit" />
          <span>
            <b>Automatically send documented links for review.</b> I confirm
            both people on each submitted link are deceased. I authorize sharing
            their records with reviewers and publishing names, birth years,
            birthplaces and relationships to verified users after two
            independent approvals.
          </span>
        </label>
        <p>
          Automatic submission requires structured evidence with two distinct
          records naming both people, birth years and places, evidence of both
          deaths and a research summary. Reviewers verify the originals. AI text
          extraction creates private drafts only.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Queuing…" : "Submit tree for processing"}
          <ArrowRight />
        </button>
      </form>
    </div>
  );
}

function Draft({ tree, prepare, back }) {
  const [root, center] = useState(null),
    [q, search] = useState("");
  const [limit, expand] = useState(100);
  const [opened, open] = useState({});
  const [focus, focusOn] = useState("all");
  const hasBirths = (l) =>
    [l.parent, l.child].every(
      (id) => tree.people[id].born && tree.people[id].place,
    );

  const filtered = tree.links
    .map((l, position) => ({ ...l, position }))
    .filter((l) =>
      focus === "births"
        ? hasBirths(l)
        : focus === "passed"
          ? l.assessment?.ready
          : focus === "flagged"
            ? l.conflict
            : true,
    )
    .filter((l) =>
      [l.parent, l.child].some((id) =>
        tree.people[id].name.toLowerCase().includes(q.trim().toLowerCase()),
      ),
    );
  const first =
    tree.people.find(
      (p) => p.parents.length && !tree.links.some((l) => l.parent === p.id),
    ) || tree.people[0];
  return (
    <section className="pane">
      <button className="plain" onClick={back}>
        ← All imports
      </button>
      <h3>Private tree</h3>
      <p>
        {tree.people.length} people · {tree.links.length} proposed connections ·{" "}
        {tree.method}
      </p>
      {tree.catalog && <Catalog catalog={tree.catalog} />}
      {tree.skipped > 0 && (
        <p role="alert">
          {tree.skipped} inconsistent or unresolved references were skipped.
          Check the source before proceeding.
        </p>
      )}
      <button className="primary" onClick={() => center(first.id)}>
        <GitFork />
        View private tree
      </button>
      {root !== null && (
        <Chart
          privateTree={tree.people}
          start={root}
          close={() => center(null)}
        />
      )}
      <p>
        Check each identity against the original records. A source note alone
        does not document a relationship.
      </p>
      {tree.catalog && (
        <label>
          Filter connections
          <select value={focus} onChange={(e) => focusOn(e.target.value)}>
            <option value="all">All connections ({tree.links.length})</option>
            <option value="births">
              Both birth years and places ({tree.links.filter(hasBirths).length}
              )
            </option>
            <option value="flagged">
              Check conflicts or living status (
              {tree.links.filter((l) => l.conflict).length})
            </option>
            <option value="passed">
              Passed record checks ({tree.catalog.summary.ready})
            </option>
          </select>
        </label>
      )}
      <input
        aria-label="Search connections"
        type="search"
        placeholder="Find a name…"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {filtered.length === 0 && <p>No connections found.</p>}
      {filtered
        .slice(0, limit)
        .map(
          ({ parent, child, documents, packet, reason, status, position }) => {
            const link = tree.links[position];
            const pair = [tree.people[parent], tree.people[child]];
            return (
              <details
                key={parent + "-" + child}
                onToggle={(e) => {
                  const active = e.currentTarget.open;
                  open((prev) => ({ ...prev, [position]: active }));
                }}
              >
                <summary>
                  {pair[0].name} → {pair[1].name} ·{" "}
                  {packet
                    ? status === "held"
                      ? "Revisions requested"
                      : status || "Submitted"
                    : link.assessment?.ready
                      ? "Record checks passed"
                      : link.assessment
                        ? "Check evidence"
                        : documents
                          ? "Check records"
                          : "Needs documentation"}
                </summary>
                {pair.map((p) => (
                  <p key={p.id}>
                    <b>{p.name}</b> ·{" "}
                    {[p.birth, p.place].filter(Boolean).join(" · ") ||
                      "Birth details unknown"}
                    <br />
                    {p.source || "No citation imported"}
                  </p>
                ))}
                {tree.catalog && opened[position] && (
                  <ConnectionChecks
                    catalog={tree.catalog}
                    people={pair}
                    link={link}
                  />
                )}
                <div className="actions">
                  <button className="outline" onClick={() => center(child)}>
                    View branch
                  </button>
                  {reason && <p>{reason}</p>}
                  {packet ? (
                    <Link className="outline" href="/dashboard/links">
                      Track submission
                    </Link>
                  ) : (
                    <button
                      className="primary"
                      onClick={() =>
                        prepare({
                          people: pair,
                          documents,
                          catalog: tree.catalog,
                          link,
                          origin: { id: tree.id, position },
                        })
                      }
                    >
                      Prepare for review
                    </button>
                  )}
                </div>
              </details>
            );
          },
        )}
      {filtered.length > limit && (
        <button className="outline" onClick={() => expand(limit + 100)}>
          Show more connections ({filtered.length - limit} remaining)
        </button>
      )}
    </section>
  );
}

function useJobs(call) {
  const [jobs, set] = useState(null),
    [error, fail] = useState("");
  useEffect(() => {
    let timer,
      done = false;
    async function poll() {
      try {
        const rows = await call("imports");
        if (done) return;
        set(rows);
        if (rows.some((x) => ["queued", "running"].includes(x.status)))
          timer = setTimeout(poll, 4000);
      } catch (e) {
        if (!done) fail(e.message);
      }
    }
    poll();
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, [call]);
  return { jobs, error, fail };
}
function jobSummary(j) {
  return (
    j.people +
    " people · " +
    j.links +
    " proposed links · " +
    (j.submitted || 0) +
    " submitted"
  );
}
function Progress({ job }) {
  const counts = [
    [job.links - (job.submitted || 0), "Not submitted"],
    [job.pending || 0, "In review"],
    [job.held || 0, "Revisions"],
    [job.approved || 0, "Approved"],
  ];
  if (job.archived) counts.push([job.archived, "Archived"]);
  return (
    <div className="progressCounts">
      {counts.map(([n, title]) => (
        <span key={title}>
          <b>{n}</b> {title}
        </span>
      ))}
    </div>
  );
}
export function PersonalImports({ call }) {
  const { jobs, error } = useJobs(call);
  if (error) return <p role="alert">{error}</p>;
  if (!jobs?.length) return null;
  return (
    <div className="note">
      <div>
        <b>My private imports</b>
        {jobs.slice(0, 3).map((j) => (
          <p key={j.id}>
            {new Date(j.created_at).toLocaleString()} ·{" "}
            {j.status === "ready" ? jobSummary(j) : j.status}
          </p>
        ))}
        <p>
          Private drafts stay out of the review queue until you send documented
          links.
        </p>
        <Link href="/dashboard" className="plain">
          Open imports and add evidence →
        </Link>
      </div>
    </div>
  );
}
export function Imports({ call, prepare }) {
  const [receipt] = useState(() =>
    new URLSearchParams(
      typeof window === "undefined" ? "" : window.location.search,
    ).get("import"),
  );
  const { jobs, error, fail } = useJobs(call);
  const [tree, view] = useState(),
    [loading, wait] = useState(false);
  async function inspect(id) {
    wait(true);
    fail("");
    try {
      view({ ...(await call("draft", id)), id });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  if (tree)
    return <Draft tree={tree} prepare={prepare} back={() => view(null)} />;
  return (
    <>
      {receipt && jobs?.some((j) => j.id === receipt) ? (
        <div role="status" className="note">
          Tree received. Check the highlighted import below for progress and
          next steps.
        </div>
      ) : (
        <div className="welcome">
          <div>
            <div className="tag">Private workspace</div>
            <h3>Bring your family tree together.</h3>
            <p>
              Start with your agent or a tree link. Check each connection before
              sharing it.
            </p>
            <Link className="primary" href="/dashboard/import">
              Submit your tree <ArrowRight />
            </Link>
          </div>
        </div>
      )}
      <section className="pane">
        <h3>Private imports</h3>
        <p>
          Open a tree to check its branches and add records. Only submitted
          connections enter review.
        </p>
        {error && <p role="alert">{error}</p>}
        {!jobs && !error && <p>Checking for imports…</p>}
        {jobs?.length === 0 && (
          <p>Your imports will appear here with their processing status.</p>
        )}
        {jobs?.map((j) => (
          <div className={receipt === j.id ? "job received" : "job"} key={j.id}>
            <div className="fileIcon">
              {j.status === "running" || j.status === "queued" ? (
                <Clock3 />
              ) : j.mode === "agent" ? (
                <Bot />
              ) : (
                <Link2 />
              )}
            </div>
            <div>
              <b>{j.mode === "agent" ? "Agent import" : "Linked tree"}</b>{" "}
              <span className={"badge " + j.status}>
                {j.status === "ready" ? "Processed" : j.status}
              </span>
              <p>
                {new Date(j.created_at).toLocaleString()}{" "}
                {j.status === "ready" && " · " + jobSummary(j)}
              </p>
              {j.checks && (
                <p>
                  {j.checks.pending
                    ? `Checking sources · ${j.checks.total - j.checks.pending} of ${j.checks.total}`
                    : `${j.checks.total} sources · ${j.checks.read} with readable text · ${j.assessment?.ready || 0} links passed checks`}
                </p>
              )}
              {j.status === "ready" && <Progress job={j} />}
              {j.issue && <p>{j.issue}</p>}
            </div>
            {j.status === "ready" && (
              <button
                className="outline"
                disabled={loading}
                onClick={() => inspect(j.id)}
              >
                Open tree <ArrowRight />
              </button>
            )}
          </div>
        ))}
      </section>
      <div className="actions">
        <Link href="/dashboard/links" className="plain">
          Track my submissions →
        </Link>
      </div>
    </>
  );
}
