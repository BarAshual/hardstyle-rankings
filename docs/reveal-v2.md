# Reveal V2 product direction and pilot review

Status: owner-approved presentation direction on 7 December 2026. This document records product decisions and the current implementation gap. It does not authorize a scoring change, database write, production rollout, or broad implementation without reviewing the proposed contracts.

## Approved direction

Reveal is a private, cinematic Hardstyle awards show with an original visual identity, festival energy, animated statistics, dramatic chapters, a human host, and interactive games. It should use dedicated layouts for track, multi-track, participant, statistic, comparison, hypothetical, and ranking moments. Each scene has one clear visual focus. Track-specific scenes show the track title and ordered artist credits before the question and retain them through the answer; use artwork when available and a readable fallback otherwise.

The host can stand away from the computer and advance with a compatible keyboard presentation clicker. Every question, clue, answer, page, and scene advances only after a host click or clicker press; no timed autoplay or automatic entrance step runs. Provide skip, replay, back, jump, and a way to shorten the show. Pause/resume is unnecessary in this manual-only flow. A 20–30 minute full show is welcome, not a hard limit. Repeated insight types and tracks are welcome when different data tells another interesting story; do not aggressively deduplicate or suppress them solely to hit a duration target. Combining related stories is optional when it improves clarity without hiding results.

Five recurring game formats are approved: Guess the DJ, The Loyal Fan, The Rebel, Musical Twins, and Unexpected Taste. Guess the DJ first reveals three Super Liked track cards one at a time, then holds for verbal guesses before revealing the participant. Clues must be supported by actual authorized results. Represent all valid answers or omit an ambiguous round; never invent uniqueness. Unexpected Taste needs an explicit, defensible baseline before it can be implemented. Audience phone submissions and synchronization are not part of this approval.

Existing result formulas, eligibility, frozen catalog/member sets, competition ties, and lifecycle secrecy remain authoritative in [results-and-wrapped.md](results-and-wrapped.md). The 7 December admin-only presentation decision in [decisions.md](decisions.md) remains in force: only a season admin may access the group show, synthetic rehearsal, full or personal result display after REVEAL. SETUP, VOTING, and LOCKED expose no group preferences even to admins. A later member release needs its own approval and server-side change.

## Pilot evidence and current code

The owner reports that the isolated 35-track Preview pilot had seven voters including the owner and was manually advanced through LOCKED to REVEAL. Eight private screenshots show rendered group moments. They confirm presentation defects, not vote totals, calculation accuracy, or the current database state. Current counts, completion, allowance, device/browser coverage, and personal results still need read-only verification; see [QA-015](#work-items-and-dependencies). Do not reverse or reset the human pilot.

The current [result calculator](../src/domain/reveal.ts) produces ranked tracks, member references, and insight `trackIds`/`memberIds`. The [show renderer](../src/Reveal.tsx) still reduces most insights to `question`, `answer`, `evidence`, and `clue` strings; multi-track insight scenes need structured templates. Tied rankings now use a shared rank/score and separate paged track cards, without joined title strings. The guarded versioned result DTO includes track title and ordered artists but no artwork field. A client adapter reads existing catalog artwork only after the result RPC authorizes the season admin in REVEAL; it does not fetch raw ballots or change scoring.

The current `no_stars_all` rule is no Super Likes, at least 70% of frozen members actually rating the track, and LIKE from at least 75% of actual raters. Its displayed like fraction uses actual ratings, not necessarily all season members. Divisive selection requires at least three loves and three PASS, orders by closeness to an even split then actual rating count, shows ten tracks and only a count of further boundary ties. The Super Like counterfactual changes one Super Like to LIKE in calculation only and recomputes that track's competition rank. Close margin chooses the smallest positive gap between adjacent distinct strengthened score groups within the top ten. The current three-track identity round chooses a combination that identifies exactly one member, then shows only the first track title as a clue.

Equal-strength featured insights now remain separate scenes with their own track and evidence; the old 12-story display cap was removed so a tied story is not silently dropped. The two-pass diversity ordering remains, and some other multi-entity insight answers still need structured templates. Current `buildMoments` orders top-30 ranking groups and selected insights without chapters; playback has only question/clue/answer/next and forward keyboard input. The new chapter, beat, and clicker behavior is not implemented.

## Local implementation progress (8 December 2026)

BUG-001's track-identity defect is fixed in the presentation layer: single-track insight scenes now resolve their referenced track from the same authorized calculated result and keep its title and ordered artist credits visible through question and answer. A later additive client adapter uses the catalog's existing artwork URLs for these tracks, ranking answers, and the full result list, with readable fallback for missing or failed images. The guarded result RPC remains unchanged. This does not alter the `lone_pass` eligibility rule, vote counts, or server authorization.

BUG-005 now uses that track identity in Behind the Star. A unique Super Like voter receives an optional clue only when the authorized result shows that same member also Super Liked another eligible track; the chosen other track follows the deterministic result ordering. With multiple star voters or no second star, the clue is omitted. The plural question and answer retain all actual Super Like voters. The host can show or skip a supported clue, step back through the current moment, and replay it. This is a presentation-only use of the existing frozen projection; it does not alter scoring or authorization. Full clicker and shared beat behavior remains PLAY-013 work.

## Proposed design, pending review

A typed scene/beat model, exact timing, keyboard mappings, recovery policy, audio rights, game eligibility, and artist aggregation are implementation proposals or open questions. The owner accepted the six-act order, current dark/lime visual identity, and use of existing catalog artwork on 13 December; see D56. First review a small vertical slice with one statistic scene, one Guess the DJ round, and one tied ranking scene. Keep the presentation layer separate from authoritative scoring and server authorization. Use synthetic fixtures for calculations and authorization tests; inspect the revealed human pilot only through permitted read-only operational and presentation paths.

## Work items and dependencies

The 15 work items in the 7 December handoff are published as [GitHub issues #5–#19](https://github.com/BarAshual/hardstyle-rankings/issues/5). The owner authorized publishing the eight revealed-pilot screenshots and 15 schematic concept images in the public repository. They are linked from their matching issues and stored in the single image-only commit [`473f7f5`](https://github.com/BarAshual/hardstyle-rankings/commit/473f7f557f64547e39aa76d25a0df1253c8f86da) on `codex/reveal-v2-media`; `main` and application code were not changed by that commit. The concepts are wireframes, not verified results. The public QA-015 issue covers synthetic regression validation; private human-pilot verification remains in the local handoff.

| Work item | Hard prerequisites | Coordination |
| --- | --- | --- |
| [FEATURE-004](https://github.com/BarAshual/hardstyle-rankings/issues/5) | None; umbrella | All work items |
| [QA-015](https://github.com/BarAshual/hardstyle-rankings/issues/19) | None for baseline; final validation follows implementation | All work items |
| [BUG-001](https://github.com/BarAshual/hardstyle-rankings/issues/6) | None | SCENE-011 |
| [SCENE-011](https://github.com/BarAshual/hardstyle-rankings/issues/15) | None | COMP-012, PLAY-013 |
| [BUG-005](https://github.com/BarAshual/hardstyle-rankings/issues/9) | BUG-001 | SCENE-011, FEATURE-010 |
| [COMP-012](https://github.com/BarAshual/hardstyle-rankings/issues/16) | SCENE-011 | PLAY-013 |
| [PLAY-013](https://github.com/BarAshual/hardstyle-rankings/issues/17) | SCENE-011 | COMP-012 |
| [UX-002](https://github.com/BarAshual/hardstyle-rankings/issues/7), [UX-003](https://github.com/BarAshual/hardstyle-rankings/issues/8), [UX-006](https://github.com/BarAshual/hardstyle-rankings/issues/10), [UX-007](https://github.com/BarAshual/hardstyle-rankings/issues/11), [UX-008](https://github.com/BarAshual/hardstyle-rankings/issues/12) | SCENE-011 | UX-002 with RANK-014 |
| [RANK-014](https://github.com/BarAshual/hardstyle-rankings/issues/18) | SCENE-011, PLAY-013 | UX-002, COMP-012 |
| [FEATURE-010](https://github.com/BarAshual/hardstyle-rankings/issues/14) | SCENE-011, PLAY-013 | COMP-012 |
| [UX-009](https://github.com/BarAshual/hardstyle-rankings/issues/13) | SCENE-011, PLAY-013, FEATURE-010 | Guess the DJ vertical slice |

Recommended order: (1) read-only QA-015 baseline and BUG-001/BUG-005 track context; (2) FEATURE-004 design review plus SCENE-011 scene contract and a small visual slice; (3) COMP-012 and PLAY-013 jointly define manifest/beat/control contracts; (4) migrate UX-003/006/007/008 and UX-002 with RANK-014; (5) UX-009 as the first FEATURE-010 game, then the remaining four after rule review; (6) QA-015 integration and party-screen/clicker validation. FEATURE-004 is an umbrella, not a hard blocker. UX-002 and RANK-014 coordinate without a circular dependency. QA-015 starts early and closes last.
