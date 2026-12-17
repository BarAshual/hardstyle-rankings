# Data Model

## Reveal snapshot contract (2026-11-30)

The [approved Reveal design](reveal-wrapped-design.md) requires a frozen eligible track set and participating member set at LOCKED. Freeze IDs and a result-contract version without modifying current votes, vote events or season-track history. The same frozen set supplies ranking eligibility and the denominators for 70% coverage. A one-time additive backfill records current active track/member IDs for seasons already LOCKED/REVEAL, without examining ballots. Results remain derived from current votes belonging to those IDs. The result API exposes authorized presentation data, not direct table privileges.

## Status

Versioned migrations implement this baseline. See [database-foundation.md](database-foundation.md) for concrete API contracts and security. Foreign keys restrict deletion; no destructive catalog or account operations are exposed.

## Entities

| Entity | Purpose and expected relationships |
| --- | --- |
| `seasons` | Annual season name/year, lifecycle state, and Super Like allowance configuration. |
| `season_invitations` | Admin-invited email for a season; may exist before authentication and without a user ID. Normalized email is unique per season; acceptance records user ID and timestamp. |
| `season_members` | Membership keyed by season and authenticated user; season-specific nickname. Created only after validating the invited Google identity. Role is member or admin; creator is the first admin. Display nickname casing is preserved; `(season_id, lower(btrim(nickname)))` is unique. |
| `tracks` | Canonical track identity, title, artwork, Spotify/Apple Music references, and metadata. Permanent internal UUID; distinct released musical versions require separate identities. Provider mapping storage is proposed below. |
| `artists` | Canonical artist identity and metadata. |
| `track_artists` | Many-to-many track/artist association; ordered credits are implemented; structured credit roles remain a future extension. |
| `season_tracks` | Tracks included in each season; unique season/track association. Supports catalog growth during `VOTING`; an active flag is stored, with no deactivation API. |
| `votes` | Current raw choice for a season, user, and track, with timestamps as needed. A positive integer version is required. |
| `vote_events` | Append-only audit and replay ledger for accepted vote actions: actor/action UUID, target, expected/result version, prior/new choice, and timestamp. |
| `season_config_events` | Append-only record of allowance increases with actor, reason, timestamp, and old/new values. |
| `season_lifecycle_events` | Append-only record of forward lifecycle transitions with actor, timestamp, and old/new state. |

Supabase Auth provides user identity. A separate application-wide profile table is not yet required; nicknames belong to season membership.

## Required Integrity

- Enforce a primary key or unique constraint on `votes (season_id, user_id, track_id)`. Each rated tuple has exactly one current vote; absence means unvoted.
- Restrict vote values to `PASS`, `LIKE`, and `SUPER_LIKE`. Do not replace raw choices with numeric scores.
- Require votes to reference both valid season membership and a track included in that season, preferably through composite foreign keys.
- Enforce valid lifecycle states. Vote mutations are permitted only during `VOTING` through the controlled transactional interface.
- Derive Super Like usage by counting current `SUPER_LIKE` votes for the member/season. Enforce the allowance safely under concurrency; a client check or an unprotected count-then-write is insufficient.
- Derive progress and unvoted tracks from the current active `season_tracks` catalog and `votes`; no mutable current-track index, permanent finished flag, or Super Like counter. Additions preserve existing votes and can lower completion percentages.
- Allow authorized increases to the season-wide per-member allowance during `VOTING`; record when, why, by whom, and old/new values. Decreases during `VOTING` are outside initial scope.
- Atomically preserve vote changes in `vote_events`. Clients must not rewrite or delete audit history.
- Enforce action UUID uniqueness in a defined scope; scope and retention are implementation-contract decisions, not implied by UUID format. Persist enough request/outcome information to deduplicate retries and detect conflicting payloads. `vote_events` stores payload and outcome, unique by actor/action UUID and by vote/version.

## Data Safety and Visibility

Protect current votes and audit events with the same pre-reveal secrecy boundary. Operational completion queries must omit preference values. Ranking outputs belong to a separately authorized reveal path, not fields exposed with the normal track catalog.

Do not introduce cascading deletion that can erase voting history without an explicit retention decision. Deletion/replacement/merging/deduplication of voted tracks, account deletion, and backup/restore procedures must be resolved before affected features ship. Missing Apple Music matches should not force invented provider identities; enrichment policy remains open.

## Implemented Storage Choices and Open Details

Append-only `season_config_events` records allowance increases; `season_lifecycle_events` records authorized state transitions. `vote_events` is both immutable audit history and the accepted-action replay ledger. Versions are required. Event immutability is enforced by grants and triggers; current vote/event consistency is checked at transaction commit.

Invitations compare trimmed, lowercase email without alias folding. Trusted Google identity data in auth.identities and a confirmed matching auth.users email are required; user-editable metadata is never trusted. Acceptance binds to auth.users.id. Expiry, revocation, resend, and account switching remain deferred.

The initial foundation included no results. The later [server slice](wrapped-results-server.md) adds private `season_result_categories` and append-only `season_result_category_events`, plus guarded summary RPCs. These tables are preserved as historical compatibility records; the current contract authorizes Love similarity from REVEAL on the unified results page. There are no persisted scores or snapshots, and REVEAL never broadens raw-vote access.

[Love similarity v1](results-and-wrapped.md) is now an approved derived calculation, not a storage change. The [implemented isolated calculation](../src/domain/taste-similarity.ts) uses explicitly scoped current ballots and eligible track IDs in memory, rejects mismatched seasons and duplicate current choices, and returns comparison counts under `taste-love-v1`. Zero unions have undefined values with reasons; either undefined component leaves the combined score undefined. See the [implementation contract](taste-similarity-v1-implementation.md). The shared count helper now also consumes authorized per-pair evidence from the server slice; the JSON adapter preserves undefined values as null with reasons. The additive visibility migration stores no results and does not change vote/audit/RLS contracts or mutable counters.

## Ingestion additions

[Catalog ingestion design](catalog-ingestion.md) reviews the actual catalog constraints and recommends private track/artist provider mappings plus minimal import/item records. Accepted rules require provider keys to map to permanent internal UUIDs, mandatory separation of distinct released versions, and ISRC as matching/review evidence only. Recommended constraints keep provider keys unique and ISRC nonunique. Existing catalog URL fields would initially remain compatible display projections. The additive `20261007000100_catalog_import.sql` migration implements the first importer; no import operation rewrites votes or audit history.

Recommend source configuration with one primary playlist per season and configurable Spotify market (initially `IL`), private track/artist mappings with provenance and first/last observation times, and run/item records including mode and release-year inclusion decisions. Canonical titles/credits/duration stay curated; provider URL/artwork/availability/album/date observations can refresh under the documented policy without repointing identities. Suspected voted duplicates retain both canonical UUIDs and history and receive a private review record. The implemented private table shapes and additive artwork curation flag are documented in [importer contracts](spotify-importer.md).

Accepted admission policy distinguishes auto-admissible clean candidates from review-required exceptions; suspected duplicates cannot enter the season automatically. Recommended import-item records store that classification, evidence, and exception decision without preference data. IL availability is a provider observation, not an eligibility field. Source configuration changes must record actor/time and old/new playlist, apply only in SETUP/VOTING, and leave admitted memberships intact.

Future audited withdrawal retains `season_tracks` and all restrictive vote/event relationships, stops new voting, excludes the association from eventual results, and exposes withdrawn/ineligible status only through appropriate personal history. Recommend explicit withdrawal actor/time/reason and eligibility history alongside the active state; no columns or API are implemented. Admission and normal withdrawal are limited to SETUP/VOTING. Reimports never remove or reactivate memberships automatically. Existing derived active-catalog progress and retained-vote Super Like accounting are unchanged by this documentation refinement.

## First importer implementation (2026-10-07)

The first bounded local Spotify importer is implemented by `20261007000100_catalog_import.sql` and `scripts/spotify-import.py`. Earlier unimplemented/proposed labels describe the design milestone. See [implemented importer contracts and operating guide](spotify-importer.md) for private provider-neutral mappings, source designation audit, Google/Supabase operator authentication, separate Spotify PKCE, authoritative plans and exception decisions, transactional item receipts, retention, bounds, and validation. The accepted catalog rules and existing voting/privacy contracts remain unchanged.
