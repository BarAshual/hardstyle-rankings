# Architecture

## Post-Reveal authorization boundary (2026-12-18)

`20261218122012_member_reveal_results.sql` adds `get_shared_reveal_results(p_season uuid)`. It derives identity with `auth.uid()` through `private.require_user()`, checks same-season membership and REVEAL under the season row lock, and returns no-store responses. Its frozen eligibility projection contains members, tracks, named per-track `PASS`/`LIKE`/`SUPER_LIKE` breakdowns, and a `viewerEligible` flag derived only for the caller. It has no target-user parameter, email, vote versions, audit history, or direct table grants. The client adapts this shared projection to the existing pure calculation; scoring and story selection are unchanged. The older `get_reveal_dataset` all-ballots RPC is revoked from API roles. My Results is rendered only for the signed-in account, and a member absent from the LOCKED snapshot sees an explicit unavailable state without changing eligibility. Named breakdowns inherently allow a reader to infer another member's choices; the private My Results presentation and any personal endpoint remain owner-only. The historical admin-only description below is superseded for the three results experiences.

## Reveal V2 presentation proposal (2026-12-07)

The owner approved the [Reveal V2 product direction](reveal-v2.md). A typed scene/beat adapter, deterministic composer, and host playback controller are proposed presentation boundaries, pending contract review. Keep them separate from the existing pure result calculation and server authorization. The guarded Reveal DTO does not carry artwork; after its admin and REVEAL authorization succeeds, the client may read existing `tracks.artwork_url` for only those eligible track IDs through catalog RLS. Failed artwork reads fall back locally and never block results. Do not widen result access or alter scoring as a side effect of presentation work.

## Reveal results boundary (2026-11-30)

The approved [Reveal handoff](reveal-wrapped-design.md) supersedes the earlier post-REVEAL restriction on viewing another member's choices. For the party test, only the season admin may receive named breakdowns after REVEAL through narrow versioned DTOs/RPCs. Raw votes and technical audit tables remain owner-only under their existing RLS grants. The database read must authorize season admin status and REVEAL before reading preferences, set `Cache-Control: no-store`, avoid preference-bearing errors/logs, and isolate seasons. At `VOTING -> LOCKED`, freeze eligible active track IDs and participating member IDs under the season lock; reject later invitation acceptance. Existing locked/revealed seasons need one-time metadata-only frozen sets. Show progress may persist only cursor/version/account/season/mode information, never ballots or result DTOs.

## Accepted Architecture Baseline

This baseline is implemented by the database foundation; see [database-foundation.md](database-foundation.md) for contracts and verification. Use a mobile-first responsive web client, Supabase Auth with Google, and Supabase/Postgres for persistent data. GitHub is the source of truth; database migrations belong in source control. The frontend uses Vite, React, TypeScript, React Router, and supabase-js; Vercel Hobby and Supabase Cloud Free are selected for the initial hosted rollout; the operator importer defaults to local-only and now supports an explicitly project/season-bound Cloud dummy pilot with a separate Google session. See [deployment.md](deployment.md) for environment boundaries and rollout gates. See [frontend.md](frontend.md) for OAuth and browser recovery behavior.

Keep the system simple enough for one developer. Prefer database constraints and narrowly scoped transactional operations over additional services. AI-authored database and security changes must remain explicit and reviewable.

## Trust Boundaries and Secrecy

The browser is untrusted. Derive the acting user from authenticated identity, not a client-supplied user ID. Use Postgres constraints, grants, and RLS as the security boundary where practical. Application admins do not bypass preference secrecy.

Before `REVEAL`, members can read only their own vote data; application admins have no additional preference access. Entering `REVEAL` alone must not broaden access to individual raw votes. Audit records require equivalent protection. Expose admin completion information through a narrow operational interface that returns no vote choices. Views, functions, realtime subscriptions, exports, errors, logs, and caches must not become alternative channels for group preferences. Hiding UI components is insufficient.

Privileged Supabase credentials must never reach the browser. The project owner’s direct database access is an accepted trust boundary. No cryptographic sealing or encrypted voting is required initially. Infrastructure/database operators may have access outside RLS; the application-admin role must not confer those privileges. Review privileged functions and service access explicitly rather than assuming RLS protects them.

## Accepted Voting Guarantees

Use a constrained transactional write boundary with the following required properties. Secured Postgres functions implement this boundary:

1. Authenticate the caller and validate membership, season track membership, and `VOTING` state.
2. Accept a client-generated action UUID and bind it to the actor and request payload. A retry of an accepted action returns its recorded outcome without reapplying it; reuse with a different payload is rejected.
3. Enforce the Super Like allowance using current votes. Serialize writes on the season row; at this scale one lock coordinates voting, catalog growth, invitations, transitions, and allowance changes.
4. Atomically update the single current vote and append its audit event. Failed requests must not partially modify either.
5. Coordinate with lifecycle transitions so a racing lock operation cannot admit a new vote after voting closes. Replaying an already accepted action must not create a new write after closure.

Clients must not have a direct-write path that bypasses these checks. Function definitions are in versioned migrations; the audit event stores the accepted action payload and outcome. Acquire the actor advisory lock before the season row lock for voting.

## Accepted Admission and Configuration Boundaries

Invitations are season/email scoped and may exist without an authenticated user ID. Create membership only after checking the authenticated Google identity against the invitation server/database-side. Neither a supplied email nor possession of the invitation link is sufficient. Keep invitation data private; email-provider selection and actual delivery are deferred.

Allow authorized additions to the active catalog during `VOTING` without modifying existing votes. Derive completion against that catalog; do not persist a permanent finished flag. Destructive catalog edits need a separate policy.

Allow authorized season-wide per-member allowance increases during `VOTING`, recording actor, timestamp, old/new allowance, and reason. Usage remains derived from votes. Do not support decreases during `VOTING` initially. Coordinate configuration changes and lifecycle transitions safely with vote writes; the season row lock provides a single ordering boundary held through transaction commit.

## Accepted Stale-write Protection

Action UUIDs prevent duplicate effects from retries; integer current-vote versions prevent stale writes. First votes require expected version 0 and create version 1. Edits require the current version and increment it. Accepted-action replay precedes state/version validation and returns the saved result, including after locking. Conflicting UUID payloads fail explicitly. Concurrent distinct edits against the same version allow only one success. Undo/removal remains deferred.

The implementation binds UUIDs to the authenticated actor across seasons, serializing that actor's vote requests before locking the season. Same-choice actions increment the version and record an event; failed actions reserve no UUID. See [database-foundation.md](database-foundation.md) for the complete contract.

## Client Recovery and Ordering

My Picks reads the caller’s own `votes` through existing RLS, joining season track metadata and ordered artist credits. It uses keyset pagination to avoid the Data API row cap, then filters/searches locally. It has no group preference query or result API.

Treat the database as authoritative. Retain the action UUID and payload across retries and reconcile uncertain outcomes before reporting a durable success. Distinguish pending actions from confirmed votes and recover from lost responses without asking users to rerate.

Select the next track by excluding current votes from the current active season catalog, including tracks added after voting began. The read-only `next_unrated_track` RPC orders by MD5 of user/season/track UUIDs with a track UUID tie-breaker. It returns only the caller’s next active unvoted track metadata. Derive completion and Super Like usage from persisted data; do not store mutable progress indexes or usage counters.

## Verification Priorities

The database suite tests duplicate requests, UUID/payload conflicts, concurrent Super Likes, transaction rollback, audit atomicity, lost-response recovery, and locking races. It exercises both SQL roles and the actual local Data API, including admin secrecy and audit access. The browser persists pending actions per user/season/action and replays identical payloads after uncertain responses or reload; frontend and real browser/API tests cover this recovery. See database-foundation.md for test commands and results.

## Recovery Planning

Reliable recovery is a priority alongside durable writes. The database foundation documents a repeatable local rebuild from migrations and synthetic fixtures and verifies transactional recovery from failed writes and lost responses. A local reset does not recover real voting history. Production backup retention and restore procedures remain open and must be settled and verified before collecting real season votes; no advanced recovery infrastructure is selected here.

## Love similarity server boundary

`REVEAL` is the single deliberate publish moment for approved result categories; it is never authorization for raw votes. Love similarity is unavailable before REVEAL and is available only to the season admin on the unified results page after REVEAL. There is no separate category-opening control. The [server contract](wrapped-results-server.md) preserves private category/event history for compatibility while the guarded pair-evidence RPC is authorized by REVEAL. The foundation's raw-vote/event RLS, progress projections, vote versions and replay ledger remain unchanged; no result snapshots or results UI are added. The panel fetches only admin-authorized operational metadata and links to results after REVEAL. User/season-keyed sessions discard stale reads; lifecycle recovery reads current state without automatically resending a transition.

The [results product baseline](results-and-wrapped.md) now selects love similarity v1 (75% loved-track overlap, 25% SL overlap). The [isolated calculation](../src/domain/taste-similarity.ts) and [synthetic tests](../tests/frontend/taste-similarity.test.ts) implement the [bounded brief](taste-similarity-v1-implementation.md), disconnected from live data and the application. No result API, persistence, RLS/grant change, or access to others' raw votes is introduced by this calculation. The later summary RPC supplies explicit server-side identity, season membership, and lifecycle authorization, while a shared count helper and DTO adapter reuse the same formula; a client-side visibility check is insufficient. Algorithm versions are separate from integer vote versions, and raw choices/audit history remain unchanged.

## Editing and nickname identity

The rating and My Picks screens share one localStorage pending-action journal and receipt-validation helper. First votes use version 0; edits use the displayed authoritative version. Both retain the exact payload across uncertain outcomes, including after reload or sign-out. Replayed receipts are followed by fresh current-state reads because a later device may already have edited the vote. On version conflict, refresh current choices and require a new explicit user action. Same-choice buttons do not invoke the RPC. Closed seasons allow own-pick reads and accepted-action retries, but not new edits.

The approved nickname rule is now season-scoped case-insensitive uniqueness, enforced by an expression index. A new migration narrows invitation acceptance’s conflict target to its membership primary key, so nickname conflicts fail atomically with a sanitized message. Existing identity, invitation binding, locks, votes, audits, and RLS remain unchanged.

## Catalog ingestion boundary: accepted rules and recommended implementation

[Catalog ingestion design](catalog-ingestion.md) records accepted permanent internal track/artist UUIDs, provider mappings rather than provider primary keys, one designated primary Spotify playlist per season initially, mandatory separation of distinct released versions, reviewable release-year exceptions, and configurable default market `IL`. Exact known provider IDs are reused; ISRC and metadata similarity propose review, never automatic equivalence. Catalog growth during VOTING preserves votes and history. If either suspected duplicate has vote history, no automatic merge, deletion, vote movement, history rewrite, or silent deactivation is permitted.

The recommended implementation is source adapters → normalized candidates → validation/identity/review → canonical catalog → season membership. Private mappings, audited source configuration, lightweight import records, and a local admin dry-run/apply CLI are implemented; see [importer contracts](spotify-importer.md) for separate Google/Spotify authentication and the narrow write boundary. Existing voting locks, READ COMMITTED requirement, action UUIDs, audit guarantees, and raw-vote privacy are unchanged.

Admission automatically processes clean candidates; only exceptions require admin review. Suspected matches are held without admission or merging, and review must not expose group preferences. Season locking is the ordering boundary for admission, future audited withdrawal, and audited source replacement: permit these only in SETUP/VOTING, never LOCKED/REVEAL. Playlist removal/replacement is non-destructive; source replacement changes future imports only. IL playback availability is independent of eligibility. Automatic provider refresh is restricted to non-identity-changing data; material recording/version changes require review.

Future withdrawal preserves canonical identity, season membership, votes, and events while stopping new voting, excluding the track from eventual results, and labeling personal history withdrawn/ineligible. This is an explicit season-scoped admin operation, not import reconciliation or automatic duplicate cleanup. No withdrawal implementation or new voting/privacy contract is introduced here.

## First importer implementation (2026-10-07)

The first bounded local Spotify importer is implemented by `20261007000100_catalog_import.sql` and `scripts/spotify-import.py`. Earlier unimplemented/proposed labels describe the design milestone. See [implemented importer contracts and operating guide](spotify-importer.md) for private provider-neutral mappings, source designation audit, Google/Supabase operator authentication, separate Spotify PKCE, authoritative plans and exception decisions, transactional item receipts, retention, bounds, and validation. The accepted catalog rules and existing voting/privacy contracts remain unchanged.


## Mobile rating presentation (2026-10-11)

Unrated Rating gestures and buttons share the unchanged pending-action journal, receipt validator, and cast_vote path. Gesture cancellation stops at submission. A confirmed receipt permits a directional card exit; existing authoritative home/next-track reads determine progress, allowance and the next eligible track. The mounted layout holds a stable card slot during reads and offers read-only retry after a confirmed vote. No speculative/background queue, local authority counters, additional RPC, database permission, Auth, or secrecy change is introduced. My Picks shares local official provider-link artwork but has no swipe editing. Calibration and browser-versus-device verification are recorded in [frontend.md](frontend.md).

## Personal Wrapped and Soundtracks (local, not deployed)

The [personal implementation review](personal-wrapped-soundtracks.md) extends the authorized member REVEAL result projection. Pure client selectors reuse the existing result engine for ranking, ties, personal choice and similarity. Canvas and MediaRecorder exports stay on the listener's device; no public results route, image upload or export service is added. Spotify playlist creation uses each listener's separate PKCE grant, exact catalog track links and an explicit create action. The new default-off private friend-consent table and guarded RPCs are the only schema addition; the client rechecks both consents before shared export. This migration has not been applied to Production.
