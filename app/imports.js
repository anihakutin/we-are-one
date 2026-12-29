"use client";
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
import Chart from "./chart";

export function SubmitTree({ call }) {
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
      });
      location.assign("/dashboard?import=" + job.id);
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
          Only you can view your import. It stays private until you choose
          individual connections to send for review.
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
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Queuing…" : "Process tree"}
          <ArrowRight />
        </button>
      </form>
    </div>
  );
}

function Draft({ tree, prepare, back }) {
  const [root, center] = useState(null),
    [q, search] = useState("");
  const filtered = tree.links.filter((l) =>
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
        These links are unverified. Check the identities and records before
        preparing a submission.
      </p>
      <input
        aria-label="Search connections"
        type="search"
        placeholder="Find a name…"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {filtered.length === 0 && <p>No connections found.</p>}
      {filtered.slice(0, 100).map(({ parent, child }) => {
        const pair = [tree.people[parent], tree.people[child]];
        return (
          <details key={parent + "-" + child}>
            <summary>
              {pair[0].name} → {pair[1].name}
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
            <div className="actions">
              <button className="outline" onClick={() => center(child)}>
                View branch
              </button>
              <button className="primary" onClick={() => prepare(pair)}>
                Prepare for review
              </button>
            </div>
          </details>
        );
      })}
      {filtered.length > 100 && (
        <p>
          Showing 100 of {filtered.length}. Search by name to narrow the list.
        </p>
      )}
    </section>
  );
}

export function Imports({ call, prepare, stats }) {
  const [jobs, set] = useState(null),
    [tree, view] = useState(),
    [error, fail] = useState(""),
    [loading, wait] = useState(false);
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
  async function inspect(id) {
    wait(true);
    fail("");
    try {
      view(await call("draft", id));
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
      <div className="welcome">
        <div>
          <div className="tag">Private workspace</div>
          <h3>Bring your family tree together.</h3>
          <p>
            Start with your agent or a tree link. Check each connection before
            sharing it.
          </p>
          <a className="primary" href="/dashboard/import">
            Submit your tree <ArrowRight />
          </a>
        </div>
      </div>
      <section className="pane">
        <h3>My imports</h3>
        {error && <p role="alert">{error}</p>}
        {!jobs && !error && <p>Checking for imports…</p>}
        {jobs?.length === 0 && (
          <p>Your imports will appear here with their processing status.</p>
        )}
        {jobs?.map((j) => (
          <div className="job" key={j.id}>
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
              <span className={"badge " + j.status}>{j.status}</span>
              <p>
                {new Date(j.created_at).toLocaleDateString()}{" "}
                {j.status === "ready" &&
                  " · " + j.people + " people · " + j.links + " links"}
              </p>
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
        <a href="/dashboard/links" className="plain">
          My submissions ({stats.mine.length}) →
        </a>
        {stats.reviewer && (
          <a href="/dashboard/review" className="plain">
            Review queue ({stats.queue.length}) →
          </a>
        )}
      </div>
    </>
  );
}
