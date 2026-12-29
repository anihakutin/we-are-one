"use client";
import { useState, useEffect } from "react";
import { SignInButton, useAuth, UserButton } from "@clerk/nextjs";
import { example } from "../lib/example.mjs";
import { readGedcom } from "../lib/gedcom.mjs";
import { Upload, LockKeyhole, ArrowRight } from "lucide-react";
function Preview({ choose }) {
  const [tree, set] = useState(),
    [error, fail] = useState("");
  async function load(file) {
    set(null);
    fail("");
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw Error("Use a GEDCOM file under 2 MB.");
      set(
        readGedcom(
          new TextDecoder("utf-8", { fatal: true }).decode(
            await file.arrayBuffer(),
          ),
        ),
      );
    } catch (e) {
      fail(e.message);
    }
  }
  const people = new Map(tree?.people.map((p) => [p.id, p]));
  return (
    <>
      <label className="row">
        <Upload />
        <span>
          Preview a GEDCOM file
          <input
            type="file"
            accept=".ged,.gedcom"
            onChange={(e) => load(e.target.files[0])}
          />
        </span>
      </label>
      <p>
        UTF-8, up to 2 MB. Reads names, birth and death dates, and family
        references locally. Other fields are ignored.
      </p>
      <div className="actions">
        {["Levin", "Rosen"].map((name) => (
          <button
            key={name}
            className="outline"
            onClick={async () =>
              load(
                await (await fetch("/" + name.toLowerCase() + ".ged")).blob(),
              )
            }
          >
            Load {name} sample
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {tree && (
        <>
          <h3 className="note">
            {tree.people.length} people · {tree.links.length} unverified links ·{" "}
            {tree.warnings.length} warnings
          </h3>
          {tree.warnings.slice(0, 5).map((w, i) => (
            <p key={i}>{w}</p>
          ))}
          {tree.links.slice(0, 50).map(({ parent, child }, i) => {
            const a = people.get(parent),
              b = people.get(child);
            return (
              <div className="note" key={i}>
                {a.name || a.id} → {b.name || b.id}
                {choose && (
                  <button className="plain" onClick={() => choose([a, b])}>
                    Prepare link
                  </button>
                )}
              </div>
            );
          })}
          {tree.links.length > 50 && <p>Showing the first 50 links.</p>}
          {!tree.links.length &&
            tree.people
              .slice(0, 10)
              .map((person) => (
                <p key={person.id}>{person.name || person.id}</p>
              ))}
        </>
      )}
    </>
  );
}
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
function Packet({ seed, run, save }) {
  const sample = seed === "demo" ? example : null;
  const [people, set] = useState(() =>
    sample
      ? [sample.parent, sample.child]
      : seed.map((p) => ({
          name: p.name,
          born: p.birth.match(/\d{4}/)?.[0] || "",
          place: "",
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
            synthetic: true,
          });
        }}
      >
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
              <input
                defaultValue={sample?.sources[i].root}
                name={"root" + i}
                required
              />
            </label>
            <label>
              Archive, collection, date and entry locator
              <textarea
                defaultValue={sample?.sources[i].citation}
                name={"citation" + i}
                required
                minLength={10}
              />
            </label>
            <label>
              Relevant passage and informant
              <textarea
                defaultValue={sample?.sources[i].excerpt}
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
            name="research"
            defaultValue={sample?.research}
            required
            minLength={30}
          />
        </label>
        <label className="row">
          <input type="checkbox" required />I am submitting fictional people and
          evidence only for pilot review.
        </label>
        <button className="primary">Send for review</button>
      </form>
    </>
  );
}
function Pilot({ demo }) {
  const { isSignedIn, isLoaded, userId } = useAuth();
  const [dash, set] = useState(),
    [error, fail] = useState(""),
    [seed, edit] = useState(),
    [path, trace] = useState([]),
    [edges, list] = useState([]),
    [mode, go] = useState("My tree");
  async function run(fn) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    }
  }
  async function refresh() {
    set(await call("dashboard"));
  }
  useEffect(() => {
    set(null);
    if (userId) run(refresh);
  }, [userId]);
  if (!isLoaded) return <p>Loading account…</p>;
  if (!isSignedIn)
    return (
      <>
        <h2>Private pilot</h2>
        <p>
          Invited testers can try the review workflow with fictional records.
        </p>
        <SignInButton mode="redirect">
          <button className="primary">Sign in</button>
        </SignInButton>
        <button className="row" onClick={demo}>
          Explore without an account <ArrowRight />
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
      <h2>Fictional data pilot</h2>
      {dash && (
        <>
          <div className="actions">
            {[
              "My tree",
              "Add link",
              "Explore",
              ...(dash.reviewer ? ["Review"] : []),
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
          {mode === "My tree" && (
            <>
              {!dash.mine.length && (
                <p>Start with Add link to submit a fictional relationship.</p>
              )}
              {dash.mine.map(({ id, data, status, feedback }) => (
                <div className="note" key={id}>
                  {data.parent.name} → {data.child.name} · {status}{" "}
                  {feedback?.join(" ")}
                </div>
              ))}
            </>
          )}
          {mode === "Add link" &&
            (seed ? (
              <Packet
                seed={seed}
                run={run}
                save={(data) =>
                  run(async () => {
                    await call("submit", data);
                    edit(null);
                    go("My tree");
                    await refresh();
                  })
                }
              />
            ) : (
              <>
                <p>
                  Choose one proposed link for review. Only the details you
                  confirm in the next step are sent.
                </p>
                <button className="row" onClick={() => edit("demo")}>
                  Try the Rosen–Levin evidence packet <ArrowRight />
                </button>
                <button
                  className="row"
                  onClick={() =>
                    edit([
                      { name: "", birth: "" },
                      { name: "", birth: "" },
                    ])
                  }
                >
                  Enter manually <ArrowRight />
                </button>
                <Preview choose={edit} />
              </>
            ))}
          {mode === "Explore" &&
            (!path.length ? (
              <Finder run={run} onPick={(p) => ascend([p])} />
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
                    <Evidence sources={e.sources} />
                    {e.conclusions.map((c, j) => (
                      <p key={j}>{c}</p>
                    ))}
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
                      identities, independent records, search coverage and
                      resolved conflicts.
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
export default function Workspace({ active, login, demo }) {
  if (active) return <Pilot demo={demo} />;
  return (
    <>
      <div className="tag">We Are One · Preview</div>
      <h2>{login ? "Private accounts" : "Add your tree"}</h2>
      <div className="note">
        <LockKeyhole />
        {login
          ? "Sign-in opens with the private pilot. You can try the fictional review without an account."
          : "Preview your tree on this device. Nothing is uploaded or saved. Submissions are closed during development."}
      </div>
      {!login && <Preview />}
      <button style={{ marginTop: 20 }} className="primary" onClick={demo}>
        Explore the fictional demo <ArrowRight />
      </button>
    </>
  );
}
