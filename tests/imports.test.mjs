import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { enqueue, inbox, readImport, processOne } from "../lib/imports.mjs";
import { structured, normalize } from "../lib/extract.mjs";
import { validateLink, publicIP } from "../lib/link.mjs";
const sample =
  '<html><script>const file={people:[{id:"x",name:"Test Parent",born:1811},{id:"y",name:"Test Child",parents:["x"],born:"1848"}]}; throw new Error("do not run");</script></html>';
test("literal HTML data, agent JSON and GEDCOM are unverified suggestions", async () => {
  const family = normalize(structured(sample));
  assert.equal(family.links.length, 1);
  assert.equal(family.people[1].parents[0].kind, "proposed parent");
  assert.equal(
    normalize(structured(await readFile("public/levin.ged", "utf8"))).links
      .length,
    3,
  );
  const malformed = {
    people: [
      { id: "a", name: "First", parents: ["b", "a"] },
      { id: "b", name: "Second", parents: ["a", "missing"] },
    ],
  };
  const tree = normalize(structured(JSON.stringify(malformed)));
  assert.equal(tree.links.length, 1);
  assert.equal(tree.skipped, 3);
});
test("link reader requires HTTPS and rejects local or restricted destinations", () => {
  for (const url of [
    "http://example.org",
    "https://127.0.0.1",
    "https://[::1]/",
    "https://localhost/",
    "https://example.org:8443",
    "https://name:pw@example.org",
  ])
    assert.throws(() => validateLink(url));
  for (const value of [
    "127.0.0.1",
    "10.4.3.2",
    "169.254.169.254",
    "192.168.1.1",
    "::1",
    "::ffff:127.0.0.1",
  ])
    assert.equal(publicIP(value), false);
  assert.equal(publicIP("8.8.8.8"), true);
});
test("queue enforces ownership, consent, recovery and isolation from publication", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile("scripts/schema.sql", "utf8"));
  const job = {
    id: crypto.randomUUID(),
    mode: "link",
    source: "https://example.org/tree",
    ai: false,
    consent: true,
  };
  await assert.rejects(enqueue(db, "user", { ...job, consent: false }));
  await db.transaction((tx) => enqueue(tx, "user", job));
  let calls = 0;
  const model = async () => {
    calls++;
    return structured(sample);
  };
  await processOne(db, model, async () => sample);
  assert.equal((await inbox(db, "user"))[0].status, "ready");
  assert.equal((await inbox(db, "other")).length, 0);
  await assert.rejects(readImport(db, "other", job.id));
  assert.equal((await readImport(db, "user", job.id)).people.length, 2);
  assert.equal(await processOne(db, model), false);
  const txt = "An excerpt from the two fictional records for the test.";
  for (const ai of [false, true]) {
    const id = crypto.randomUUID();
    await enqueue(db, "user", { ...job, mode: "agent", id, source: txt, ai });
    await db.query(
      "UPDATE imports SET status='running',lease_until=now()-interval '1 hour' WHERE id=$1",
      [id],
    );
    assert.equal(await processOne(db, model, undefined, id), true);
    assert.equal(
      (await inbox(db, "user")).find((row) => row.id === id).status,
      ai ? "ready" : "failed",
    );
  }
  assert.equal(calls, 1);
  assert.equal(
    (await db.query("SELECT id FROM imports WHERE source<>''")).rows.length,
    0,
  );
  assert.equal((await db.query("SELECT id FROM packets")).rows.length, 0);
});
