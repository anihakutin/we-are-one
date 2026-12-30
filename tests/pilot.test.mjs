import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { readGedcom } from "../lib/gedcom.mjs";
import {
  submit,
  packet,
  review,
  dashboard,
  candidates,
  ancestors,
  latest,
} from "../lib/pilot.mjs";
const data = () => ({
  id: crypto.randomUUID(),
  publish: true,
  deceased: true,
  deathEvidence: {
    parent: "Death register record filing of mother number 418",
    child: "Burial register record number 821 chapter 4",
  },
  kind: "recorded parent",
  parent: { name: "Rivka Rosen", born: 1886, place: "Kovno" },
  child: { name: "Miriam Levin", born: 1910, place: "New York" },
  sources: [
    {
      root: "NY 1910 84",
      citation: "Births, book 12, row 84",
      excerpt: "Rivka is mother of Miriam, statement by Samuel",
    },
    {
      root: "NY 1934 206",
      citation: "Marriages book 8, row 206",
      excerpt: "Miriam gives her mother as Rebecca Rosen",
    },
  ],
  research:
    "Compared both original entries and checked alternate names, dates, places and other families.",
});
test("GEDCOM imports remain independent and unverified", async () => {
  const [a, b] = await Promise.all(
    ["levin", "rosen"].map(async (n) =>
      readGedcom(await readFile("public/" + n + ".ged", "utf8")),
    ),
  );
  assert.equal(a.links.length, 3);
  assert.equal(b.links.length, 1);
  assert.equal(a.people[3].name, b.people[1].name);
  assert.deepEqual(b.links[0], { parent: "@I1@", child: "@I2@" });
  assert.throws(() => readGedcom("0 @I@ INDI\n0 @I@ INDI"));
  assert.equal(
    readGedcom("0 @A@ INDI\n0 @F@ FAM\n1 HUSB @B@\n1 CHIL @A@").warnings.length,
    1,
  );
});
test("repeated evidence, impossible years and forged approvals fail validation", () => {
  const p = data();
  assert.throws(() => packet.parse({ ...p, status: "approved" }));
  assert.throws(() => packet.parse({ ...p, synthetic: true }));
  assert.throws(() => packet.parse({ ...p, publish: false }));
  assert.throws(() => packet.parse({ ...p, deceased: false }));
  assert.throws(() => packet.parse({ ...p, deathEvidence: undefined }));
  assert.throws(() => packet.parse({ ...p, child: p.parent }));
  p.sources[1].root = "ny-1910-84";
  assert.throws(() => packet.parse(p));
});
test("transactional review, separation of duties and chain through shared identity", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const sql = await readFile("scripts/schema.sql", "utf8");
  await db.exec(sql);
  await db.exec(sql);
  const p = data();
  await submit(db, "owner", p);
  await submit(db, "owner", p);
  assert.equal((await dashboard(db, "owner", true)).queue.length, 0);
  assert.equal((await dashboard(db, "owner", false)).mine.length, 1);
  assert.equal((await dashboard(db, "other", false)).mine.length, 0);
  const vote = (
    id,
    actor,
    verdict = "approve",
    allowed = true,
    checked = true,
  ) =>
    db.transaction((tx) =>
      review(tx, actor, allowed, {
        id,
        verdict,
        checked,
        conclusion:
          "Compared all documentary evidence, source independence and conflicts.",
      }),
    );
  await assert.rejects(vote(p.id, "owner"));
  await assert.rejects(vote(p.id, "untrusted", "approve", false));
  await assert.rejects(vote(p.id, "a", "approve", true, false));
  assert.equal((await vote(p.id, "a")).status, "pending");
  await assert.rejects(vote(p.id, "a"));
  assert.equal((await candidates(db, "Rivka Rosen", 1886)).length, 0);
  assert.equal((await vote(p.id, "b")).status, "approved");
  await assert.rejects(vote(p.id, "c"));
  const [m] = await candidates(db, "miriam levin", 1911);
  const [r] = await ancestors(db, m.id);
  assert.equal(r.name, "Rivka Rosen");
  assert.deepEqual(Object.keys(r).sort(), [
    "born",
    "id",
    "kind",
    "name",
    "place",
  ]);
  assert.equal((await latest(db)).length, 1);
  assert.equal(JSON.stringify(await latest(db)).includes("sources"), false);
  await db.query(
    "UPDATE packets SET data= data || '{\"synthetic\":true}'::jsonb WHERE id=$1",
    [p.id],
  );
  assert.deepEqual(await latest(db), []);
  assert.deepEqual(await candidates(db, "Miriam Levin", 1910), []);
  assert.deepEqual(await ancestors(db, m.id), []);
  await db.query("UPDATE packets SET data=data-'synthetic' WHERE id=$1", [
    p.id,
  ]);
  const q = {
    ...data(),
    child: { ...p.parent, existing: r.id },
    parent: { name: "Leah Rosen", born: 1860, place: "Vilna" },
  };
  await submit(db, "owner", q);
  await vote(q.id, "a", "hold");
  assert.deepEqual(await ancestors(db, r.id), []);
  await assert.rejects(vote(q.id, "b"));
  q.id = crypto.randomUUID();
  await submit(db, "owner", q);
  await vote(q.id, "a");
  await vote(q.id, "b");
  const [l] = await ancestors(db, r.id);
  assert.equal(l.name, "Leah Rosen");
  const graph = await neighborhood(db, m.id);
  assert.equal(graph.length, 3);
  assert.equal(graph.find((p) => p.id === r.id).parents[0].id, l.id);
  assert.ok(!JSON.stringify(graph).includes("excerpt"));
  assert.equal((await neighborhood(db, l.id)).length, 2);
  assert.deepEqual(await ancestors(db, l.id), []);
});

import { verifiedEmail, permissions, manage } from "../lib/access.mjs";
test("a verified primary email is required even for public access", () => {
  const user = {
    primaryEmailAddress: {
      emailAddress: "Alice@Example.org",
      verification: { status: "unverified" },
    },
  };
  assert.equal(verifiedEmail(user), null);
  assert.equal(verifiedEmail(null), null);
  assert.equal(
    verifiedEmail({
      primaryEmailAddress: {
        emailAddress: "test+clerk_test@example.org",
        verification: { status: "verified" },
      },
    }),
    null,
  );
  user.primaryEmailAddress.verification.status = "verified";
  assert.equal(verifiedEmail(user), "alice@example.org");
});
test("only administrators can grant, change or revoke roles and the owner is protected", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile("scripts/schema.sql", "utf8"));
  const owner = "owner@example.org",
    admin = "admin@example.org",
    reader = "reader@example.org";
  const grant = (actor, email, role) =>
    db.transaction((tx) =>
      manage(tx, { id: actor, email: actor }, owner, "assign", { email, role }),
    );
  const access = (email, id = email) => permissions(db, id, email, owner);
  assert.equal((await access(reader)).reviewer, false);
  await assert.rejects(grant(reader, reader, "admin"));
  await assert.rejects(
    manage(db, { id: reader, email: reader }, owner, "staff"),
  );
  await grant(owner, admin.toUpperCase(), "admin");
  assert.equal((await access(admin)).admin, true);
  assert.equal((await access(admin, "recycled")).admin, false);
  await grant(admin, reader, "reviewer");
  assert.equal((await access(reader)).reviewer, true);
  assert.equal((await access(reader)).admin, false);
  await assert.rejects(grant(reader, admin, "remove"));
  await assert.rejects(grant(admin, owner, "remove"));
  await assert.rejects(grant(admin, admin, "reviewer"));
  await grant(admin, reader, "remove");
  assert.equal((await access(reader)).reviewer, false);
  await grant(owner, admin, "reviewer");
  assert.equal((await access(admin)).admin, false);
  assert.equal((await db.query("SELECT * FROM staff_events")).rows.length, 4);
});

import { neighborhood } from "../lib/branches.mjs";
import { exampleTree, layout, relatives } from "../lib/diagram.mjs";
test("chart slots preserve missing branches and siblings stay out of ancestry", () => {
  const nodes = layout(exampleTree, "0", 4);
  assert.equal(nodes.length, 15);
  assert.equal(nodes[3].person.name, "David Levin");
  assert.equal(
    nodes.some((n) => n.person?.id === "15"),
    false,
  );
  assert.equal(relatives(exampleTree, "0").length, 5);
  assert.equal(layout(exampleTree, "16", 3).filter((n) => !n.person).length, 3);
});
test("moderation protects owner, published records and revisions", async (t) => {
  const { moderate, revise } = await import("../lib/pilot.mjs");
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile("scripts/schema.sql", "utf8"));
  const p = data(),
    q = data(),
    replacement = data();
  for (const x of [p, q]) await submit(db, "owner", x);
  const change = (id, action, actor = "staff", allowed = true) =>
    db.transaction((tx) => moderate(tx, actor, allowed, { action, id }));
  await assert.rejects(change(p.id, "delete", "owner"));
  await assert.rejects(change(p.id, "archive", "guest", false));
  await change(p.id, "archive");
  assert.equal((await dashboard(db, "staff", true)).archived.length, 1);
  assert.equal((await dashboard(db, "staff", false)).archived.length, 0);
  await change(p.id, "restore");
  const vote = (id, verdict, actor) =>
    db.transaction((tx) =>
      review(tx, actor, true, {
        id,
        verdict,
        checked: true,
        conclusion: "Detailed original documents need additional comparison.",
      }),
    );
  await vote(p.id, "approve", "first");
  await change(p.id, "delete");
  assert.deepEqual(
    (await db.query("SELECT data FROM packets WHERE id=$1", [p.id])).rows,
    [{ data: {} }],
  );
  await assert.rejects(change(p.id, "restore"));
  await vote(q.id, "approve", "first");
  await vote(q.id, "hold", "second");
  const edit = (actor) =>
    db.transaction((tx) => revise(tx, actor, { id: q.id, replacement }));
  await assert.rejects(edit("other"));
  await edit("owner");
  await assert.rejects(edit("owner"));
  assert.equal(
    (await vote(replacement.id, "approve", "third")).status,
    "pending",
  );
  assert.equal(
    (await vote(replacement.id, "approve", "fourth")).status,
    "approved",
  );
  await assert.rejects(change(replacement.id, "delete"));
  assert.equal(
    (await db.query("SELECT * FROM moderation_events")).rows.length,
    4,
  );
});

test("private draft progress, scoped reviewer lists, staff counts and public search", async (t) => {
  const { submitDraft, enqueue, processOne, inbox, readImport } =
    await import("../lib/imports.mjs");
  const { reviewPage, overview } = await import("../lib/staff.mjs");
  const { searchPeople, revise } = await import("../lib/pilot.mjs");
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile("scripts/schema.sql", "utf8"));
  const p = data(),
    id = crypto.randomUUID();
  await enqueue(db, "owner", {
    id,
    mode: "agent",
    source: JSON.stringify({
      people: [
        { id: "p", ...p.parent },
        { id: "c", ...p.child, parents: ["p"] },
      ],
    }),
    ai: false,
    consent: true,
  });
  await processOne(db);
  const send = (user, position = 0) =>
    db.transaction((tx) => submitDraft(tx, user, { data: p, id, position }));
  await assert.rejects(send("other"));
  await assert.rejects(send("owner", 3));
  await send("owner");
  assert.equal((await inbox(db, "owner"))[0].pending, 1);
  const page = (user, queue = "eligible", reviewer = true) =>
    reviewPage(db, user, { reviewer }, { queue, page: 0 });
  await assert.rejects(page("guest", "eligible", false));
  await assert.rejects(overview(db, "guest", {}));
  assert.equal((await page("owner")).items.length, 0);
  assert.equal((await page("first")).items.length, 1);
  const reviewIt = (packet, who, verdict) =>
    db.transaction((tx) =>
      review(tx, who, true, {
        id: packet,
        checked: true,
        verdict,
        conclusion: "Compare both certificates with the original register.",
      }),
    );
  await reviewIt(p.id, "first", "hold");
  const replacement = data();
  await db.transaction((tx) => revise(tx, "owner", { id: p.id, replacement }));
  assert.equal(
    (await readImport(db, "owner", id)).links[0].packet,
    replacement.id,
  );
  await reviewIt(replacement.id, "first", "approve");
  assert.equal(
    (await page("first", "second")).items[0].data.sources,
    undefined,
  );
  assert.equal((await page("second", "second")).items[0].approvals, 1);
  const search = (query, born = null) => searchPeople(db, { query, born });
  assert.equal((await search("Levin")).length, 0);
  await reviewIt(replacement.id, "second", "approve");
  assert.equal((await inbox(db, "owner"))[0].approved, 1);
  assert.equal((await search("Levin York")).length, 1);
  assert.equal((await search("Kovno", 1887)).length, 1);
  assert.equal((await search("Levin", 1800)).length, 0);
  const stats = await overview(db, "staff", { admin: true });
  assert.equal(Number(stats.counts.people), 2);
  assert.equal(Number(stats.counts.links), 1);
});
