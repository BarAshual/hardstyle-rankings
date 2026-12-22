# Deployment and production

## Friend-consent production migration (2026-12-22)

The owner approved applying only `20261221084345_friend_share_consent.sql` to Production project `qlljthzktgrnpsnysnwq`. A fresh read-only backup of `public`, `private`, `auth`, `storage`, migration history, and roles was saved in ignored `.tools/manual-backups/production-friend-consent-2026-12-22.tar.gz` (SHA-256 `3a9fc1b15286d406965d23fe4451e208d1c28acf9110b883d4bd35c91e42885e`). The archive contains Auth secrets and must remain private. The CLI dry run listed exactly this one pending migration; `db push --skip-vault` applied it as version `20261221084345`. No frontend redeployment was needed.

Post-apply verification found zero consent rows and RLS enabled on `private.friend_share_consents`. Direct table SELECT is unavailable to `anon` and `authenticated`; only `authenticated` can execute the two consent RPCs. The official season remains `REVEAL` with 10 frozen members and 1,332 frozen tracks. Total vote and vote-event counts matched the immediate pre-change values of 11,243 and 11,501. The release source had previously been committed and pushed as `817ec87` on `preview/reveal-results-merged`; Spotify account integration remains deferred.

## Wrapped production release (2026-12-21)

Owner-approved production deployment `dpl_ECcpYw9s4vzD2sCxJGPdHb8mf3m4` is `READY` and assigned to `https://tiloz-voting-2k26.vercel.app`. It uploaded the reviewed Preview source plus the final Strengthened/Dry labels and hidden Spotify account actions. The source worktree is based on commit `b13c8a1`, with uncommitted changes uploaded directly; there is no new deployed Git commit. The previous alias deployment and rollback reference is `dpl_5tcYKiNEFc3EUMbCpjsBW3htiCvJ`.

Verification in an already authorized production participant session loaded My Results for the official frozen season. The default nickname checkbox was off; Dry selection left Me vs. the Room on the Strengthened Top 100; both soundtrack and friendship ranking controls exposed Strengthened/Dry; no Spotify connection or playlist creation action was present. Song-list copy displayed Copied! with a live status message. The save action was invoked, but the browser tool did not return a local download path, so file contents were not inspected. The personality card was available with evidence consistent with the participant's 1,332 ratings and qualifying love percentage. The session was not switched to another participant.

All 307 frontend tests passed, as did TypeScript, ESLint and `git diff --check`. The local Vite build was blocked by a macOS native Lightning CSS code-signature mismatch; Vercel's production build reached READY. Production's additive friend-consent migration is absent. Shared-card and shared-list exports therefore remain fail-closed until that migration is separately approved and applied. An unspecified migration call was rejected by automatic approval review; no production database change was made.

## Wrapped and Personal Soundtracks Preview (2026-12-21)

The uncommitted worktree was uploaded directly to the existing Vercel project as Preview deployment `dpl_3jKGrG2jeHD7ASN53yqFjS8aMfjJ` at `https://hardstyle-rankings-lppxl8t66-tiloz.vercel.app`. Vercel reported `READY`; the hosted home page and direct `/auth/callback` route loaded. The Google sign-in request carried this deployment's callback URL. The built JavaScript contains the isolated Preview Supabase URL `mrcbzuuglyjjshrdlqdl.supabase.co` and no Production Supabase URL. Vercel Authentication remains enabled. The existing `hardstyle-rankings-git-preview-mobile-pilot-readiness-tiloz.vercel.app` Preview alias was reassigned from the older deployment to this build so its signed-in results page could be tested. Reloading that page loaded Group Show and My Results, including Wrapped, Your Soundtrack and Our Sound. The latest Preview deployment is `dpl_29jDkpr6yznhGqJSEsT4noq5GBUd`; the same alias now points to it. Its signed-in results page showed the new Copy text and full Super Likes actions, and the gallery showed Me vs. the Room using the Strengthened Top 100. No Git commit, Production deployment, or Production backend change was made.

The additive friend-consent migration was applied only to isolated Supabase Preview project `mrcbzuuglyjjshrdlqdl` as version `20261221084345`; the local source filename matches that version. Verification found an empty consent table, authenticated execute grants on both RPCs, and no anonymous execute or direct authenticated table SELECT. Preview has revealed test seasons for manual Wrapped and friendship checks. Spotify creation is disabled without a Preview client ID, and the official-season group playlist gate cannot be exercised with these Preview seasons. Cross-user consent and video export checks remain for manual testing.

## Final results release (2026-12-20)

The owner authorized a manual Production backup followed by Production release while `Hardstyle 2026` was in `REVEAL`. Before the database change, a read-only dump of Production project `qlljthzktgrnpsnysnwq` captured `public`, `private`, `auth`, `storage`, migration history and roles. The ignored, unencrypted archive is `.tools/manual-backups/Hardstyle-2026-final-results-backup-2026-12-20.tar.gz` (SHA-256 `cc3c7a85f68115a445bafa3c5db64df4388b6f788803a9b30d9d83351bc2b05b`). It contains Auth sessions and refresh tokens: keep it private. It excludes managed project configuration and OAuth secrets. The archive was restored into a fresh network-isolated local PostgreSQL 17.11 database; all recorded counts and fingerprints matched. The detailed manifest is in `.tools/manual-backups/production-final-2026-12-20T0918Z/manifest.json`.

The additive `member_reveal_results` migration was applied to Production as migration version `20261220092646`; the same SQL had previously been applied to Preview as `20261218122012` (the source filename). No vote, eligibility, catalog or season-state update was part of the migration. The new revealed-results RPC is executable by `authenticated`, not `anon`; the old all-ballots RPC grant was revoked. Before and after migration, the official season had 11,239 vote rows, 11,496 vote events, 1,332 frozen tracks and 10 frozen members. Its vote, frozen-track and frozen-member fingerprints matched the pre-change backup. A separate post-deployment vote fingerprint matched the isolated restored backup. The season remains `REVEAL`.

Vercel Production deployment `dpl_FYE6LpifDY6zk5rSrNBLpCr2UPTo` reached `READY` and serves `https://tiloz-voting-2k26.vercel.app`. An authenticated Production browser session loaded My Results, Full Results and Group Show for the official 1,332-track season; its home page displayed `Explore Results`. The browser session belonged to an admin, so the rendered member experience was verified by direct member-context RPC checks and the isolated authorization tests, not by logging in as another member. Frontend checks passed: 289 Vitest tests, TypeScript, ESLint, Vite build and `git diff --check`. No Git commit or push was made.

## Member results Preview checkpoint (2026-12-18)

Before the member-results migration, a read-only manual dump of the isolated Supabase Preview project `mrcbzuuglyjjshrdlqdl` captured `public`, `private`, `auth`, `storage`, migration history and roles in ignored `.tools/manual-backups/` with 700/600 permissions and a SHA-256 manifest. It included 748 votes, 750 vote events and 22 Auth users; Preview Storage had zero objects. This is a local unencrypted Preview copy. The additive `20261218122012_member_reveal_results.sql` migration was applied to Preview. Post-apply counts remained 748 votes, 750 events, 19 frozen members and 139 frozen tracks across four Preview seasons; the pilot season itself had 35 tracks. The new member RPC is granted to `authenticated`, not `anon`, and the old all-ballots RPC is revoked. A direct, read-only member call returned a frozen shared projection. Vercel Preview deployment remained pending after automatic approval review rejected the API's omitted target as ambiguous. Production release is recorded above.

## Accepted rollout (2026-10-11)

Use Vercel Hobby and Supabase Cloud Free initially. No paid upgrades, domain purchase, additional backend, or scheduled Spotify sync is approved. GitHub remains the source of truth.

The owner reports creating Supabase project `qlljthzktgrnpsnysnwq`, reaching Vercel's import configuration screen, and creating a Google Cloud project. These are owner-reported setup milestones, not verified deployment or database readiness.

| Target | Configuration |
| --- | --- |
| Supabase production project | `qlljthzktgrnpsnysnwq` |
| Expected Supabase API URL | `https://qlljthzktgrnpsnysnwq.supabase.co` (verify in dashboard) |
| Vercel project name | `hardstyle-rankings` |
| Production origin | `https://tiloz-voting-2k26.vercel.app` (owner-confirmed browser login) |
| First dummy season allowance | 50; this is not the official season allowance |
| Production data | Clean slate; local votes are experiments and are not transferred |

## Environment boundaries

- Keep regular local development on the existing loopback Supabase stack; it may contain real local accounts and experimental votes. Do not reset it.
- Run destructive integration tests only on the documented disposable synthetic stack or CI.
- Use fresh production Google accounts/sessions, invitations, season configuration and target-bound catalog plans. Do not copy local Auth data, votes, seed fixtures, or importer sessions to Cloud.
- Production can host repeated dummy-season pilots. Once official voting starts, a dummy season does not isolate schema changes, global canonical/provider mappings, or whole-database restores. Test destructive changes on an isolated temporary target.
- Keep production public configuration out of Vercel Preview and Development scopes. A preview without configuration displays the existing configuration error; it must not connect to production.
- Review releases against passing GitHub checks. Vercel's automatic deployment is not evidence that the database job passed. Before official voting, configure controlled production promotion or equivalent deployment gating; migrations never run from a frontend build.

## Vercel configuration

The tracked `vercel.json` selects Vite, reproducible dependency installation, the existing build command, `dist`, and SPA rewrites. Deep links including invitations, My Picks and the PKCE callback must load the application directly.

In the Vercel import/project settings:

1. Select the repository and project name above; verify the resulting domain instead of assuming it is available.
2. Select Node.js 22.x (repository/CI baseline: 22.23.3; minimum 22.12).
3. Add only these two variables, scoped to **Production**:

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | Verified production API URL above |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Production public publishable key from Supabase; legacy anon key also supported |

These values are intentionally public in the browser. Never use a secret/service-role key. Do not copy a local `.env.local` into the cloud build. Keep Google client secrets exclusively in Supabase Auth settings and protected local development configuration.

Vite embeds public variables at build time: changed values require a new deployment. The Git-connected deployment reads committed GitHub files, not uncommitted local changes. Git commit/push requires the owner's explicit instruction under AGENTS.md.

After deployment, open `/`, `/auth/callback`, an invitation path and both season routes directly and after refresh. Verify static assets load and the browser contacts only the production API. An incomplete callback should render the application's friendly error, not a hosting 404.

## Google OAuth and Cloud settings

Create a separate production Google web OAuth client in the new Google Cloud project. Complete Google Auth Platform Branding/contact details and select External audience for personal Google accounts. Request only basic identity scopes (`openid`, email, profile). Use Testing for the pilot as appropriate and configure pilot accounts; review publishing requirements before the official rollout.

Once the frontend domain is confirmed, configure:

| Setting | Value |
| --- | --- |
| Google Authorized JavaScript origin | Confirmed frontend origin, with no path |
| Google Authorized redirect URI | `https://qlljthzktgrnpsnysnwq.supabase.co/auth/v1/callback`; copy/verify from Supabase Google provider settings |
| Supabase Auth Site URL | Confirmed frontend origin |
| Supabase allowed browser redirect | Confirmed frontend origin + `/auth/callback` |

Enable Google in Supabase and paste the client ID/secret directly there. Keep nonce checking enabled. Disable email/password, phone, anonymous sign-in and manual account linking; keep Google account creation enabled. Authentication alone never grants season membership.

Cloud settings are not automatically established by the local `supabase/config.toml`. Verify the Data API exposes only `public`, not `private`; audit table/function grants, RLS, views and any GraphQL surface. No preference-bearing table may be published to Realtime. Avoid enabling unused Storage, Edge Functions or extra providers.

Importer operator login uses a nonce-bearing loopback callback. The browser callback allowlist alone is insufficient for that workflow. Add a narrowly scoped operator callback rule only as part of the reviewed remote-importer extension; do not allow all preview origins or arbitrary redirects.

## Migration procedure: separate workspace, no seeds

Use the pinned Supabase CLI 2.119.0, matching existing CI. The following procedure is an operator runbook; no Cloud migration has been applied by writing it.

Before any remote command, verify the signed-in Supabase account and dashboard project reference, Postgres compatibility with the repository's PostgreSQL 17 baseline, and the absence of unexpected app data/schema. Stop on unexpected migrations or drift. For an existing database, require a tested recoverable backup before changes. An empty database still needs its initial state recorded.

Run frontend checks and the existing disposable database/importer checks before release. Do not repoint `scripts/test-db.sh` at Cloud.

From the repository root, prepare an ignored, fresh workspace containing migrations only:

```sh
export SUPABASE_TELEMETRY_DISABLED=1
mkdir -p .tools
release_workdir="$(mktemp -d "$PWD/.tools/production-release.XXXXXX")"
mkdir -p "$release_workdir/supabase/migrations"
cp supabase/migrations/*.sql "$release_workdir/supabase/migrations/"
cat > "$release_workdir/supabase/config.toml" <<'TOML'
project_id = "hardstyle-rankings-production-release"

[db.seed]
enabled = false
TOML
```

Authenticate interactively with `.tools/supabase login` if needed. Enter credentials through the CLI's supported secure prompt/credential mechanism; do not paste them into chat, shell command arguments, or committed files. Avoid debug output containing connection details.

Each command specifies the exact project instead of relying on a repository-local link:

```sh
.tools/supabase --workdir "$release_workdir" migration list --project-ref qlljthzktgrnpsnysnwq
.tools/supabase --workdir "$release_workdir" db push --project-ref qlljthzktgrnpsnysnwq --skip-vault --dry-run
```

For the initial empty project, review all ten migration files in timestamp order through `20261010000100_import_planning_performance.sql`. Stop if history differs. Verify copied migrations byte-for-byte against the approved release commit. A dry run inspects pending files; it does not validate every SQL statement against the remote database.

Only after target and migration review, apply:

```sh
.tools/supabase --workdir "$release_workdir" db push --project-ref qlljthzktgrnpsnysnwq --skip-vault
.tools/supabase --workdir "$release_workdir" migration list --project-ref qlljthzktgrnpsnysnwq
```

Never add `--include-seed`, run remote reset, copy `seed.sql`, or run development loaders on Cloud. Never use `--include-all` or migration repair to conceal unexpected history. A partial failure requires inspection of migration history and schema before retry. Preserve existing migrations; use reviewed additive corrections.

Post-apply verification must inspect grants/RLS, public function signatures, audit consistency/immutability triggers, constraints and migration versions. Exercise Google identity admission and authorized RPCs through the actual hosted Data API using dummy-season accounts. Verify direct writes and cross-user preference reads fail, including for an application admin. Preserve READ COMMITTED, existing lock ordering, action UUIDs and vote versions.

For later releases: backup → compatible additive database change → verify → deploy compatible frontend → smoke check. Roll back frontend by promoting the known-good deployment; do not assume this reverses schema changes.

## Catalog and dummy-season pilot

The bounded dummy-pilot extension now requires explicit HTTPS project/season binding, separated protected Google sessions and fresh target-bound plans; local-only operation remains the default. See the Cloud pilot section in [spotify-importer.md](spotify-importer.md). The first hosted Google-admin plan/apply and fresh-plan repeat passed as recorded below; broader multi-user and recovery validation remain pending. Keep Google-admin JWT RPCs and Spotify PKCE; no service-role import path or direct table loading.

After that extension and recovery readiness: designate the production source, create a fresh target-bound plan, review exceptions, apply, reconcile receipts, and repeat to verify no unintended additions. Planning itself writes private import bookkeeping. No local plan or review file is authoritative for new production UUIDs.

First pilot: clearly named dummy season, allowance 50, 2–3 invited Google accounts, and a small reviewed catalog. Verify login, wrong-account denial, persisted votes/edits, lost-response retry/reload, stale-device protection, derived allowance/progress, and safe catalog growth. Test LOCKED/REVEAL secrecy only on dummy seasons; backward lifecycle transitions are unsupported. Retain dummy audit history instead of deleting it.

## Free-tier recovery and monitoring gates

Free has no included managed backups and may pause after a week of inactivity. Capacity and recovery are separate concerns: transactional vote durability does not guarantee recovery after catastrophic database loss.

Before official votes, agree on acceptable recovery-point loss and downtime, backup frequency/retention, a reliable scheduler independent of a sleeping laptop, and encrypted independent storage. These choices and implementation remain open; free-only does not mean recovery is already solved.

A restorable backup must cover `public` and `private` app data, Auth users/identities with stable UUIDs, canonical/provider mappings, votes/versions, immutable vote events/replay receipts, lifecycle/configuration/import audits, roles/grants and migration history. Verify actual export scope: a default dump must not be assumed to contain every managed schema or migration history. Maintain a separate protected inventory of OAuth configuration, project URLs and secrets; do not archive importer OAuth token files.

Rehearse restore on an isolated Cloud target with synthetic/dummy votes: verify identity continuity after Google sign-in, choices/versions/events, idempotent accepted-action replay, constraints, RLS/secrecy and frontend reconnection. Record timing, export cutoff, success and limitations without exposing votes. Protect any restored official data like production. Do not run a whole-project restore over an official season to test a dummy season.

Start monitoring with platform logs and operational metrics. Never record choices, vote payloads, tokens, provider error bodies or preference-bearing SQL in app/CI logs. Monitor backup freshness/failures, availability, Auth errors, RPC timeouts and incomplete imports. Schema migration, import and backup logs require equivalent privacy review.

## Readiness status

- Prepared locally: Vercel routing/build configuration and this operating guide.
- Owner-reported: empty Cloud project, Vercel import screen, new Google Cloud project.
- Verified on 2026-10-11: correct Cloud project, PostgreSQL 17.11, initial empty state, all ten migration versions, and the schema/security checks below.
- Owner browser evidence: Google login returns to `https://tiloz-voting-2k26.vercel.app` and displays the signed-in membership gate. Verified in Cloud: the creator has a confirmed matching verified Google identity.
- Not yet fully verified: Cloud Auth/API configuration, multi-user admission/secrecy, catalog import, pilot, backup automation and restore.
- Official voting remains gated on these validations and a selected official allowance.

Official references: [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), [Vercel environment variables](https://vercel.com/docs/environment-variables), [Supabase Google OAuth](https://supabase.com/docs/guides/auth/social-login/auth-google), [Supabase migration workflow](https://supabase.com/docs/guides/deployment/database-migrations), [backup and restore](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore), [backup coverage](https://supabase.com/docs/guides/platform/backups), and [current free limits](https://supabase.com/pricing).

## Cloud schema initialization checkpoint (2026-10-11)

After the owner completed interactive CLI login, the target project was verified ACTIVE_HEALTHY in eu-central-1 with PostgreSQL 17.11. Preflight returned zero public/private app tables and zero Auth users; no migration history existed. GitHub quality gate for commit 5e7af8fca41bb1513bc78116a65a60cef3ba452e passed frontend and disposable database/importer jobs.

A separate migration-only workspace copied all ten SQL files byte-for-byte from that commit, with seed disabled and no credentials or seed file. Explicit-project dry run showed exactly those migrations and no seeds. All ten were applied using --skip-vault; remote migration history then matched every local version. The regular local Supabase project was not reset, linked to Cloud, or modified.

Hosted catalog checks verified 11 public and 8 private application tables, RLS on all 19, no authenticated direct table-write privileges, no anonymous table reads, no anon/authenticated/service-role table access to private importer tables, and empty pinned search paths for security-definer functions. cast_vote is executable by authenticated and not anon. Both deferred vote/audit consistency triggers and all five immutable audit triggers are enabled. Own-vote and own-event policies require auth.uid ownership and membership; neither preference table has a publication. The season nickname unique index and six vote constraints are present. Auth users, seasons and catalog tracks remain zero.

These are structural checks on an empty hosted database, not end-to-end Google admission, hosted multi-user vote/concurrency tests, backup or restore validation. Cloud provider/API settings remain a separate verification step; official voting remains gated.

## First production dummy season (2026-10-11)

The owner authorized provisioning after completing Google login. The operator checked the exact production project and confirmed no existing seasons, then used the documented owner provisioning boundary: a transaction-local authenticated identity context and the existing `create_season` function, without direct table inserts or privileged browser credentials.

Created `DUMMY — Production Pilot 2026` (season UUID `40e56921-f6a2-45c6-a54e-d619600a52de`), year 2026, allowance 50 Super Likes per member, in SETUP. The creator is the first admin with nickname `Tiloz`. Post-commit checks confirmed one member, correct creator/admin linkage, allowance 50 and zero tracks. No lifecycle transition or preference access was performed. Two email-bound pilot invitations were created through `invite_member` for the owner-provided accounts; both await acceptance. Links were returned privately to the owner; no messages were sent. Catalog preparation, hosted pilot and recovery gates remain outstanding.


## Dummy pilot catalog and voting checkpoint (2026-10-11)

The owner supplied a Spotify playlist and explicitly approved its first 20 release-year exceptions for dummy use. The bounded Cloud operator extension passed all 14 mocked importer tests and then completed a fresh Google PKCE login, audited source designation, hosted full scan/plan and exception review. Initial limited apply created 20 canonical tracks, 12 artists, 20 provider mappings and 20 active memberships. Fresh-plan limited repeat returned 20 already-present outcomes with zero additions. The remaining 16 playlist occurrences remain unapplied. Hosted authenticated reads confirmed all 20 active tracks; anonymous season reads and importer context were denied. No operator vote writes or preference reads occurred.

The dummy season is now VOTING, allowance 50, with exactly one attributed SETUP → VOTING lifecycle event verified through the authenticated Data API. The earlier SETUP checkpoint remains historical. The owner and the two invitees can begin the dummy-only browser pilot. This milestone does not establish multi-user vote durability/secrecy, restore readiness or permission to invite everyone for official voting. Code and synchronized documentation remain uncommitted pending explicit owner instruction.


## Manual Apple listening-link enrichment (2026-10-11)

The owner supplied an Apple Music IL playlist and requested manual links for the 20 admitted dummy tracks. All 20 were individually reviewed against provider titles/version labels, ordered artist credits and displayed durations (less than one second difference). Two matching version labels use parentheses on Apple instead of a Spotify title separator; casing differences do not change the reviewed recording. Playlist order alone was not used as identity evidence.

A one-off owner transaction acquired the existing catalog advisory lock and the dummy season row lock, checked VOTING/admin membership, exact Spotify mapping/track/title/membership identity, absence of cross-season scope, and refusal to overwrite or repoint a different existing link/mapping. It added 20 `apple_music` mappings in `private.track_providers`, with retained public source/storefront/artist/duration evidence, reviewer UUID and timestamp, and selected their `tracks.apple_music_url` display projections. Existing canonical metadata excluding that URL was checked equal before commit. No vote or vote-event table was read or written; no artist mapping, membership or identity reassignment occurred.

Post-commit authenticated hosted catalog reads returned all 20 expected Apple song URLs. The frontend already consumes this field, so no frontend release or migration was needed. The protected review manifest and transaction file are operator artifacts, not credentials or committed fixtures. This is bounded manual enrichment under the accepted owner trust boundary, not an Apple API adapter, automated matching system or reusable administration UI. Recovery and multi-user pilot gates remain unchanged.


## Explicit owner test-vote reset (2026-10-11)

The owner explicitly requested direct deletion of their own dummy-season votes and reiterated that this Cloud season is test data. This is a one-off destructive test-data exception, not a product undo/reset feature or a change to official vote durability/retention guarantees. Preflight identified 19 current votes and 21 audit/replay events for only the creator in the first production dummy season.

The owner transaction used the actor advisory lock, NOWAIT exclusive vote/event table locks and a guarded dummy-season lock. It temporarily disabled only the immutable vote-event trigger inside that transaction, deleted the exact season/user event rows then current vote rows, and re-enabled the trigger before commit. Guards checked unchanged out-of-scope row counts and enabled audit protections. Post-commit verification confirmed zero target votes/events, all three vote/audit guards enabled, and all 20 Apple-linked active catalog tracks retained. No choices were printed, no other user's votes were deleted, and no migration or application reset endpoint was introduced. Historical pilot voting observations predate this deliberate reset. Refresh browser views before rating again; old accepted-action replay history for this user's dummy votes was deliberately removed at the owner's request.
