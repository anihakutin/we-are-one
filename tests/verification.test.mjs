import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { normalize } from "../lib/extract.mjs";
import { attachCatalog, recordURL } from "../lib/catalog.mjs";
import { verifyCatalog } from "../lib/verify.mjs";
import { enqueue, processOne, inbox, readImport } from "../lib/imports.mjs";
import { readRecord } from "../lib/record-reader.mjs";

const tree = () => ({
  people: [
    {
      id: "p",
      name: "Rachel Example",
      born: 1800,
      place: "Kovno",
      source: "s1",
    },
    {
      id: "c",
      name: "Sarah Example",
      born: 1830,
      place: "Vilna",
      parents: ["p"],
      source: "s1",
    },
  ],
  sources: [
    {
      id: "s1",
      name: "First register",
      url: "https://records.example.org/birth",
      status: "Verified",
    },
    {
      id: "s2",
      name: "Second register",
      url: "https://records.example.com/marriage",
      status: "Record summary",
    },
  ],
  facts: [{ id: "event", person: "c", note: "Marriage details", source: "s2" }],
});
const first =
  "Birth entry BR-111 Rachel Example mother of Sarah Example, births 1800 Kovno and 1830 Vilna. Rachel Example died in 1885, born 1800 in Kovno.";
const second =
  "Marriage record MR-222 Sarah Example daughter of Rachel Example, born in 1830 Vilna and 1800 Kovno respectively. Sarah Example died in 1900, born in 1830 Vilna.";
const resource = (url, body, type = "text/html") => ({
  bytes: Buffer.from(body),
  type,
  finalURL: url,
});
const fetcher = async (url) =>
  resource(url, url.endsWith("birth") ? first : second);
function build(raw = tree()) {
  const draft = normalize(raw);
  attachCatalog(draft, raw);
  return draft;
}
test("person and fact source IDs resolve. An independent URL alone cannot make a record original", async () => {
  const draft = build();
  assert.deepEqual(draft.people[1].sourceIds, ["s1", "s2"]);
  await verifyCatalog(draft, fetcher);
  const link = draft.links[0];
  assert.equal(link.assessment.ready, true);
  assert.equal(link.documents.sources[0].root, "BR-111");
  assert.match(link.documents.sources[1].citation, /records.example.com/);
  assert.equal(link.packet, undefined);
  for (const copy of [
    first,
    second.replace("MR-222", "BR-111"),
    second.replace("daughter of", "possibly daughter of"),
    second.replace("daughter of", "mother of"),
  ]) {
    const d = build();
    await verifyCatalog(d, async (url) =>
      resource(url, url.endsWith("birth") ? first : copy),
    );
    assert.ok(!d.links[0].assessment.ready);
  }
});
test("declared status, source notes, scripts, scans, family testimony, and names alone cannot verify a link", async () => {
  const raw = tree();
  raw.sources[0].note = first;
  raw.sources[1].status = "Family";
  raw.sources.push(
    { id: "s3", url: "https://records.example.com/photo.jpg" },
    { id: "s4", url: "http://localhost" },
    { id: "s5", note: second },
    { id: "s6", url: "https://records.example.com/marriage#top" },
  );
  const d = build(raw);
  let requests = 0;
  await verifyCatalog(d, async (url) => {
    requests++;
    if (url.endsWith("jpg")) return resource(url, first, "image/jpeg");
    if (url.endsWith("birth"))
      return resource(
        url,
        "<body><script>" +
          first +
          "</script>Rachel Example and Sarah Example</body>",
      );
    return fetcher(url);
  });
  assert.equal(requests, 3);
  assert.deepEqual(
    d.catalog.sources.map((s) => s.check),
    ["read", "read", "scan", "unsafe", "offline", "read"],
  );
  assert.equal(d.links[0].assessment.supported, 0);
  assert.ok(!d.links[0].documents);
  assert.equal(recordURL("https://example.org/record?token=private"), "");
  assert.equal(
    (
      await readRecord("https://example.org", async () => {
        throw Error();
      })
    ).check,
    "unavailable",
  );
  assert.equal(
    (
      await readRecord("https://example.org", async (url) =>
        resource(url, "<body>Access denied</body>"),
      )
    ).check,
    "blocked",
  );
});
test("a background batch resumes without another tree download. Only explicit authorization can send a checked link to review", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(await readFile("scripts/schema.sql", "utf8"));
  for (const autoSubmit of [false, true]) {
    const raw = tree(),
      id = crypto.randomUUID();
    for (let i = 0; i < 31; i++)
      raw.sources.push({
        id: "x" + i,
        url: "https://records.example.net/" + i,
      });
    let calls = 0;
    const root = async () => {
      calls++;
      return JSON.stringify(raw);
    };
    await enqueue(db, "owner", {
      id,
      mode: "link",
      source: "https://tree.example.org",
      ai: false,
      consent: true,
      autoSubmit,
    });
    await processOne(db, null, root, id, fetcher);
    const job = (await inbox(db, "owner")).find((j) => j.id === id);
    assert.equal(job.checks.pending, 1);
    assert.equal(job.status, "queued");
    assert.equal((await db.query("SELECT id FROM packets")).rows.length, 0);
    await processOne(db, null, root, id, fetcher);
    assert.equal(calls, 1);
    const draft = await readImport(db, "owner", id);
    assert.equal(draft.catalog.summary.ready, 1);
    assert.equal(draft.submitted, Number(autoSubmit));
    assert.equal(
      (await db.query("SELECT id FROM published_people")).rows.length,
      0,
    );
  }
});

test("text PDF records keep their page text after cleanup", async () => {
  const line = "BT /F1 12 Tf 20 20 Td (A fictional birth register) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 600 600] /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${line.length} >>\nstream\n${line}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n",
    table = "xref\n0 6\n0000000000 65535 f \n";
  objects.forEach((s, i) => {
    table += String(pdf.length).padStart(10, "0") + " 00000 n \n";
    pdf += i + 1 + " 0 obj\n" + s + "\nendobj\n";
  });
  pdf +=
    table +
    "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
    pdf.length +
    "\n%%EOF";
  const result = await readRecord("https://example.org", async (url) =>
    resource(url, pdf, "application/pdf"),
  );
  assert.deepEqual(result.pages, ["A fictional birth register"]);
});
