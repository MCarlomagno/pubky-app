# Arena security hardening

The November 2026 fork audit is addressed locally by these controls:

- Recovery words are text only, never DOM IDs. The recovery dialog is blocked from Sentry Replay
  and its clicks/keypresses are dropped before breadcrumbs are stored. The outbound scrubber also
  removes legacy word-bearing IDs and keyed secrets. The regression test uses the real browser SDK
  with an in-memory transport; it sends nothing to Sentry.
- Award proofs have an 8 KiB streamed byte limit and a total 15-second header/body deadline. Failed,
  oversized, stalled and late responses are canceled. The current Pubky SDK cannot abort a pending
  headers request; late responses are canceled as soon as they arrive.
- Public support forms do not prove account ownership. Feedback, reports and copyright requests create a fresh anonymous
  Chatwoot contact, never search for the submitted public key or use its name as the sender. Copyright claimant details remain in the message for review, never as authenticated contact data. Support
  messages explicitly identify the sender as unverified. Existing forms continue to submit normally.
- Feedback, reports and copyright share a durable limit of 5 submissions per client and 60 total per
  15-minute fixed window. The body is limited to 32 KiB and 10 seconds; cross-site browser submissions
  and non-JSON content are refused. Limit failures include `Retry-After`; database outages fail closed.

## Deployment

The limiter reuses the server-only `ARENA_AWARDS_DATABASE_URL` (or existing `ARENA_AWARDS_URL` alias)
and the same Postgres pool as awards. It creates only `arena_support_rate_limits`; award and client
Dexie schemas are unchanged. Production support needs this database and refuses submissions if it is
missing. Local development can use a memory counter.

Client IP headers are trusted only on Vercel, which overwrites forwarding headers to prevent spoofing
([platform contract](https://vercel.com/docs/headers/request-headers)). Other hosts use a shared unknown-client
bucket until a trusted ingress integration is provided. Only IP hashes are stored, and expired buckets
are removed on requests. These application limits complement platform-level traffic protection.

## Dependencies

Keep Next.js and its ESLint plugin aligned, React and React DOM aligned, and the Vitest packages aligned.
Security overrides constrain vulnerable transitive packages; npm generates the lockfile. Recheck
`npm audit` and `npm audit --omit=dev` after updates and validate with tests plus a production build.

Node 24.22.2 is pinned for local and Docker builds, with an equivalent package engine floor. This
includes the patched built-in HTTP client; updating the npm `undici` package alone does not patch
Node’s global `fetch`. Managed deployments must also run a current Node 24 runtime.

Upstream's `(feeds)/default.tsx` supplies the missing parallel-route fallback for Next 16.4.
The temporary `deprecated.looseRouteMatching` setting is removed after merging upstream.

## QA follow-up

The recovery confirmation IDs no longer contain words. The November 11 upstream update includes
QA-owned Cypress selectors using `backup-recovery-phrase-choice-N` in `cypress/support/commands.ts`.
Those upstream test changes were imported unchanged; Cypress E2E was not run locally.

## Verification — 2026-11-10, after the upstream merge

Upstream `dev` at `b4e88c21b7e9b0d293824f7d49a2d016fd8963fa` is integrated with the Arena
changes and these security controls. Sentry is now 11.11.0; its real-SDK privacy regression passes.
Manual award actions wait for the new grant authentication flow, while background checks wait
silently for a ready session. Expanded locked articles request full inline media in Arena.

- The full unit run passed 18,320 tests and initially failed 11. The merge-related failures were
  fixed; every failing case passes in the focused reruns, including the Postgres quota test that
  timed out during the concurrent full run. A final 17-file rerun passes all 274 tests.
- Production TypeScript and repository lint pass on Node 24.22.2. The old migration-script
  formatting errors are fixed. The production build passes; its large-chunk precache warning
  means that chunk is fetched from the network, consistent with the app's existing offline policy.
- The final full dependency audit reports zero known vulnerabilities, including production packages.
- Browser layout assertions pass at widths 375, 900 and 1024. Desktop/mobile dark/light captures
  were inspected. Four screenshot comparisons still differ from the upstream Hot-page references;
  Arena needs CI-generated baselines. Local reference images were not regenerated.
- Upstream's snapshot-test removal is retained. The manifest shortcut now points to `/arena`.
- Production smoke checks confirm `/arena` returns 200 and hydrates its controls without browser errors;
  `/hot` returns a 308 redirect to `/arena`.
- The client Dexie schema and database version are unchanged by the Arena integration.

## Upstream refresh — 2026-11-11

Upstream `dev` at `0e4278661f0dff40746e554aba2aa46bebdf6c84` adds 20 commits to the pending
merge. Five conflicts were resolved while preserving Arena's mobile filter label, landing artwork
positioning and privacy protections. The upstream `dropBlockedUiBreadcrumb` is now the single
breadcrumb filter; Arena's legacy-selector fallback, `sentry-ignore` protection and keyed-secret
scrubbing remain. Upstream's real-dialog and SDK tests are retained alongside Arena's envelope test.

- Full unit suite: 1,068 files and 18,418 tests pass, with two expected failures and two skipped tests.
- Repository lint, TypeScript and the production build pass. The existing large-chunk precache
  warning remains. No dependency files, Dexie schema or database version changed in this refresh.
- Live browser checks pass for desktop Arena and mobile sign-in: controls are visible, content fits
  the viewport, signed-out pages use dark mode even with a saved light preference, and no browser
  errors occur.
- The mobile sign-in screenshot matches upstream. Four sign-in/Join screenshot comparisons differ
  from upstream's Pubky branding; captures were inspected and Arena-specific references still need
  CI regeneration. No local screenshot references were generated or committed.
- The updated app is available on the local development server; the merge remains staged for the
  user's signed commit.
