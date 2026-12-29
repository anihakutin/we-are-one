# We Are One — a documented global family tree

Proposed product and engineering plan • Vercel + Neon Postgres

## What a contributor sees

Anyone researching Jewish family history can submit a tree privately, including relatives from other backgrounds. A contributor can ask “How am I connected to this ancestor?” and inspect a generation-by-generation proof report. Each step shows the exact relationship claimed, records consulted, relevant passages or permitted citations, the reasoning connecting the people, unresolved issues and the review date. A gap shows the next record to seek. Preserve disconnected branches until evidence connects them.

The project documents kinship. It does not certify religious status, infer Jewish identity from ancestry or names, or require contributors to prove membership. Community affiliation recorded in a historical document is a separate sensitive claim with its own context and access policy.

## Proof standard

Use the [Board for Certification of Genealogists' Genealogical Proof Standard](https://bcgcertification.org/ethics-standards/) as the review framework. Apply it to a specific question, such as whether the Rivka named in a marriage entry is the mother of the Leah in a birth register. Require a reviewable proof packet for every accepted parent–child link and every identity consolidation.

| Review requirement | What the reviewer must establish |
| --- | --- |
| Reasonably exhaustive research | Log relevant jurisdictions, record sets, coverage, variants, dates searched, results and gaps. Explain why the search addresses plausible alternatives. A missing entry is meaningful only if the record should exist and the search covered it. |
| Complete citations | Record creator, repository, collection, register, jurisdiction, date, volume, page or image, entry number and access information as applicable. Identify exactly what was inspected. Preserve the relevant transcription and translation separately where permitted. |
| Analysis and correlation | Identify informant and knowledge when known, timing, original versus derivative source, and whether information directly or indirectly answers the question. Tie each endpoint to the correct individual across records. Test competing same-name families. |
| Conflict resolution | Record contradictory evidence alongside supporting evidence. Explain each material discrepancy with citations. An unresolved material contradiction blocks acceptance. |
| Written conclusion | Explain why the evidence establishes this particular relationship and its type, what alternatives were ruled out, and residual uncertainty. Sign and version the decision. |

### Proposed launch policy

* Require documentary evidence for every accepted link. A GEDCOM assertion, online tree, family memory, name match or AI output alone remains a lead. Reviewers inspect the cited record or verifiable archival reproduction. An index alone is a lead for the pilot.
* Ordinarily require two independent documentary lines bearing on the link, including evidence identifying the parties. A scan, its transcript and three sites indexing it represent one underlying record. Different documents can repeat the same informant's error. Record both source lineage and information dependence. Unknown independence requires investigation.
* The two-line threshold is a project safeguard, not a rule of the Genealogical Proof Standard. Where registers were lost, allow a written indirect proof from independent surviving records, with two specialist approvals. No single-source waiver in the pilot. Preserve promising incomplete claims privately and revisit as new collections become available.
* Record biological, adoptive, legal, step, guardian and unspecified relationships separately. A document naming a legal parent does not establish genetic parentage. Show the relationship type on each step. Never traverse an unspecified or adoptive link when reporting specifically biological ancestry.
* Verify continuity at each generation. The child in one record must be demonstrated to be the same individual as the parent in the next. A path qualifies only if every link and intervening identity decision is current, accepted, appropriate to the question and visible to the requester. Return the last supported step and a gap if proof fails. Never bypass a gap with a confidence score.

### Example review, entirely fictional

A birth entry identifies Leah's mother as Rivka Weiss. Leah's marriage entry identifies her mother as Rebecca Weiss. A birth index repeats the first entry. Compare Leah's birth date, locality, father, spouse and witnesses, inspect the original entries and assess who supplied each detail. The index adds no independent evidence. If two local couples fit, retain both candidates and request a record that distinguishes them.

Even if the mother–daughter link is approved, a gravestone reading “Rivka daughter of Moshe” does not connect her to a particular Moshe Weiss. A reviewer must identify the buried Rivka and independently establish her father's identity. The report stops at Rivka pending that evidence. A confirmed earlier branch can remain separate.

Preserve Hebrew, Yiddish, Ladino, Cyrillic and Latin forms as written. Keep derived transliterations searchable separately. Account for maternal surnames, patronymics, changing borders, historical place names, Hebrew sunset boundaries and Julian/Gregorian dates. Distinguish birth from registration or circumcision. Assess informants in testimony and the context of Holocaust-era records. Disappearance or a failed search never establishes death.

## From submission to publication

1. **Private intake.** Authenticate contributors, record permission for research and separately for sharing, offer manual entry, GEDCOM and evidence bundle v1. Preview exclusions before upload. Use short-lived signed uploads to private object storage. Quarantine files, enforce byte and record limits, scan uploads and block embedded links from automatic fetching. Accept no untrusted executable content.
2. **Stage and validate.** Queue resumable parsing. Namespace imported IDs by workspace and submission. Preserve raw values subject to retention limits. Return counts of imported, unsupported and invalid records with line numbers. Check references, cycles, implausible chronology and missing citations. Keep concerns distinguishable from hard errors. Importing never writes directly to the shared graph.
3. **Find candidates.** Search overlapping indexed groups by historical locality, date interval, name variants, relatives and scoped archive identifiers. Include alternate searches for migrants and changed names. Rank a bounded shortlist, show discriminating evidence and counterevidence. Keep an explicit “different people” decision. Never infer identities by name or automatically merge a high score.
4. **Build proof packets.** Group evidence by underlying record, surface duplicate claims and contradictions, suggest next searches. Optional OCR and translation produce drafts tied to the source image. A person verifies the extracted text. Software may return incomplete packets, reuse an unchanged existing decision by exact version reference, and route work by language or locality.
5. **Review.** A trained reviewer independent of the submitter approves ordinary documented links. Require two distinct independent reviewers for identity merges, indirect proofs, disputed decisions and changes affecting many descendants. Exclude submitters and conflicted reviewers. Disagreement goes to adjudication. Request evidence, defer, reject or accept with reasons. Never approve a whole uploaded tree at once.
6. **Commit.** Bind votes to immutable packet versions. Recheck current versions, access, reviewer independence and graph invariants in a serializable transaction with retry. Reject self-links and directed ancestry cycles, including those introduced by merges. Shared ancestors through multiple paths are valid. Preserve original IDs, redirects and change history for reversible splits. Write an outbox event atomically.
7. **Release separately.** Create an allowlisted read model from reviewed, authorized historical material only. Review citations for rights and redaction. Suppress living and unknown-status individuals, connecting edges, private submitter details and indirect disclosures. An accepted private conclusion may remain private indefinitely.
8. **Correct.** Accept documented challenges. Suspend affected conclusions when credible contradictory evidence arises. Invalidate dependent path reports and search results immediately via version checks, then rebuild asynchronously. Re-review downstream conclusions that relied on a split or withdrawn source. Preserve independent conclusions. Provide an appeal route and notify affected contributors privately.

## Deployment and data model

Use a Next.js application on Vercel for contributor workspaces, review queues, proof reports and authenticated APIs. Use a managed durable queue with retries, leases and a dead-letter queue. Run bounded idempotent jobs on Vercel Functions. Move sustained large-file parsing or OCR to an isolated worker if measured execution or memory exceeds function limits. Upload directly to private storage, keeping binaries out of Postgres and request bodies. Use separate synthetic-only preview environments.

Use Neon Postgres as the system of record. Start with one write region near compute, pooled application connections and a restricted direct migration connection. Keep database credentials server-side. Use distinct roles for intake, review, publication and reads. Enforce workspace isolation with row-level security, transaction-local identity and non-owner roles. Test for leakage across pooled connections.

| Logical tables | Key invariant |
| --- | --- |
| workspaces, memberships, submissions, import_rows, jobs | Unique submission idempotency key per workspace. Unique import row per submission and external ID. Retries resume safely. |
| artifacts, source_records, source_derivations, citations, searches | Separate file hashes from logical source identity and record provenance. Restrict hash lookup to authorized contexts. |
| people, names, places, events, record_mentions | Stable opaque identifiers. Original spellings, scripts and date intervals survive normalization. |
| claims, relationship_claims, identity_decisions, evidence_links | Typed, versioned assertions. Evidence supports, contradicts or provides context. Each link points to an exact citation. |
| proof_packets, dependencies, reviews, change_sets, redirects | Unique reviewer per packet version. Track evidence and identity dependencies. Keep decisions auditable without copying private content into logs. |
| accepted_edges, release_people, release_edges, release_citations, outbox | Separate accepted and publishable projections. Both endpoints must qualify. Only the release role can update release tables. |

### Capacity and operational gates

Use synthetic data to test 10 million people, 18 million parent links, 100 million claims and 200 million evidence links as planning assumptions. Measure actual table and index sizes, compute costs, queue lag and restore time before setting a budget.

* Index accepted edges in both directions, evidence by claim and source, dependency lookups by input version, and open review tasks by language, priority and age. Use normalized name indexes and Postgres trigram search for candidate retrieval. Measure recall on labeled hard cases. Avoid all-pairs comparison.
* Fetch a small neighborhood on demand with depth, node, time and access limits. Use indexed recursive queries with cycle protection. Run expensive path searches asynchronously. Do not materialize every ancestor pair. Return “search incomplete” on limits. Never approve a cycle check that timed out.
* Batch staging writes, checkpoint chunks, cap per-workspace concurrency and apply backpressure. Partition high-volume import and history tables only when measurements justify it. Test concurrent merges, retries, stale votes, common surnames and pedigree collapse.
* A hypothetical 10,000 new links per day at six minutes per first review requires 1,000 reviewer-hours daily before second reviews. Limit pilot intake to measured capacity. Deduplicate identical work, prioritize complete packets, support regional reviewer teams and track backlog age, disagreement, reversals and audited error rates. Maintain the same proof threshold as volume grows.
* Pilot performance targets under a documented test load of 100 concurrent readers and 10 active imports are p95 below 500 ms for a bounded two-generation view and below one second for candidate retrieval. Report cold starts separately. These are proposed targets, not measured results.

## Privacy and governance before real uploads

Participation itself can reveal sensitive ancestry. Default to private, invite-only access during the pilot. Minimize living relatives' data, redact locally where possible and keep living-person connections out of cross-workspace matching. Never expose hidden relatives through counts, autocomplete, cached paths or exports. Require reviewer MFA, scoped assignments, access logs, rate limits and anti-scraping controls. Keep names, file contents and sensitive queries out of telemetry. Disable shared caching for private responses.

Before accepting real families, complete privacy and security review for relevant jurisdictions, including lawful processing of sensitive data about noncontributors and minors, archive permissions, retention and deletion, withdrawal, backups, incident response and abuse reports. Test restoration and deletion propagation. Start with citations only for restricted archives. Do not send private material to AI providers by default.

## Implementation order

1. **Foundation.** Keep we-are-one as the application repository. The upstream [genealogy research skill at 31ba1e5](https://github.com/anihakutin/genealogy-research-skill/tree/31ba1e5084fdb5dc8f1ca90cada5396ddd9f9793) provides a private workspace contract, examples, Python checks and a design reference. Confirm reuse rights before copying or distributing upstream material. Add a versioned import adapter. Treat submitted review flags as untrusted. The upstream GEDCOM auditor reads a whole file and supports triage only. Build a streaming importer with explicit format support and diagnostics.
2. **First vertical slice.** Use synthetic families. Import two overlapping trees, deduplicate a copied source, distinguish namesakes, approve one documented link, leave the next unresolved and display the proof report. Demonstrate a contested merge and rollback. No public data.
3. **Private pilot.** Add reviewer training and adjudication, security and rights checks, multilingual fixtures, operational monitoring and recovery drills. Prove that forged approval flags, duplicate votes, stale evidence, private edges and revoked publications cannot pass.
4. **Controlled expansion.** Run the scale tests, calibrate reviewer capacity, and open submissions gradually. Publish only eligible historical projections after privacy review. Keep identity merges and new lineage decisions under human review.
