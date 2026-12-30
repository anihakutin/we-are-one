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

test("documented imports need consent, two independent records and human review", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile("scripts/schema.sql", "utf8"));
  const link = {
    parent: "a",
    child: "b",
    kind: "recorded parent",
    sources: [
      {
        root: "BR-123",
        citation: "Test birth register entry 123",
        excerpt: "Test Child was born to Test Parent.",
      },
      {
        root: "MR-234",
        citation: "Test marriage register entry 234",
        excerpt: "Test Parent witnessed the marriage of daughter Test Child.",
      },
    ],
    deathEvidence: {
      parent: "Test Parent burial register entry 32 in Test Town",
      child: "Test Child death certificate 123 from Test Town",
    },
    research: "Both entries identify the same family in the same town.",
    verified: true,
  };
  async function run(autoSubmit, edge, ai = false) {
    const id = crypto.randomUUID();
    const raw = {
      people: [
        { id: "a", name: "Test Parent", born: 1820, place: "Test Town" },
        {
          id: "b",
          name: "Test Child",
          born: 1841,
          place: "Test Town",
          parents: ["a"],
        },
      ],
      links: [edge],
    };
    await enqueue(db, "me", {
      id,
      consent: true,
      autoSubmit,
      ai,
      mode: "agent",
      source: ai
        ? "A long description of a family in Test Town"
        : JSON.stringify(raw),
    });
    await processOne(db, async () => raw, undefined, id);
    return readImport(db, "me", id);
  }
  assert.equal((await run(false, link)).submitted, 0);
  assert.equal((await run(true, link, true)).submitted, 0);
  assert.equal(
    (await run(true, { ...link, deathEvidence: null })).submitted,
    0,
  );
  assert.equal(
    (
      await run(true, {
        ...link,
        sources: [link.sources[0], { ...link.sources[1], root: "br 123" }],
      })
    ).submitted,
    0,
  );
  assert.equal(
    (
      await run(true, {
        ...link,
        sources: [
          link.sources[0],
          { ...link.sources[1], excerpt: "A passage mentioning someone else." },
        ],
      })
    ).submitted,
    0,
  );
  const ready = await run(true, link);
  assert.equal(ready.submitted, 1);
  assert.equal((await run(true, link)).submitted, 0);
  const { rows } = await db.query("SELECT id,status FROM packets");
  assert.deepEqual(rows, [{ id: ready.links[0].packet, status: "pending" }]);
  assert.equal(
    (await db.query("SELECT id FROM published_people")).rows.length,
    0,
  );
});

test("linked HTML preserves embedded trees and separates body text from scripts and navigation", () => {
  const tree = structured(
    '<html><head><script type="application/json">{"people":[{"id":"t","name":"Test Person"}]}</script></head><body>Other</body></html>',
  );
  assert.equal(tree.people[0].name, "Test Person");
  const { prose } = structured(
    '<title>Page title</title><nav>Home</nav><p>Test &amp; Family</p><script>throw Error("ignored")</script><p>Vilna</p><footer>Contact</footer>',
  );
  assert.equal(prose, "Test & Family Vilna");
});
