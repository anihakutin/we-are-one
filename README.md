# We Are One

An interactive public demo of documented Jewish ancestry and an optional invite-only pilot using fictional records. The original illustration and synthetic portrait sheet were generated for this demo. The upstream genealogy research skill informed the workflow. No upstream code or family data is included.

## Deploy from GitHub

1. In [Vercel New Project](https://vercel.com/new), select the team and import `anihakutin/we-are-one`. If it is missing, configure the Vercel GitHub App for this repository. Use the root directory, Next.js preset, Node 24 and default build settings. Deploy. The public demo works without secrets. If needed, review Deployment Protection before sharing the production URL.
2. In the project’s **Storage** tab, create or connect **Neon Postgres** through the Marketplace. Pick a region near the Vercel Function region and a dedicated synthetic database. Connect only the intended environment. Check **Settings → Environment Variables** for the pooled `DATABASE_URL`. If the integration added a prefix, set the expected name to that pooled URL. Keep TLS enabled.
3. Open the connected database in Neon. In **SQL Editor**, select the correct branch and database, paste [scripts/schema.sql](scripts/schema.sql) and run it. The schema is idempotent. This path requires no migration credentials in Vercel or chat.
4. Create or connect a [Clerk application](https://dashboard.clerk.com/). Configure its production domain per Clerk's dashboard. Under **Configure → Restrictions**, select restricted sign-up and invite testers from **Users**. Use a separate Clerk development instance for local testing. Require MFA for reviewers. In Clerk **API Keys**, find the Next.js publishable and secret keys. Set the matching Vercel project variables below for Production. Avoid the public prefix on secrets.
5. Invite at least three distinct testers, one contributor and two reviewers. Use verified primary emails for contributor access or copy Clerk user IDs from Users after account creation. Even if an invitation is accepted, a user cannot access the API until allowlisted.
6. Set the allowlists and flag below in Vercel **Settings → Environment Variables**. Redeploy from **Deployments** after changing settings. Check the public demo in a signed-out browser. Test an unlisted account as well. Use separate credentials and databases for any preview deployment.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Neon pooled PostgreSQL connection, server only |
| NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | Clerk browser key |
| CLERK_SECRET_KEY | Clerk server key, mark sensitive |
| PILOT_EMAILS | Comma-separated verified primary email addresses for contributors. Store as a server-side sensitive variable. |
| PILOT_USERS | Comma-separated Clerk user IDs, including reviewers |
| REVIEWER_USERS | Comma-separated subset of PILOT_USERS |
| ENABLE_PILOT | Set to `true` only for the configured invite-only environment |

A personal Vercel API token is unnecessary for GitHub deployment. Keep all credentials out of Git, screenshots and chat. To disable the pilot, remove the flag and redeploy. Protect or delete older deployments separately and revoke affected keys if exposed.

## Pilot walkthrough

* **Contributor** — Choose Sign in. Use Create account the first time with the invited email. In Add link choose the Rosen–Levin example, inspect the fictional evidence and submit. Or prepare an individual link manually. Search for existing people before submitting a new link. Matching names and birth years only shortlist candidates. Existing person IDs are selected explicitly and require reviewer confirmation. Name variants and duplicate identities are not merged automatically.
* **Two other accounts** — Each opens Review, assesses the identities, informants, record independence, alternative explanations and missing information, and writes their own decision. One hold closes the packet. Resubmit corrections as a new packet. Two approvals create a link in a transaction. The database retains the immutable submission, votes and citations. Reopen the workspace to refresh.
* **Explore** — Look up Miriam Levin, 1910. Expand a relationship to inspect the two citations and reviewer reasoning, then follow the branch until the documented path ends. Only pilot accounts can see this graph. The public fictional simulation is independent and does not cast real votes.

## Local development

Use Node 24 and run `npm ci`, then `npm run dev`. Run `npm test` for parser, validation and transactional PGlite tests. Run `node tests/browser.mjs` against a running demo with Chromium installed (override CHROMIUM_PATH and TEST_URL as needed). Use `npm run build` and `npm start` for a production build. Optional local schema installation uses `npm run db:setup` with DATABASE_URL_UNPOOLED in an ignored .env.local. The SQL Editor route above avoids that variable entirely.

## Boundaries

This is a synthetic pilot. Do not accept real personal data. The fictional-data checkbox is a user attestation. The service cannot detect all real names or copied sources. Begin with your agent copies a text prompt locally for use with a separate assistant. There is no automatic submission or file upload. The GEDCOM parser is retained as an internal library only. The server accepts one bounded evidence packet per request. Name search is case-insensitive with a two-year window. Parent birth years must precede child birth years. Path traversal returns a single generation per query. Queue views show the oldest 20 open reviews and the latest 25 personal submissions.

Vercel serves the static landing page and runs the authenticated API with Fluid compute. The function uses a small connection pool and Neon’s pooled endpoint. Vercel Blob and Queues are deferred until bulk file ingestion. There is no production-scale performance claim. Before real uploads, implement document storage and access controls, independent archival checks, private workspace isolation, abuse controls, identity adjudication, corrections and withdrawal, rights review, backup/restore tests, privacy review and scale testing. See the [longer-term proposal](docs/global-tree-proposal.md).

## Attribution

The Claude, OpenAI and Grok marks are from @lobehub/icons-static-svg 1.107.0 ([MIT](public/agents/LICENSE)). Trademarks belong to their respective owners. The copyable prompt works independently of these services.
