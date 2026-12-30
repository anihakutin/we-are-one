# We Are One

An interactive public demo of documented Jewish ancestry and a shared historical tree for verified email accounts. The original illustration and synthetic portrait sheet were generated for this demo. The upstream genealogy research skill informed the workflow. No upstream code or family data is included.

## Deploy from GitHub

1. In [Vercel New Project](https://vercel.com/new), select the team and import `anihakutin/we-are-one`. If it is missing, configure the Vercel GitHub App for this repository. Use the root directory, Next.js preset, Node 24 and default build settings. Deploy. The public demo works without secrets. If needed, review Deployment Protection before sharing the production URL.
2. In the project’s **Storage** tab, create or connect **Neon Postgres** through the Marketplace. Pick a region near the Vercel Function region and a dedicated database. Connect only the intended environment. Check **Settings → Environment Variables** for the pooled `DATABASE_URL`. If the integration added a prefix, set the expected name to that pooled URL. Keep TLS enabled.
3. Open the connected database in Neon. In **SQL Editor**, select the correct branch and database, paste [scripts/schema.sql](scripts/schema.sql) and run it. The schema is idempotent. This path requires no migration credentials in Vercel or chat.
4. Connect [Clerk](https://dashboard.clerk.com/) with open registration and email verification. Use production keys and a verified custom domain for a public rollout. Require MFA for staff. Use separate databases and keys for preview and development.
5. In Vercel **Settings → Environment Variables**, set the following for Production and redeploy. Never commit credentials or staff addresses.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Neon pooled connection |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | Clerk browser key |
| CLERK_SECRET_KEY | Clerk server key |
| OWNER_EMAIL | Protected owner’s verified primary address, stored as a sensitive variable |
| ENABLE_PILOT | Set to `true` to enable sign-in and submissions. This legacy flag no longer gates membership. |

## Dashboard

* **/dashboard** — Signed-in users see their private imports and processing status. Clerk controls session persistence and expiry across routes. Login and registration return to the requested page, with the public tree as the default.
* **/dashboard/import** — Paste an authorized agent JSON export, GEDCOM text, or a public HTTPS link. Imports stay private. Open the draft to inspect connections and send documented links for review. Opting into automatic submission authorizes the worker to send eligible links to reviewers. It never publishes people directly.

* **/admin** — The owner and administrators assign a reviewer or administrator by email. The role binds to that person’s verified primary email and Clerk ID on first use. Assignments do not send email. Administrators can review and manage staff. No administrator can edit the owner or their own role. Changes are audited and checked on each API request. Removing staff access leaves ordinary access in place.
* **/dashboard/submit** — Any verified member can submit one documented link at a time for deceased people. Check for existing identities, provide death citations and two independent records, and consent to publication. Each account can submit up to 50 links per rolling day. **My submissions** shows the latest 50 submissions.
* **Review** — Two distinct reviewers other than the submitter must check identities, records, death evidence, conflicts and publication rights. Reviewers may request revisions, archive and restore, or delete pending submissions. Revision creates a new packet requiring two fresh approvals. Deletion removes evidence and votes, retains a minimal audit record and leaves private imports intact.
* **/dashboard/tree** — Anyone with a verified primary email can browse recent approved links and search by name, surname or place with an optional birth year. Only names, birth years, birthplaces and relationship types are shared. Raw evidence, reviewer reasoning, contributor emails, unapproved submissions and legacy fictional packets stay out of the public views. The separate fictional demo is available without sign-in.

## Automatic submission

Run the idempotent `scripts/schema.sql` before deployment. The structured export accepts a `links` array with local `parent` and `child` IDs, relationship `kind`, two `sources` (each with `root`, `citation` and `excerpt`), `deathEvidence` with parent and child citations, and a `research` summary. Automatic submission requires the contributor’s explicit authorization, both birth years and places, chronological consistency and two distinct excerpts naming both people. Variant spellings and indirect evidence remain available for manual preparation. A flag in an import cannot grant consent. Processing checks completeness and duplication. Reviewers verify the original documents, the independence of the sources and the actual identities.

## Linked source checks

Structured JSON and Family Folio imports can contain a top-level `sources` array (id, name, status, note, root and url) and `facts` (person, source, note, date). Person and relationship references use `source` or `sourceIds`. The importer resolves IDs locally, retains unassigned facts for inspection and shows the original labels separately from retrieval results. The worker fetches up to 200 distinct public HTTPS URLs in batches of 32, with at most four requests at once and one per hostname per batch at a time. It pins public DNS addresses on every hop. It never signs in, runs page scripts, follows arbitrary page links, or sends linked documents to the extraction model. The cron worker resumes incomplete batches from the private import result.

For text, static HTML and the first 15 text pages of PDFs, the worker looks for explicit English parentage statements, names, birth years and places in the passage, distinct record locators and evidence of each death. It retains matching excerpts, document hashes and check dates. It flags ambiguity and checks for duplicate records. These heuristic checks cannot establish source independence, reconcile spelling variants or read image scans. Inaccessible links, notes, family claims, leads and unsupported record formats require human inspection. Only a contributor-authorized link may move to the two-person review queue. Private source data stays out of the published tree.

## Background processing

Set a random sensitive CRON_SECRET in Vercel. The API commits each import to Neon before scheduling work with Next.js after(). Vercel Cron calls /api/import-worker every five minutes to recover queued or abandoned jobs. A database lease prevents a stale worker from replacing the result. Raw input is cleared on completion. The account limit is ten imports per rolling day, each with up to 2,500 people and 10,000 references.

The parser accepts JSON with a people array containing id, name, born, place, parents (IDs) and source. Embedded Family Folio literal data is read without running scripts. Link fetching checks every hop and pins a public IPv4 address. For unstructured text only, members can consent to DeepSeek V4 Flash processing through Vercel AI Gateway using Vercel OIDC. The limit is 24,000 input characters and 5,000 output tokens. No model can publish records or vote.

## Local development

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm test` for parser, validation and transactional PGlite tests. Run `node tests/browser.mjs` against a running demo with Chromium installed (override CHROMIUM_PATH and TEST_URL as needed). Use `npm run build` and `npm start` for a production build. Optional local schema installation uses `npm run db:setup` with DATABASE_URL_UNPOOLED in an ignored .env.local. The SQL Editor route above avoids that variable entirely.

## Boundaries

The agent starter copies text only. The prompt itself never uploads a file or submits data. Human reviewers must actually check documents and rights. Software cannot establish historical truth or reliably detect sensitive details in free text. Before promoting broad adoption, verify live authentication and email delivery, complete privacy and retention review, implement withdrawal and correction workflows, and run abuse, load and backup recovery tests. See the [architecture proposal](docs/global-tree-proposal.md).

## Attribution

The Claude, OpenAI and Grok marks are from @lobehub/icons-static-svg 1.107.0 ([MIT](public/agents/LICENSE)). Trademarks belong to their respective owners. The copyable prompt works independently of these services.

## Tree navigation

[Explore the fictional fan chart](https://jewishfamilytree.org/#demo-tree/0) without an account. For approved profiles, [open the shared tree](https://jewishfamilytree.org/dashboard/tree) and pick a recent link or search by name, surname or place with an optional birth year. Choose a person to inspect their profile, then center on them to move to another branch. The profile also links to children, siblings and additional parents. Use Tree or Fan, change the generation count, zoom or drag the diagram. Share copies a profile link on the canonical domain. Shared links still require sign-in. They contain an opaque person ID, never a family name or source data.

The API reads a bounded neighborhood from approved projections. The six-generation fan displays two parent positions per person and leaves missing positions blank. Immediate family queries are limited to 25 parent rows, 50 child rows and 100 sibling links. The chart does not infer spouse relationships or establish biological parentage.
