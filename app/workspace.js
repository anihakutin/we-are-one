"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useContext } from "react";
import { DashboardContext } from "./dashboard-session";
import { ConnectionChecks, sourceChoices } from "./source-checks";
import Chart from "./chart";
import { useState, useEffect } from "react";
import { useAuth, UserButton } from "@clerk/nextjs";

import { Logo } from "./home";
import { Imports, SubmitTree, PersonalImports } from "./imports";
import {
  LayoutDashboard,
  GitFork,
  FilePlus,
  ScrollText,
  Network,
  ShieldCheck,
  Settings,
  ArrowRight,
} from "lucide-react";
async function call(action, data) {
  const res = await fetch("/api/tree", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
  });
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
const roles = ["parent", "child"];
function Evidence({ sources }) {
  return sources.map(({ root, citation, excerpt }, i) => (
    <div className="note" key={i}>
      <div>
        <b>{root}</b>
        <br />
        {citation}
        <p>{excerpt}</p>
      </div>
    </div>
  ));
}
function Finder({ onPick, run }) {
  const [results, update] = useState(null);
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          run(async () =>
            update(
              await call("find", {
                name: f.get("name"),
                born: Number(f.get("born")),
              }),
            ),
          );
        }}
      >
        <label>
          Full name
          <input required name="name" />
        </label>
        <label>
          Approximate birth year
          <input required name="born" type="number" />
        </label>
        <button className="outline">Find candidates</button>
      </form>
      {results?.length === 0 && (
        <p>No approved candidates within two years of that date.</p>
      )}
      {results?.map((r) => (
        <button key={r.id} className="row" onClick={() => onPick(r)}>
          {r.name} · {r.born} · {r.place}
          <ArrowRight />
        </button>
      ))}
    </>
  );
}
function Packet({ run, save, seed }) {
  const docs = seed?.documents;
  const available = seed?.catalog
    ? sourceChoices(seed.catalog, seed.people, seed.link)
    : [];
  function populateCitation(e, i) {
    const s = available.find((s) => s.id === e.target.value);
    if (!s) return;
    const fields = e.currentTarget.form.elements;
    const keys = ["root", "citation", "excerpt"];
    if (
      keys.some((k) => fields[k + i].value) &&
      !window.confirm(
        "Replace the entries for this record with the imported citation?",
      )
    ) {
      e.target.value = "";
      return;
    }
    const hit = seed.link.hits?.find((h) => h.source === s.id);
    fields["root" + i].value = hit?.root || s.root || "";
    fields["citation" + i].value = [
      s.name,
      s.locator || s.url,
      hit && "page " + hit.page,
    ]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 600);
    fields["excerpt" + i].value = hit?.excerpt || "";
  }
  const [people, set] = useState(() =>
    roles.map((_, i) => ({
      ...(seed?.people[i].existing
        ? { existing: seed.people[i].existing }
        : {}),
      name: seed?.people[i].name || "",
      born: seed?.people[i].born || "",
      place: seed?.people[i].place || "",
    })),
  );
  const [id] = useState(() => crypto.randomUUID());
  const [search, select] = useState(null);
  function update(i, p) {
    set(people.map((x, j) => (j === i ? p : x)));
  }
  const lookup =
    search === null ? null : (
      <>
        <h3>Find an existing {roles[search]}</h3>
        <Finder
          run={run}
          onPick={(r) => {
            update(search, {
              name: r.name,
              born: r.born,
              place: r.place,
              existing: r.id,
            });
            select(null);
          }}
        />
        <button className="plain" onClick={() => select(null)}>
          Back
        </button>
      </>
    );
  return (
    <>
      {lookup}
      {seed?.revision && <p>Requested changes · {seed.feedback}</p>}
      {seed?.catalog && (
        <ConnectionChecks
          catalog={seed.catalog}
          people={seed.people}
          link={seed.link}
        />
      )}
      {seed && !seed.revision && !seed.catalog && (
        <div className="note">
          Imported source notes ·{" "}
          {seed.people
            .map((p) => p.source)
            .filter(Boolean)
            .join(" / ") || "None provided"}
          . Verify original records before submitting.
        </div>
      )}
      <form
        hidden={search !== null}
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target));
          save({
            id,
            ...Object.fromEntries(
              roles.map((key, i) => [
                key,
                { ...people[i], born: Number(people[i].born) },
              ]),
            ),
            kind: f.kind,
            sources: [0, 1].map((i) => ({
              root: f["root" + i],
              citation: f["citation" + i],
              excerpt: f["excerpt" + i],
            })),
            research: f.research,
            publish: f.publish === "on",
            deceased: f.deceased === "on",
            deathEvidence: { parent: f.parentDeath, child: f.childDeath },
          });
        }}
      >
        <p>
          Submit one parent and child at a time. Use deceased people only. Leave
          out living relatives, exact addresses and restricted material.
        </p>
        {roles.map((role, i) => (
          <fieldset key={role}>
            <legend>{role}</legend>
            {["name", "born", "place"].map((key, j) => (
              <label key={key}>
                {["Full name", "Birth year", "Birthplace"][j]}
                <input
                  required
                  type={j === 1 ? "number" : "text"}
                  readOnly={!!people[i].existing}
                  value={people[i][key]}
                  onChange={(e) =>
                    update(i, { ...people[i], [key]: e.target.value })
                  }
                />
              </label>
            ))}
            <button
              type="button"
              className="plain"
              onClick={() =>
                people[i].existing
                  ? update(i, { name: "", born: "", place: "" })
                  : select(i)
              }
            >
              {people[i].existing
                ? "Remove candidate"
                : "Look up existing person"}
            </button>
            <label>
              Evidence of death for this {role}
              <textarea
                defaultValue={docs?.deathEvidence[role]}
                name={role + "Death"}
                minLength={30}
                required
                placeholder="Cite the register, burial entry or other supporting record."
              />
            </label>
          </fieldset>
        ))}
        <label>
          Relationship
          <select defaultValue={docs?.kind} name="kind">
            {["recorded parent", "adoptive parent", "biological parent"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
        </label>
        {[0, 1].map((i) => (
          <fieldset key={i}>
            <legend>Independent record {i + 1}</legend>
            {!!available.length && (
              <>
                <label>
                  Use an imported citation
                  <select
                    defaultValue=""
                    onChange={(e) => populateCitation(e, i)}
                  >
                    <option value="">Choose a source…</option>
                    {available.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id} · {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <small>
                  Check the original locator and exact passage. Family notes and
                  search leads alone cannot serve as independent records.
                </small>
              </>
            )}
            <label>
              Underlying original record ID
              <input
                defaultValue={docs?.sources[i].root}
                name={"root" + i}
                required
              />
            </label>
            <label>
              Archive, collection, date and entry locator
              <textarea
                defaultValue={docs?.sources[i].citation}
                name={"citation" + i}
                required
                minLength={10}
              />
            </label>
            <label>
              Relevant passage and informant
              <textarea
                defaultValue={docs?.sources[i].excerpt}
                name={"excerpt" + i}
                required
                minLength={10}
              />
            </label>
          </fieldset>
        ))}
        <label>
          Research log, competing identities and conflicts, reasons for this
          connection
          <textarea
            defaultValue={docs?.research}
            name="research"

            required
            minLength={30}
          />
        </label>
        <label className="row">
          <input type="checkbox" name="deceased" required />
          Both people are documented as deceased, and I have permission to share
          the submitted material with reviewers.
        </label>
        <label className="row">
          <input type="checkbox" name="publish" required />I authorize
          publication of their names, birth years, birthplaces and relationship
          to anyone with a verified email after two independent approvals.
        </label>
        <button className="primary">Send for review</button>
      </form>
    </>
  );
}
function Staff({ run, email, owner }) {
  const [list, update] = useState(null);
  const [msg, notify] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    run(async () => update(await call("staff")));
  }, []);
  function assign(address, role, form) {
    if (busy) return;
    setBusy(true);
    notify("");
    run(async () => {
      update(await call("assign", { email: address.trim(), role }));
      form?.reset();
      notify(
        role === "remove"
          ? "Staff access removed."
          : "Role saved. Ask them to sign in with this verified address.",
      );
    }).finally(() => setBusy(false));
  }
  return (
    <section className="staff">
      <h3>Manage access</h3>
      <p>
        Signed in as {email} · {owner ? "Owner" : "Administrator"}
      </p>
      <p>
        Admins can manage access and review links. Reviewers can review links.
        Saving a role grants access when the person signs in. No email is sent.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          assign(f.get("email"), f.get("role"), e.currentTarget);
        }}
      >
        <label>
          Email address
          <input
            name="email"
            required
            type="email"
            maxLength={254}
            placeholder="name@example.org"
          />
        </label>
        <label>
          Role
          <select name="role">
            <option value="reviewer">Reviewer</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <button className="primary" disabled={busy}>
          Save role
        </button>
      </form>
      <p role="status">{msg}</p>
      {list?.length === 0 && <p>No additional staff yet.</p>}
      {list?.map((member) => (
        <div className="staffRow" key={member.email}>
          <b>{member.email}</b>
          <small>{member.active ? "Active" : "Awaiting sign-in"}</small>
          {member.email !== email ? (
            <div className="actions">
              <select
                aria-label={"Role for " + member.email}
                disabled={busy}
                value={member.role}
                onChange={(e) => assign(member.email, e.target.value)}
              >
                <option value="reviewer">Reviewer</option>
                <option value="admin">Administrator</option>
              </select>
              <button
                className="plain"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Remove staff access for " + member.email + "?",
                    )
                  )
                    assign(member.email, "remove");
                }}
              >
                Remove
              </button>
            </div>
          ) : (
            <p>Your administrator account</p>
          )}
        </div>
      ))}
    </section>
  );
}
function PublicTree({ run, onPick }) {
  const [recent, set] = useState(),
    [results, show] = useState();
  useEffect(() => {
    run(async () => set(await call("latest")));
  }, []);
  return (
    <>
      <p>
        Explore connections verified by two reviewers. Have a branch to add?{" "}
        <Link className="textLink" href="/dashboard/import">
          Submit your tree
        </Link>
      </p>
      <form
        className="publicSearch"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(async () =>
            show(
              await call("search", {
                query: f.get("query"),
                born: Number(f.get("born")) || null,
              }),
            ),
          );
        }}
      >
        <label>
          Name, surname or birthplace
          <input
            name="query"
            required
            minLength={2}
            maxLength={150}
            placeholder="e.g. Levin or Vilna"
          />
        </label>
        <label>
          Birth year (optional)
          <input
            name="born"
            type="number"
            min="1"
            max="3000"
            placeholder="Within 2 years"
          />
        </label>
        <button className="primary">Search</button>
      </form>
      {results && (
        <section className="pane">
          <button className="plain" onClick={() => show(null)}>
            Clear results
          </button>
          {!results.length && (
            <p>No approved matches. Try a surname or another spelling.</p>
          )}
          {results.map((p) => (
            <button className="row" key={p.id} onClick={() => onPick(p.id)}>
              {p.name} · {p.born} · {p.place} <ArrowRight />
            </button>
          ))}
          {results.length === 30 && (
            <p>
              Showing 30 matches. Add a place or year to narrow your search.
            </p>
          )}
        </section>
      )}
      {!recent ? (
        <p>Loading connections…</p>
      ) : !recent.length ? (
        <div className="welcome">
          <div>
            <div className="tag">Growing the tree</div>
            <h3>Help document the first branch.</h3>
            <p>
              No connections have been approved yet. Add your tree or explore a
              fictional example.
            </p>
            <Link className="primary" href={paths.import}>
              Submit your tree <ArrowRight />
            </Link>
            <Link className="textLink" href="/#demo-tree/0">
              Explore the fictional demo
            </Link>
          </div>
        </div>
      ) : (
        <section className="recent">
          <h3>Recently verified branches</h3>
          {recent.map((p, i) => (
            <button
              key={i}
              className="row branchRow"
              onClick={() => onPick(p.id)}
            >
              <span>
                <b>{p.parent}</b>
                <small>{p.kind} of</small>
                <b>
                  {p.name} · {p.born}, {p.place}
                </b>
              </span>
              <span>
                View tree <ArrowRight />
              </span>
            </button>
          ))}
        </section>
      )}
    </>
  );
}
function AdminSummary({ run }) {
  const [stats, set] = useState();
  useEffect(() => {
    run(async () => set(await call("overview")));
  }, []);
  if (!stats) return <p>Loading activity…</p>;
  const { counts, history, jobs } = stats;
  return (
    <>
      <div className="metrics">
        {[
          ["users", "Registered users"],
          ["contributors", "Contributors"],
          ["people", "Verified people"],
          ["links", "Verified links"],
          ["pending", "Pending links"],
          ["staff", "Assigned staff"],
          ["processing", "Active imports"],
          ["failed", "Failed imports · 24h"],
        ].map(([key, name]) => (
          <div key={key}>
            <b>{counts[key] ?? "—"}</b>
            {name}
          </div>
        ))}
      </div>
      <div className="staffStats">
        <Link href={paths.review}>
          <b>{counts.eligible}</b> Awaiting your review →
        </Link>
        <Link href={paths.tree}>
          <Network /> Browse public tree →
        </Link>
      </div>
      <details>
        <summary>Recent import jobs</summary>
        {!jobs.length && <p>No import jobs yet.</p>}
        {jobs.map((j, i) => (
          <p key={i}>
            {new Date(j.created_at).toLocaleString()} · {j.mode} · {j.status} ·{" "}
            {j.attempts} attempts
          </p>
        ))}
      </details>
      <details>
        <summary>Review activity</summary>
        {!history.length && <p>No decisions yet.</p>}
        {history.map((j, i) => (
          <p key={i}>
            {new Date(j.created_at).toLocaleString()} ·{" "}
            {j.action === "hold" ? "Request revisions" : j.action} ·{" "}
            {j.packet.slice(0, 8)}
          </p>
        ))}
      </details>
    </>
  );
}
const views = {
  home: "My family trees",
  import: "Submit your tree",
  submit: "Document a connection",
  links: "My submissions",
  tree: "Public tree",
  review: "Review center",
  admin: "Administration",
};
const paths = {
  home: "/dashboard",
  import: "/dashboard/import",
  submit: "/dashboard/submit",
  links: "/dashboard/links",
  tree: "/dashboard/tree",
  review: "/dashboard/review",
  admin: "/admin",
};
function Dashboard({ initial, person }) {
  const { isSignedIn, isLoaded, userId } = useAuth();
  const router = useRouter();
  const [dash, set] = useContext(DashboardContext),
    [mine, setMine] = useState(null),
    [version, reload] = useState(0),
    [error, fail] = useState(""),
    [chart, showChart] = useState(person),
    [seed, seedPair] = useState(null);
  const mode = seed ? "Document a connection" : views[initial];
  async function run(fn) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    }
  }
  function moderate(id, action) {
    if (
      action === "delete" &&
      !window.confirm(
        "Permanently delete this submission, its evidence and reviewer comments? The contributor’s private import stays intact.",
      )
    )
      return;
    run(async () => {
      await call("moderate", { id, action });
      await refresh();
    });
  }
  async function refresh() {
    const { mine, ...identity } = await call("dashboard", initial);
    set(identity);
    setMine(mine || []);
    reload((x) => x + 1);
  }
  useEffect(() => {
    let active = true;
    if (userId)
      run(async () => {
        const { mine, ...identity } = await call("dashboard", initial);
        if (active) {
          set(identity);
          setMine(mine || []);
        }
      });
    return () => {
      active = false;
    };
  }, [userId, initial]);
  const destination = paths[initial] + (person ? "/" + person : "");
  const signIn = "/sign-in?redirect_url=" + encodeURIComponent(destination);
  const signUp = "/sign-up?redirect_url=" + encodeURIComponent(destination);
  if (!isLoaded)
    return (
      <main className="gate">
        <div className="sessionPlaceholder" aria-busy="true" />
      </main>
    );
  if (!isSignedIn)
    return (
      <main className="gate">
        <Logo />
        <section className="pane">
          <h2>
            {initial === "tree" ? "View public tree" : "Welcome to We Are One"}
          </h2>
          <p>
            Sign in with your verified email to continue. Your private imports
            and submissions are saved to your account.
          </p>
          <div className="actions">
            <Link className="primary" href={signIn}>
              Sign in
            </Link>
            <Link className="outline" href={signUp}>
              Create account
            </Link>
          </div>
        </section>
      </main>
    );
  const denied =
    dash &&
    ((initial === "admin" && !dash.admin) ||
      (initial === "review" && !dash.reviewer));
  return (
    <main className="workspace">
      <header>
        <div className="wrap bar">
          <Logo />
          <div className="identity">
            <div>
              <b>{dash?.email}</b>
              <small>
                {dash?.owner
                  ? "Owner"
                  : dash?.admin
                    ? "Administrator"
                    : dash?.reviewer
                      ? "Reviewer"
                      : "Contributor"}
              </small>
            </div>
            <UserButton />
          </div>
        </div>
      </header>
      <div className="wrap dashGrid">
        <aside className="side">
          <nav aria-label="My family">
            <div className="tag">My family</div>
            {[
              ["tree", Network, "Public tree"],
              ["import", GitFork, "Submit your tree"],
              ["home", LayoutDashboard, "My family trees"],

              ["submit", FilePlus, "Document a link"],
              ["links", ScrollText, "My submissions"],
            ].map(([key, Icon, label]) => (
              <Link
                key={key}
                href={paths[key]}
                onClick={() => seedPair(null)}
                aria-current={
                  (seed ? "submit" : initial) === key ? "page" : undefined
                }
              >
                <Icon />
                {label}
              </Link>
            ))}
          </nav>
          {dash?.reviewer && (
            <nav className="staffNav" aria-label="Staff tools">
              <div className="tag">
                {dash.admin ? "Admin tools" : "Reviewer tools"}
              </div>
              <Link
                href={paths.review}
                aria-current={initial === "review" ? "page" : undefined}
              >
                <ShieldCheck />
                Review center
              </Link>
              {dash.admin && (
                <Link
                  href={paths.admin}
                  aria-current={initial === "admin" ? "page" : undefined}
                >
                  <Settings />
                  Administration
                </Link>
              )}
            </nav>
          )}
        </aside>
        <section className="dashBody">
          <h1>{mode}</h1>
          {error && (
            <div role="alert" className="note">
              {error}
              <button onClick={() => run(refresh)}>Refresh</button>
            </div>
          )}
          {!dash && !error && (
            <div className="sessionPlaceholder" aria-busy="true" />
          )}
          {denied && (
            <p>
              This section requires a staff role.{" "}
              <Link href="/dashboard">Return to your dashboard</Link>
            </p>
          )}
          {dash && !denied && (
            <>
              {mode === "My family trees" && (
                <Imports
                  call={call}

                  prepare={(pair) => {
                    seedPair(pair);
                    window.scrollTo(0, 0);
                  }}
                />
              )}
              {mode === "Submit your tree" && <SubmitTree call={call} />}
              {mode === "Administration" && (
                <>
                  <AdminSummary run={run} key={version} />
                  <div className="pane">
                    <Staff run={run} email={dash.email} owner={dash.owner} />
                  </div>
                </>
              )}
              {mode === "Document a connection" && (
                <div className="pane">
                  {seed && (
                    <button className="plain" onClick={() => seedPair(null)}>
                      ← {seed.revision ? "My submissions" : "My imports"}
                    </button>
                  )}
                  <Packet
                    seed={seed}
                    run={run}
                    save={(data) =>
                      run(async () => {
                        if (seed?.revision)
                          await call("revise", {
                            id: seed.revision,
                            replacement: data,
                          });
                        else if (seed?.origin)
                          await call("submitDraft", { ...seed.origin, data });
                        else await call("submit", data);
                        seedPair(null);
                        await refresh();
                        router.push(paths.links);
                      })
                    }
                  />
                </div>
              )}
              {mode === "My submissions" && (
                <>
                  <PersonalImports call={call} />
                  {mine && !mine.length && (
                    <p>
                      No connections sent for review yet. Open an import to add
                      records, or document a link directly.
                    </p>
                  )}
                  {mine?.map(({ id, data, status, feedback }) => (
                    <div className="note" key={id}>
                      <div>
                        <b>
                          {data.parent.name} → {data.child.name}
                        </b>{" "}
                        · {status === "held" ? "Revisions requested" : status}
                        {feedback?.length > 0 && <p>{feedback.join(" ")}</p>}
                        {status === "held" && (
                          <button
                            className="outline"
                            onClick={() => {
                              seedPair({
                                revision: id,
                                people: [data.parent, data.child],
                                documents: data,
                                feedback: feedback?.join(" "),
                              });
                              window.scrollTo(0, 0);
                            }}
                          >
                            Revise and resubmit
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </>
              )}
              {mode === "Public tree" && (
                <>
                  <PublicTree run={run} onPick={showChart} />
                  {chart && (
                    <Chart
                      load={call}
                      start={chart}
                      close={() => {
                        showChart(null);
                        window.history.replaceState(
                          null,
                          "",
                          "/dashboard/tree",
                        );
                      }}
                    />
                  )}
                </>
              )}
              {mode === "Review center" && dash.reviewer && (
                <ReviewCenter
                  run={run}
                  version={version}
                  moderate={moderate}
                  refresh={refresh}
                />
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
export default function Workspace({ active, ...props }) {
  if (!active)
    return (
      <main className="gate">
        <Logo />
        <p>Accounts are unavailable in this environment.</p>
        <Link href="/#demo-tree/0">Explore the fictional tree</Link>
      </main>
    );
  return <Session {...props} />;
}
function Session(props) {
  const { userId } = useAuth();
  return <Dashboard key={userId || "guest"} {...props} />;
}

function ReviewCenter({ run, version, moderate, refresh }) {
  const [queue, choose] = useState("eligible"),
    [page, turn] = useState(0),
    [rows, set] = useState(null);
  useEffect(() => {
    let active = true;
    set(null);
    run(async () => {
      const result = await call("reviewPage", { queue, page });
      if (active) {
        if (!result.items.length && page) turn(page - 1);
        else set(result);
      }
    });
    return () => {
      active = false;
    };
  }, [queue, page, version]);
  return (
    <>
      <p>
        Review connections from other contributors.{" "}
        <Link className="textLink" href={paths.links}>
          Track your own submissions →
        </Link>
      </p>
      <div className="tabs queueTabs">
        {[
          ["eligible", "Needs my review"],
          ["second", "Awaiting second review"],
          ["held", "Revisions"],
          ["approved", "Approved"],
          ["archived", "Archived"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={queue === key}
            onClick={() => {
              choose(key);
              turn(0);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {!rows ? (
        <p>Checking submissions…</p>
      ) : !rows.items.length ? (
        <div className="pane">
          <h3>
            {queue === "eligible"
              ? "No links awaiting your review"
              : "No submissions here"}
          </h3>
          <p>
            Private imports stay with their contributors until they submit
            documented connections. Your own submissions always go to other
            reviewers.
          </p>
        </div>
      ) : (
        rows.items.map(({ id, data: p, status, approvals }) =>
          !p.sources ? (
            <div className="note" key={id}>
              <div>
                <b>
                  {p.parent.name} → {p.child.name}
                </b>{" "}
                ·{" "}
                {status === "pending"
                  ? "Awaiting another reviewer"
                  : status === "held"
                    ? "Revisions requested"
                    : status}
                {status === "archived" && (
                  <div className="actions">
                    <button
                      className="outline"
                      onClick={() => moderate(id, "restore")}
                    >
                      Restore to queue
                    </button>
                    <button
                      className="plain danger"
                      onClick={() => moderate(id, "delete")}
                    >
                      Delete submission
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <details key={id}>
              <summary>
                {p.parent.name} → {p.child.name} · {approvals}/2 approvals
              </summary>
              <p>
                {p.kind} · Check both original records, the identities and death
                evidence below.
              </p>
              {[p.parent, p.child].map((a, i) => (
                <p key={i}>
                  {a.name}, {a.born}, {a.place} ·{" "}
                  {a.existing
                    ? "Existing candidate " + a.existing
                    : "New person"}
                </p>
              ))}
              <h3>Death records</h3>
              <p>Parent · {p.deathEvidence.parent}</p>
              <p>Child · {p.deathEvidence.child}</p>
              <Evidence sources={p.sources} />
              <p>{p.research}</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.target);
                  const verdict = e.nativeEvent.submitter.value;
                  run(async () => {
                    await call("review", {
                      id,
                      verdict,
                      checked: f.has("checked"),
                      conclusion: f.get("conclusion"),
                    });
                    await refresh();
                  });
                }}
              >
                <label>
                  Reasoned conclusion or missing evidence
                  <textarea name="conclusion" required minLength={30} />
                </label>
                <label className="row">
                  <input name="checked" type="checkbox" />I checked both
                  identities, death records, independent evidence, search
                  coverage and conflicts. The names, years, birthplaces and
                  relationship are safe to publish.
                </label>
                <div className="actions">
                  <button className="primary" value="approve">
                    Approve
                  </button>
                  <button className="plain" value="hold">
                    Request revisions
                  </button>
                </div>
              </form>
              <div className="actions moderation">
                <button
                  className="outline"
                  onClick={() => moderate(id, "archive")}
                >
                  Archive
                </button>
                <button
                  className="plain danger"
                  onClick={() => moderate(id, "delete")}
                >
                  Delete submission
                </button>
              </div>
            </details>
          ),
        )
      )}
      {(page > 0 || rows?.more) && (
        <div className="actions">
          <button
            className="outline"
            disabled={!page}
            onClick={() => turn(page - 1)}
          >
            Previous
          </button>
          Page {page + 1}
          <button
            className="outline"
            disabled={!rows?.more}
            onClick={() => turn(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
