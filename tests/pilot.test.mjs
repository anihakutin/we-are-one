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
} from "../lib/pilot.mjs";
const data = () => ({
  id: crypto.randomUUID(),
  synthetic: true,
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
  assert.throws(() => packet.parse({ ...p, synthetic: false }));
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
  assert.equal(r.conclusions.length, 2);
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
  assert.deepEqual(await ancestors(db, l.id), []);
});

import { verifiedMember } from "../lib/access.mjs";
test("email access requires Clerk verification of the exact primary address", () => {
  const user = {
    primaryEmailAddress: {
      emailAddress: "Pilot@example.org",
      verification: { status: "unverified" },
    },
  };
  const list = "member@example.org, pilot@example.org";
  assert.equal(verifiedMember(user, list), false);
  user.primaryEmailAddress.verification.status = "verified";
  assert.equal(verifiedMember(user, list), true);
  assert.equal(verifiedMember(user, "pilot@example.org.fake"), false);
  assert.equal(verifiedMember(null, list), false);
  assert.equal(verifiedMember(user, undefined), false);
});
