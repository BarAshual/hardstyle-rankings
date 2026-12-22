# Decision Record

## D55 — Post-Reveal member access (2026-12-18)

The owner approved equal Group Show and Full Results access for every authenticated member of a revealed season, including admins. Each member can open only their own My Results; admin status grants no personal-results impersonation. Before REVEAL, complete results secrecy remains mandatory. This supersedes D54's temporary party-test access rule. The additive member presentation RPC and revocation of the older all-ballots RPC are documented in [architecture.md](architecture.md#post-reveal-authorization-boundary-2026-12-18). Season management rights and frozen eligibility are unchanged.

## Reveal and Wrapped approval (2026-11-30)

The owner approved the Reveal V2 presentation direction on 2026-12-07 (D55). See [Reveal V2 product direction](reveal-v2.md). Its long-form, repeat-friendly show direction supersedes the earlier 10–12 story and 15–25 minute presentation targets; result formulas and security rules remain unchanged.

The [approved v0.7 handoff](reveal-wrapped-design.md) governs Reveal and Wrapped. Its sections 13–17 supersede conflicting earlier proposals; section 18 contains proposed defaults pending owner confirmation. D54 temporarily supersedes post-REVEAL member visibility: only the season admin may see named vote breakdowns and insights through authorized result endpoints for the party test. This does not open raw ballot or audit tables, public access, other seasons, or email addresses. D51's unified REVEAL publication remains in force; the historical category setting and events remain retained but are not a second gate.

The approved main song score is `L + 5*S + min(L+S-1, 5)` when `S > 0`, otherwise `L`. Dry score is `L + 7*S`. `L` excludes Super Likes. Shared competition ranks and complete top-30 boundary ties apply. Strengthened leads the show; dry comparison follows the podium and is available in full results from REVEAL. Missing ratings are not PASS. The earlier dry-8 candidate and undecided main-method status are superseded.

Taste similarity retains 75% love and 25% Super Like overlap on jointly rated eligible tracks, but an empty Super Like union contributes zero; an empty love union still leaves the combined score undefined. This replaces the old undefined-on-either-union rule and requires a new algorithm ID. Taste-title eligibility is 70% joint coverage and at least 30 in the love union; all pairs tied at the highest displayed one-decimal percentage are co-winners. The approved divisive, Against the World, extended insight pool, manual show flow, full/personal results, and synthetic rehearsal contracts are recorded in the handoff and [current scope](results-and-wrapped.md).

The owner approved the following technical product completions on 2026-11-30: freeze the eligible active track IDs and participating member IDs when `VOTING -> LOCKED` commits, disallow invitation acceptance after LOCKED, and use the frozen sets for result calculation and coverage denominators. Existing LOCKED/REVEAL seasons receive a one-time frozen set of then-current active tracks and members in an additive migration, without reading ballots. New rate insights compare exact fractions and award all exact ties, displaying counts to explain rounded appearances. Unexpected shared loves use eligible taste-opposite pairs and prefer a shared Super Like. Close margins use the smallest positive gap between adjacent strengthened score groups in the top ten. Story selection is stable, diversity-first, spoiler-aware and has no forced quota. These choices adopt the targeted section 18 defaults without changing approved score formulas or thresholds.

## How to Use This Record

Accepted decisions below come from the product brief. Implementation details marked open are not approved choices. If a task conflicts with an accepted decision, call out the conflict and propose an explicit change before implementing it. Record approved changes here with rationale and update related documents; do not silently replace established architecture.

## Accepted Product and Architecture Decisions

| ID | Type | Decision | Rationale |
| --- | --- | --- | --- |
| D01 | Product | Private annual seasons for approximately 15 friends; Google authentication and a nickname per season. | Match the group's yearly ranking workflow. |
| D02 | Product | Mobile-first responsive web POC; no native app requirement. | Keep delivery manageable by one developer. |
| D03 | Architecture | Supabase/Postgres and Supabase Auth; GitHub is the source of truth and migrations are versioned. | Keep infrastructure simple and integrity changes reviewable. |
| D04 | Product | Lifecycle is `SETUP -> VOTING -> LOCKED -> REVEAL`; reveal is deliberate at the party. | Closing voting must not expose results. |
| D05 | Product | No group preference data or inferred popularity before `REVEAL`, including for application admins. Only permitted personal and operational progress is visible. | Preserve the end-of-year surprise. |
| D06 | Architecture | One current vote per `(season_id, user_id, track_id)`, stored as `PASS`, `LIKE`, or `SUPER_LIKE`. | Preserve raw intent and prevent duplicate current votes. |
| D07 | Architecture | Transactional, idempotent voting using client action UUIDs, with audit history of changes. | Prevent lost votes and duplicate effects under retries. |
| D08 | Architecture | Database constraints/RLS are the security boundary where practical; clients cannot bypass voting rules. | Frontend assumptions cannot protect data integrity. |
| D09 | Architecture | Derive next tracks from missing votes and eventually use deterministic pseudo-random order per user. | Resume reliably while varying listening order. |
| D10 | Architecture | Derive Super Like usage from current votes; no mutable usage counter. | Avoid counter drift. |
| D11 | Product | Import the yearly Spotify playlist; eventually enrich tracks with Apple Music links and metadata. | Provide the season catalog and listening references. |
| D12 | Product | Separate scoring from raw voting and defer the final ranking algorithm. | Keep future reveal calculations flexible. |
| D13 | Architecture | Integrity precedes UI polish; avoid unnecessary services. | Keep the system reliable and maintainable. |
| D14 | Product | Invite users by email for a specific season; authenticate with the invited Google identity. A forwarded link alone grants nothing. | Keep membership private. |
| D15 | Architecture | Distinguish pre-authentication invitations from validated memberships; validate identity server/database-side. | Do not trust frontend identity claims. |
| D16 | Product | Catalog additions are allowed during `VOTING`, preserve votes, and can reduce completion percentages. | Include late-year releases. |
| D17 | Architecture | Derive completion from the current active catalog and votes; never persist permanent finished status. | Keep progress correct as the catalog grows. |
| D18 | Product | Admins may increase the season-wide per-member allowance during `VOTING`; decreases are not approved initially. | Grant additional Super Likes without losing usage history. |
| D19 | Architecture | Authorize and record allowance changes, including actor, time, reason, and old/new values; derive usage from votes. | Keep configuration changes understandable and usage consistent. |
| D20 | Architecture | Owner direct database access is an accepted trust boundary; initial encrypted voting or cryptographic sealing is unnecessary. | Keep operations simple while restricting application admins. |
| D21 | Product | Eventually let admins control visible result/insight categories after `REVEAL`; individual raw votes are not automatically public. | Preserve deliberate presentation and privacy. |
| D22 | Architecture | First database foundation collects and protects source data only; defer result calculations and reveal implementation. | Establish trustworthy data before results. |

## Accepted Foundation Decisions (2026-10-01)

| ID | Type | Decision | Rationale |
| --- | --- | --- | --- |
| D23 | Product | Season creator/provisioner is the first admin; roles are member and admin, scoped per season. | Simple authority without an organization system. |
| D24 | Architecture | Compare trusted verified Google email using trim/lowercase only; bind invitation acceptance to auth.users.id. | Reject forwarded invitations and arbitrary frontend identity claims. |
| D25 | Product | Replace votes during VOTING; no deletion back to unrated. | Support corrections while retaining history. |
| D26 | Architecture | Integer expected-version contract: 0 creates version 1; edits match and increment current version. | Reject stale concurrent edits. |
| D27 | Architecture | Exact accepted-action retries return stored outcomes; differing payloads with the same UUID fail explicitly. | Durable lost-response recovery. |

## Foundation Implementation Choices

These are engineering choices for the accepted scope, not additional product features. Secured Postgres RPCs, an actor advisory lock followed by a season row lock, and append-only vote/configuration/lifecycle events implement the contracts. Successful UUIDs are scoped per actor across seasons and retained with audit history. Failed actions reserve no UUID. Same-choice actions increment version and append an event. No timestamp-based voting window was specified; the season state defines the window.

Authenticated, verified Google users may create a season and become its first admin; this grants no access to other seasons. There is no role-promotion API. Invitations have no expiry/deletion API in this foundation. Every catalog row is initially active; destructive operations are unavailable.

There are no remaining product decisions blocking this database foundation. Production identity-provider configuration and recovery validation remain deployment prerequisites.

## Other Open Questions — Not Foundation Blockers

- Full invitation expiry, revocation, resend, and Google-account-change features remain deferred. The accepted minimal identity contract is D24; broader features need not block the foundation.
- Super Like season configuration remains explicit rather than a hard-coded product default. The working choice for the official 2026 season is 40 per member; see the accepted results planning below. Existing pilot/dummy allowances are not changed.
- Destructive catalog edits, merging/deduplication of voted tracks, retention, and account deletion: the foundation exposes no destructive operations and preserves history; final policy is deferred.
- Broader nickname rules, hosting, import/enrichment integrations, and production backup/restore operations. Production recovery is not a blocker to local foundation work, but must be defined and verified before real voting data is collected.
- Song-scoring formulas, artist aggregation, shared-PASS and overall similarity, defaults for additional result categories, party sequence, unrestricted post-reveal individual-vote access, and exceptional lifecycle corrections remain open. Song tie policy, love similarity v1, and its unified REVEAL publication policy were selected in the accepted results planning below.

## Database Foundation Scope

Implementation is now authorized. See [database-foundation.md](database-foundation.md) for commands, contracts, and verification status.

1. Establish local Supabase development and documented repeatable commands; add version-controlled initial migrations for core entities, relationships, constraints, and indexes.
2. Implement invitation/membership foundations using the accepted trusted identity matching and admin authority contracts. Do not deliver invitation emails or choose a provider.
3. Enforce secrecy with RLS and grants, including audit data, safe personal/operational progress reads, and prevention of direct-write bypasses. Keep others' raw votes restricted even in `REVEAL` until visibility is specified.
4. Implement transactional voting, action UUID idempotency, atomic audit history, concurrency-safe derived Super Like enforcement, and integer expected-version stale-write protection.
5. Implement authorized forward lifecycle transitions coordinated with vote writes, safe additions during `VOTING`, and authorized audited allowance increases.
6. Add synthetic fixtures and meaningful database integration tests, including concurrent sessions. Document the chosen contracts, test commands, and repeatable local database reset. Record production recovery follow-up requirements without selecting advanced infrastructure.

### Concrete Acceptance Criteria

- A fresh local database can be rebuilt from tracked migrations and synthetic fixtures, with documented setup/test commands and no secrets committed.
- Constraints prevent invalid raw vote values, duplicate current votes, invalid membership/track references, and unauthorized writes. Clients cannot bypass voting operations through table writes or alter audit history.
- Matching trusted Google identity can accept an invitation; uninvited, mismatched, forwarded-link-only, and client-forged identity attempts fail at the database boundary where testable. Admin authority cannot be self-assigned.
- Member and application-admin tests demonstrate no access to other users' preferences or aggregates in `SETUP`, `VOTING`, or `LOCKED`. Own votes and permitted operational progress remain available. `REVEAL` does not automatically publish raw votes.
- Tests cover first vote, an allowed existing-vote change, same-choice requests, failed-action retries, and concurrent actions under the reviewed contract. A lost-response simulation retries the original action and recovers its recorded outcome.
- Identical accepted-action retries produce one logical effect and one audit event; conflicting UUID payloads fail. Rollback leaves neither partial votes nor orphan audit events. Stale and concurrent-device edits cannot overwrite newer accepted state.
- Concurrent Super Like attempts near the allowance never exceed it. An authorized increase preserves existing usage and records actor/time/reason/old/new values; unauthorized changes and in-scope decreases fail.
- Voting-versus-locking race tests demonstrate coherent transaction ordering: no new vote is accepted after closure, and accepted-action replay adds no write. Unauthorized/invalid lifecycle transitions fail.
- Adding tracks during `VOTING` preserves existing votes and audit history, makes additions unvoted for all members, and recalculates completion, including a previously complete member becoming incomplete. Unauthorized catalog additions fail. No destructive catalog operation is introduced without an explicit policy.
- Relevant integration checks pass and their results/limitations are reported. No result calculation or reveal functionality is introduced.

### Explicitly Deferred

UI, actual invitation email delivery/provider selection, Spotify import integration, Apple Music integration, scoring formulas, leaderboards, result aggregation APIs, artist rankings, user similarity, party presentation logic, reveal-category implementation, and persisted result snapshots.

## Implementation Status

Database foundation migrations, configuration, synthetic fixtures, and integration tests are implemented. No UI, results, external music/email integration, or Git commit is included. Verification results and environment limitations are recorded in database-foundation.md.

## Frontend Implementation Note (2026-10-03)

The first browser slice uses Vite/React/TypeScript and the normal Supabase Google OAuth PKCE flow. A read-only `inspect_invitation` RPC bridges private invitation validation and nickname collection without creating membership or exposing the invitation table. `accept_invitation` remains the sole invited-membership write boundary. At that milestone nickname uniqueness was not required; the 2026-10-06 decision below supersedes this. See [frontend.md](frontend.md) for the compatibility details and manual OAuth setup. No results, voting UI, or admin dashboard is introduced.

## First voting implementation (2026-10-03)

The personal queue uses MD5 of colon-separated user/season/track UUIDs and a track UUID tie-breaker. This stable pseudo-random ordering requires no mutable index and naturally includes later catalog additions. Null queue results, including an empty catalog, mean “You’re caught up” with current rated/total and remaining allowance. A localStorage journal stores each pending action before transmission; unknown outcomes replay the same actor-bound UUID and payload. The existing cast_vote, expected-version, locks, RLS, audit, and derived allowance contracts are unchanged. A separate read-only queue RPC and explicitly invoked local fixture script support this slice; no results or scoring is added.

## My Picks and nickname identity (2026-10-06)

**D28 — accepted product change:** Within a season, nicknames must be unique case-insensitively. Preserve chosen display casing and permit reuse in another season. The uniqueness key is `lower(btrim(nickname))`, consistent with existing ordinary-space nickname trimming; no accent folding or extra Unicode normalization is introduced. Existing collisions stop the migration for explicit owner correction; do not rename users automatically.

My Picks uses existing RLS table reads and the existing cast_vote RPC. Search/filter stays in the browser; pagination uses track UUIDs. A same-choice selection is a UI no-op. A stale edit reloads the current vote and waits for a new user decision. The shared pending journal accepts nonnegative integer expected versions and remains compatible with existing version-0 records. Raw votes remain private in LOCKED and REVEAL.

GitHub Actions runs a minimal frontend job and a separate local Supabase integration job on disposable Ubuntu runners, with pinned actions/tool versions and no project/OAuth secrets. No new external service or deployment pipeline is introduced.

## Accepted catalog ingestion decisions (2026-10-07)

These decisions supersede the initial catalog design proposals. See [catalog-ingestion.md](catalog-ingestion.md) for details; no importer or migration is implemented by this record.

| ID | Type | Accepted decision | Rationale |
| --- | --- | --- | --- |
| D29 | Product | A season may designate one primary Spotify playlist initially; support other sources later without Spotify-coupled canonical storage. | Start simply and preserve provider independence. |
| D30 | Architecture | Permanent internal UUIDs identify canonical tracks and artists; external provider IDs are mappings only. | Metadata/provider changes must not change vote targets. |
| D31 | Product | Different released versions MUST be separate canonical tracks, including remixes, edits, extended/radio mixes, distinct released bootlegs, VIPs, acoustic/live/reworks and other variants. Metadata similarity or shared ISRC cannot collapse them. | Wrong merges are more damaging than duplicate records. |
| D32 | Product | Release-year mismatch is a visible review warning, not automatic exclusion/rejection; admin may explicitly include the item. | Provider dates can describe compilations, re-releases or other contexts. |
| D33 | Product | Default Spotify ingestion market is `IL`, configurable at the season/ingestion boundary. | Predictable availability without coupling identity to market. |
| D34 | Integrity | If either suspected duplicate has vote history, retain both tracks: no automatic merge/delete, vote movement, history/event rewrite, or silent deactivation. Flag for explicit review. | Historical voting integrity takes priority over catalog cleanup. |
| D35 | Architecture | Exact known provider identities reuse accepted mappings and canonical records. New match candidates require review or separate identity; ISRC/title/artists/duration are not automatic equivalence. | Safe idempotency without destructive inference. |
| D36 | Integrity | Reimports create no duplicate records for the same provider identity or season membership. Additions during VOTING preserve every vote/event and naturally reopen derived unrated work. | Reliable growth and retries. |

### Implementation recommendations, not accepted product rules

Use private provider mappings, source configuration, minimal import/run-item persistence, explicit grants, and a bounded local/admin CLI with dry-run/apply. Recommend operator OAuth with PKCE for accessible owned/collaborative playlists, reviewed year-inclusion evidence, conservative metadata refresh, and provider artwork URLs with fallback. Exact table shapes and operational defaults are proposals for implementation review. No integration, migration, CLI, OAuth, UI, scoring, or results is implemented in this design task.

No product-policy questions block the first importer. The actual designated playlist and permitted operator access are run-time configuration prerequisites. Future destructive reconciliation remains deferred and does not block preservation/reporting. No new tag or main merge accompanies this design commit.

## Accepted catalog admission refinement (2026-10-07)

These refine the preceding design; implementation remains deferred.

| ID | Accepted product decision |
| --- | --- |
| D37 | Automatically admit clean, unambiguous designated-playlist candidates after validation/identity checks; no per-track approval. Hold year mismatches, suspected matches, material identity inconsistencies, and insufficient identifying metadata for explicit review. |
| D38 | Admit new season tracks only in SETUP/VOTING, never LOCKED/REVEAL. |
| D39 | Playlist removal is non-destructive: no automatic removal, deactivation, deletion, or vote change. |
| D40 | Future explicit audited admin withdrawal is allowed only in SETUP/VOTING. Preserve canonical tracks, season associations, votes and events; stop new voting, exclude eventual scoring/results, and retain personal history marked withdrawn/ineligible. Exceptional post-lock correction remains future policy. |
| D41 | Suspected duplicates block automatic admission and merging. Review may admit a distinct recording, safely resolve a provider mapping, or defer/decline; it must not expose pre-REVEAL group preferences or weaken existing raw-vote privacy. |
| D42 | IL playback availability is not season eligibility. Flag restrictions; identifiable recordings follow ordinary automatic/review admission rules. |
| D43 | An admin may replace the designated playlist through an audited change in SETUP/VOTING; record the change, affect future imports only, and preserve already-admitted tracks. |
| D44 | Clearly non-identity-changing provider URL/artwork/availability/album/release observations may refresh automatically; material title, artist-credit identity, or version/remix changes require review. Never silently change a voted recording. |

Audited withdrawal is distinct from the automatic deactivation prohibited by D34. It is accepted future behavior, not a new importer feature in this documentation task. No genuine product decision blocks the first importer; storage and workflow details remain engineering recommendations.

## First importer implementation (2026-10-07)

The first bounded local Spotify importer is implemented by `20261007000100_catalog_import.sql` and `scripts/spotify-import.py`. Earlier unimplemented/proposed labels describe the design milestone. See [implemented importer contracts and operating guide](spotify-importer.md) for private provider-neutral mappings, source designation audit, Google/Supabase operator authentication, separate Spotify PKCE, authoritative plans and exception decisions, transactional item receipts, retention, bounds, and validation. The accepted catalog rules and existing voting/privacy contracts remain unchanged.

## Accepted initial production rollout (2026-10-11)

The owner selected Vercel Hobby and Supabase Cloud Free, with no paid upgrades or domain purchase for now. The requested frontend name is tiloz-ranking-2k26; its vercel.app domain remains subject to assignment. Production starts clean: local votes are experiments and are not transferred. Repeated hosted tests and a 2–3 user pilot use separate dummy seasons. The first dummy season allowance is 50; the official allowance was open at this milestone and its later working selection is recorded below.

A dummy season does not isolate shared schema/catalog changes or database restore. Destructive rehearsals require a separate disposable target once official data exists. Backup frequency, acceptable recovery loss/downtime, independent storage and scheduling remain open; tested recovery is required before official voting. See [deployment.md](deployment.md) for the runbook and unverified rollout status. Existing vote integrity, owner trust boundary and pre-REVEAL secrecy are unchanged.


## Authorized Cloud dummy pilot (2026-10-11)

The owner authorized a bounded production importer extension and supplied a Spotify source for the first dummy season. Remote operations require an exact HTTPS project origin, explicit project/season flags matching protected session metadata, a fresh Cloud Google operator session, and locally project/season-bound plan files. Existing Google-admin RPCs, Spotify PKCE grant, evidence-bound review, catalog/vote locks and secrecy remain unchanged. No service-role importer or direct table-write path is added. Full scans retain collision evidence; a stable first-20-occurrence apply limit bounds admission and retries. The owner explicitly approved the selected 2021–2025 release-year exceptions for this dummy season only. This does not approve other playlists, broader year exceptions, official-season voting or an unbounded production import. Recovery/restore readiness remains required before official voting.


## Mobile rating implementation details (2026-10-11)

The authorized pilot UX brief implements the existing left/PASS, right/LIKE, up/SUPER_LIKE mapping for unrated Rating cards only. Branded external links are shared with My Picks and use official locally stored assets. Submission/recovery/versioning/privacy rules are unchanged; cancellation is permitted only before submission and uncertain outcomes retain the original action. Card departure follows accepted receipt validation, and next-track failure retries existing reads only.

In a subsequent authorized visual revision, the owner accepted compact single-row icon/service-name buttons in place of the original full Apple Listen on badge and Spotify full-logo presentation. The official provider icons remain unchanged local artwork; a shared Listen on caption and the existing accessible link names identify the action. Red/green button colors, equal dimensions and a group aligned to the content column are presentation details, with no catalog, playback or voting contract change.

Activation (12 CSS px), directional dominance (1.35×), clamped quarter-surface thresholds, ±7° horizontal rotation, and 210/220/180 ms return/exit/entry timings are engineering calibration values documented in [frontend.md](frontend.md), not historical product decisions or physically validated thresholds. Browser simulations passed; physical Safari/iOS and Chrome/Android testing remains a pilot gate. This entry preserves earlier decisions and adds no results, Undo, music playback/OAuth, queue, or backend contract.


## Accepted compact rating and scroll fallback (2026-10-11)

Following the owner's phone screenshot and approval to continue, mobile Rating prioritizes a single visible screen containing the artwork, track details, listening links and all three vote buttons. Left/PASS, right/LIKE and up/SUPER_LIKE remain the mapping when the page fits. If the visible viewport cannot contain the page, native vertical scrolling takes priority and Super Like uses its explicit button. Vertical gestures yielded to scrolling never become votes through later sideways drift; viewport mode changes cancel an active gesture before submission. This is an accepted interaction adjustment to prevent accidental votes, with no change to stored choices, allowances, durable action identity, privacy or the official season. Calibration and physical-device limitations are documented in [frontend.md](frontend.md).


## Accepted borderless artwork and vote order (2026-10-11)

The owner approved removing the visible artwork frame and permanent drag caption, and ordering vote controls as PASS left, SUPER LIKE center and LIKE right. Artwork fills its existing square drag surface without outer padding. Gesture and saving/receipt feedback use the existing instruction row below the controls, outside the album image, without reserving a separate frame band. This supersedes the original visual frame treatment while preserving gesture mapping, scrolling safety and all voting/privacy contracts. See [frontend.md](frontend.md) for implementation and verification.

## Accepted results and Wrapped planning (2026-10-24)

The owner chose a practical v1 to advance development, with explicit future revisions possible. These are planning decisions, not claims that results functionality is implemented. See [results-and-wrapped.md](results-and-wrapped.md) for precise definitions and status.

| ID | Type | Decision | Rationale |
| --- | --- | --- | --- |
| D45 | Product | Group and interpersonal Wrapped is the primary outcome; song top 100–200 is another output and personal summaries are a bonus. | Prioritize shared favorites, differences, and named group stories. |
| D46 | Product | Working official-2026 allowance: at most 40 SL per member, with no obligation to use all. Retain explicit season configuration and the existing audited-increase contract. | Provide a limited favorites set without rewarding unused votes or changing pilot data. |
| D47 | Product | Same song-scoring rule for each voter; no extra power for fewer ratings/LIKEs/SLs. No minimum rater count for eligible song rankings, and closing need not wait for universal completion. | Count actual choices without turning missing votes into PASS or compensating incomplete ballots. |
| D48 | Product | Equal song scores share competition rank (1, 2, 2, 4); include all tied tracks at the top-N cutoff, independently per ranking method. | Preserve meaningful ties rather than fabricate preference differences. |
| D49 | Product | Love similarity v1 combines 75% loved-track set overlap and 25% SL set overlap on eligible co-rated tracks. Keep evidence counts and a separate algorithm version. | Recognize LIKE/SL shared affection and give matching favorites additional influence. |
| D50 | Product | Named, bounded insights for season members after REVEAL are desired; raw individual ballots and unrestricted exports remain private. Final calculations may run after LOCKED but remain secret until authorized REVEAL access. | Enable the intended interpersonal experience while preserving existing secrecy and vote durability. |

Shared-PASS and overall similarity, zero-denominator UI fallback, evidence thresholds for awards, artist aggregation, song-score values, song-ranking toggle defaults/status, and award selection remain open. Track coverage display is provisional. Candidate song formulas are not approved by D49. Formula selection uses synthetic examples only; unrevealed real votes must never be used for tuning.

The [bounded calculation slice](taste-similarity-v1-implementation.md) is implemented as a [pure module](../src/domain/taste-similarity.ts) with [synthetic tests](../tests/frontend/taste-similarity.test.ts). It uses `taste-love-v1`, 0–1 values without rounding, explicit undefined-component reasons, and no combined score when either component is undefined. That calculation milestone introduced no application result path, database change, real-vote access, or deployment. The category-opening policy selected below now has a separately implemented [server boundary](wrapped-results-server.md); evidence display and undefined-score presentation still need design work.

## Accepted season admin, publication, and Reveal V2 (2026-10-25; revised 2026-12-07)

| ID | Type | Decision | Rationale |
| --- | --- | --- | --- |
| D51 | Product | Love similarity is unavailable before REVEAL and becomes available to same-season members when REVEAL is deliberately entered; no separate category-opening action is required. | Keep the party reveal deliberate without creating a dead intermediate results state. |
| D52 | Product | The planned per-season admin panel contains the forward lifecycle controls; at REVEAL it links to the results page. Existing forward-only, one-step transitions remain unchanged. | Keep publishing and presentation as one coherent party action. |
| D54 | Product/security, 2026-12-07 | For the party test, group show, full and personal result displays, and all preference-bearing result RPCs are season-admin-only, even after REVEAL. Synthetic rehearsal is also admin-only. REVEAL remains mandatory for real results; VOTING and LOCKED stay secret even from admins. This temporarily supersedes D50/D51 member publication. Any later member release requires an explicit decision and implementation. | Keep the results a surprise for invited voters until the owner chooses a later release. |
| D55 | Product, 2026-12-07 | Reveal V2 is a private cinematic Hardstyle awards show with dedicated scene layouts, one visual focus per scene, visible track identity before questions, a host-controlled hybrid timeline compatible with a keyboard presentation clicker, and five recurring games: Guess the DJ, The Loyal Fan, The Rebel, Musical Twins, and Unexpected Taste. A 20–30 minute show is welcome without a hard duration cap. Meaningful repeated stories and tracks are allowed; avoid aggressive automatic deduplication. Game clues and answers must be evidence-backed. | Make the party presentation compelling while preserving trustworthy results and the owner's control. |
| D56 | Product, 2026-12-13 | Use the six-act first-show order: Opening, Year in Numbers, Group DNA/games, Artists, Track Countdown, Finale. Keep the current dark/lime visual identity. Use existing catalog artwork in Reveal when available, with a readable fallback; do not defer all artwork until a new result RPC exists. The established strengthened top-30 scope and tie rules remain authoritative. | Give the first V2 show a clear order and recognizable stage while using images already present in the catalog without changing votes or scoring. |
| D57 | Product, 2026-12-17 | The Group Show is entirely host paced: each question, clue, answer, page, and scene changes only on a click or keyboard clicker input. Remove timed entrance advancement and Pause/Resume. This supersedes the hybrid timeline part of D55. | Keep every reveal under the host's direct control and remove a control that implied autoplay. |
| D58 | Product/security, 2026-12-20 | The owner authorized implementation of member-facing Personal Wrapped and Soundtracks on the existing non-admin REVEAL results work, with no Production deployment until separate approval. Own-card exports stay local and optional; shared friend exports require mutual, withdrawable consent. The implementation and remaining gates are recorded in [Personal Wrapped and Soundtracks](personal-wrapped-soundtracks.md). | Add personal and friendship experiences without treating REVEAL as public access or expanding export permission beyond consent. |

The original 2026-10-25 decision required a separate manual opening. On 2026-11-16 the owner explicitly replaced it with unified REVEAL publication and removal of the separate admin box. Historical settings/events remain preserved; the retired setter rejects mutations. The panel links to the results route after REVEAL and recovers uncertain lifecycle transitions through authoritative reads. See [current server contract](wrapped-results-server.md) and [closeout](admin-closeout.md). Other categories and detailed result presentation are not automatically approved.


## Interim admin assignment and future season creation (2026-10-25)

The owner requested setting each season's admins in the database, identifying accounts by Google email. The existing D23 membership role remains authoritative: resolve a verified Google account to its stable user ID and assign `admin` only within the selected season. The [owner procedure](season-admin-panel.md#admin-identity-and-interim-database-assignment) is an engineering operating choice under D20; it introduces no new email-based authorization field, browser grant or role-management API.

| ID | Type | Decision | Rationale |
| --- | --- | --- | --- |
| D53 | Product — future work | Implement a season creation flow within the platform. Reuse the existing creation contract: a verified Google creator becomes the first admin of a new SETUP season. | Let the owner prepare future seasons through the app. |

D53 records requested future scope, not a completed feature. Form design, validation/recovery, navigation and tests remain implementation work. Invitation delivery and role-management UI are separate scope. No account assignment, migration or database operation accompanies this documentation update.

## Expanded season operations (2026-11-03)

The following implementation scope is approved for the dedicated `season-admin-operations` branch. Season creation remains owner-operated and outside the ongoing-season panel. The homepage may later list all seasons available to the signed-in account, but it must not create seasons in this slice.

- A season must always retain at least one admin; removing or demoting the final admin is rejected.
- Member and invitation operations are season-scoped. Admin assignment resolves a verified Google email to the stable Auth user ID; email text is never the authorization binding.
- Member progress and Super Like allowance appear as lightweight operational fields in the members section. Preference values and group aggregates remain excluded.
- Spotify and Apple Music imports share one canonical catalog. Automatic admission requires both provider links, a clean duplicate check against existing catalog/provider mappings, and no ambiguous match. Incomplete or duplicate candidates are held for review while valid items continue.
- Catalog totals are shown as a compact summary. Adding tracks during `VOTING` preserves existing votes and audit history.
- A standalone audit/recovery dashboard is deferred. Operation-specific receipts, errors and retry controls remain part of each workflow.
- Publishing controls apply only to approved result categories. `love_similarity` remains unavailable until the same-season admin deliberately enters `REVEAL`; no second opening action remains; other formulas/categories need separate approval.

These are accepted product boundaries for implementation. Exact tables, RPC names, provider adapters, review payloads and UI layout remain engineering work and must preserve RLS, locks, immutable history, idempotency and synthetic-test requirements.
