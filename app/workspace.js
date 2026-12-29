"use client";
import { useState, useEffect } from "react";
import { SignInButton, SignUpButton, useAuth, UserButton } from "@clerk/nextjs";

import { LockKeyhole, ArrowRight } from "lucide-react";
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
function Packet({ run, save }) {
  const [people, set] = useState(() =>
    roles.map(() => ({ name: "", born: "", place: "" })),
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
          <select name="kind">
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
            <label>
              Underlying original record ID
              <input name={"root" + i} required />
            </label>
            <label>
              Archive, collection, date and entry locator
              <textarea name={"citation" + i} required minLength={10} />
            </label>
            <label>
              Relevant passage and informant
              <textarea name={"excerpt" + i} required minLength={10} />
            </label>
          </fieldset>
        ))}
        <label>
          Research log, competing identities and conflicts, reasons for this
          connection
          <textarea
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
function Latest({ run, onPick }) {
  const [rows, set] = useState();
  useEffect(() => {
    run(async () => set(await call("latest")));
  }, []);
  return (
    <section className="recent">
      <h3>Recently approved</h3>
      {!rows ? (
        <p>Loading connections…</p>
      ) : rows.length ? (
        rows.map((p, i) => (
          <button key={i} className="row" onClick={() => onPick(p)}>
            <span>
              <b>{p.parent}</b>
              {p.kind} of {p.name} · {p.born}
            </span>
            <ArrowRight />
          </button>
        ))
      ) : (
        <p>
          The shared tree is waiting for its first reviewed connection. The
          fictional demo stays separate.
        </p>
      )}
    </section>
  );
}

const views = {
  tree: "Shared tree",
  submit: "Submit",
  admin: "Admin",
  login: "My links",
};
function Dashboard({ demo, initial }) {
  const { isSignedIn, isLoaded, userId } = useAuth();
  const [dash, set] = useState(),
    [error, fail] = useState(""),
    [path, trace] = useState([]),
    [edges, list] = useState([]),
    [mode, go] = useState(views[initial]);
  async function run(fn) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    }
  }
  async function refresh() {
    const next = await call("dashboard");
    set(next);
    if (!next.admin && mode === "Admin") go("My links");
    if (!next.reviewer && mode === "Review") go("My links");
  }
  useEffect(() => {
    set(null);
    if (userId) run(refresh);
  }, [userId]);
  if (!isLoaded) return <p>Loading account…</p>;
  if (!isSignedIn)
    return (
      <>
        <h2>
          {initial === "tree"
            ? "Explore the shared tree"
            : initial === "submit"
              ? "Submit a connection"
              : "Your dashboard"}
        </h2>
        <p>
          Anyone can join. Create an account and verify your email to view
          approved connections or submit your own. Already registered? Sign in.
        </p>
        <div className="actions">
          <SignInButton mode="redirect" forceRedirectUrl={"/#" + initial}>
            <button className="primary">Sign in</button>
          </SignInButton>
          <SignUpButton mode="redirect" forceRedirectUrl={"/#" + initial}>
            <button className="outline">Create account</button>
          </SignUpButton>
        </div>
        <button className="row" onClick={demo}>
          Try the fictional demo <ArrowRight />
        </button>
      </>
    );
  function ascend(steps) {
    run(async () => {
      const result = steps.length
        ? await call("ancestors", steps.at(-1).id)
        : [];
      trace(steps);
      list(result);
    });
  }
  return (
    <>
      <UserButton />
      <h2>{mode}</h2>
      {dash && (
        <>
          <div className="actions">
            {[
              "My links",
              "Submit",
              "Shared tree",
              ...(dash.reviewer ? ["Review"] : []),
              ...(dash.admin ? ["Admin"] : []),
            ].map((x) => (
              <button
                key={x}
                className={x === mode ? "primary" : "plain"}
                onClick={() => {
                  go(x);
                  run(refresh);
                }}
              >
                {x}
              </button>
            ))}
          </div>
          {mode === "My links" && (
            <>
              {!dash.mine.length && (
                <p>
                  Choose Submit to document a relationship between two deceased
                  relatives.
                </p>
              )}
              {dash.mine.map(({ id, data, status, feedback }) => (
                <div className="note" key={id}>
                  {data.parent.name} → {data.child.name} · {status}{" "}
                  {feedback?.join(" ")}
                </div>
              ))}
            </>
          )}
          {mode === "Admin" && dash.admin && (
            <Staff run={run} email={dash.email} owner={dash.owner} />
          )}
          {mode === "Submit" && (
            <Packet
              run={run}
              save={(data) =>
                run(async () => {
                  await call("submit", data);
                  go("My links");
                  await refresh();
                })
              }
            />
          )}
          {mode === "Shared tree" &&
            (!path.length ? (
              <>
                <p>
                  Search for a documented relative or open an approved
                  connection to trace their ancestors.
                </p>
                <Finder run={run} onPick={(p) => ascend([p])} />
                <Latest run={run} onPick={(p) => ascend([p])} />
              </>
            ) : (
              <>
                <p>{path.map((p) => p.name).join(" ← ")}</p>
                <button
                  className="plain"
                  onClick={() => ascend(path.slice(0, -1))}
                >
                  Back
                </button>
                {!edges.length && <p>Chain stops here. No approved parents.</p>}
                {edges.map((e, i) => (
                  <details key={i}>
                    <summary>
                      {e.name} · {e.kind}
                    </summary>
                    <p>
                      Born {e.born} · {e.place} · Approved by two reviewers
                    </p>
                    <button
                      className="row"
                      onClick={() => ascend([...path, e])}
                    >
                      Trace this branch <ArrowRight />
                    </button>
                  </details>
                ))}
              </>
            ))}
          {mode === "Review" &&
            dash.reviewer &&
            (!dash.queue.length ? (
              <p>No links awaiting your review.</p>
            ) : (
              dash.queue.map(({ data: p, id }) => (
                <details key={id}>
                  <summary>
                    {p.parent.name} → {p.child.name}
                  </summary>
                  <p>{p.kind}</p>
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
                        Hold for evidence
                      </button>
                    </div>
                  </form>
                </details>
              ))
            ))}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export default function Workspace({ active, demo, initial }) {
  if (active) return <Session demo={demo} initial={initial} />;
  return (
    <>
      <div className="tag">We Are One · Preview</div>
      <h2>Private accounts</h2>
      <div className="note">
        <LockKeyhole />
        This environment has no sign-in service. You can still try the fictional
        review.
      </div>
      <button style={{ marginTop: 20 }} className="primary" onClick={demo}>
        Explore the fictional demo <ArrowRight />
      </button>
    </>
  );
}

function Session(props) {
  const { userId } = useAuth();
  return <Dashboard key={userId || "guest"} {...props} />;
}
