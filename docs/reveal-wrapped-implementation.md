# Reveal and Wrapped implementation handoff

2026-11-30. Read the [approved v0.7 design](reveal-wrapped-design.md), [decision update](decisions.md#reveal-and-wrapped-approval-2026-11-30), and [result baseline revision](results-and-wrapped.md#approved-reveal-and-wrapped-revision-2026-11-30) first. This document records the new implementation, not additional product approval.

## Contract and operations

The additive `20261130000100_reveal_wrapped.sql` migration creates private frozen track/member ID sets. The `VOTING -> LOCKED` transaction captures those sets while holding the season row lock. Invitation creation and first acceptance then close; an already accepted invitation replay still returns its season. Existing LOCKED/REVEAL seasons receive a one-time metadata-only capture at migration. The migration never reads or changes votes, audit events, or result history. `get_reveal_dataset(uuid)` requires an authenticated member of the selected season and REVEAL before reading any preference. It returns only versioned presentation fields (`version`, `tasteAlgorithm`, `seasonId`, `seasonName`, member ID/nickname, eligible track ID/title/artists, current choice by member/track). No email, vote version, timestamp, action ID, event history, or direct table grant is added. The response is `no-store`. The retired `get_love_similarity_results` v1 RPC remains unchanged for compatibility; the new client uses `taste-love-v2` under the `reveal-v1` DTO version.

The browser holds the authorized result projection in memory only. Local storage contains only `{index,phase}` under account, season, rehearsal/live, result version, show version and a deterministic result signature. A changed result cannot resume a cursor into a different story; old keys are removed when new progress saves. Result loading errors are generic. Rehearsal checks current season membership but generates eight fake guests, forty fake tracks, and deterministic fake votes locally; it never calls the real result RPC or advances lifecycle.

No production migration or deployment was performed. Before an approved production change: review the one-time eligible-set capture against the intended already locked/revealed seasons, verify backups and rollback/recovery, apply migrations through the documented [deployment procedure](deployment.md), and confirm a same-season member can access results only after deliberate REVEAL. The new snapshot tables can be left in place on rollback; do not delete or rewrite real votes/events. The previous app remains compatible until the frontend is switched. Do not use a production backend for rehearsal or preview.

## Run and rehearse

Use the normal [frontend setup](frontend.md) with a disposable synthetic Supabase project that has this migration and seed. Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, and `scripts/test-db.sh`. The database suite guard verifies local routing, migration fingerprint, and the five synthetic Auth identities before writes. Never run `supabase db reset` on a linked or non-disposable project.

For rehearsal, sign into a member account in a synthetic environment, open its season homepage and choose **Practice the group show with synthetic votes**. The URL is `/seasons/<season-id>/rehearsal`. Use **Start show** or **Continue show**, then the large button, Space, Enter, or Right Arrow for clue/answer/next. **Previous reveal** revisits an already reached moment; **Start again** requires confirmation. **Full results** and **My results** are available as separate views. Refresh to verify resume. The rehearsal banner identifies fake data. For a revealed synthetic season, `/seasons/<season-id>/results` follows the same show flow with authorized season data.

## Requirement to implementation and verification checklist

| Requirement | Implementation | Synthetic verification |
| --- | --- | --- |
| Pre-REVEAL secrecy, admin denial, outsider and cross-season denial | Guarded RPC before preference query; raw tables retain RLS | `test_reveal.py`, existing `test_results.py` |
| REVEAL permits same-season named choice breakdowns; no email/audit export | `get_reveal_dataset`, `VoteBreakdown` | `test_reveal.py` DTO and RLS assertions |
| Durable votes, versions, audit, forward lifecycle | Additive migration; existing voting functions unchanged | Full guarded database suite |
| Frozen eligible catalog/member denominators | Snapshot tables on LOCKED; late admission blocked | `test_reveal.py` freeze test |
| Strengthened/dry scores, competition ties, top-30 boundary | `src/domain/reveal.ts` | `reveal.test.ts` score/rank cases |
| Taste v2 zero empty-SL union, undefined empty-love union, 70%/30 title, displayed one-decimal co-winners | Versioned pure result engine | `reveal.test.ts` taste cases |
| Divisive top ten, three love/three PASS, ties and omitted boundary | Pure result engine and full-results hero/list | `reveal.test.ts` cap/tie case |
| Against the World one SL, 70% members, 75% actual PASS | Pure result engine | `reveal.test.ts` missing/threshold case |
| Expanded section-16 insight pool, exact ties, counterfactual without mutation | Pure insight candidates; deterministic selection | `reveal.test.ts` counterfactual/selection; further scenario depth remains desirable |
| No spoiler, manual clue and reveal, dry after podium | `buildMoments`, `GroupShow` | `Reveal.test.tsx` spoiler order and manual/resume flow; synthetic visual pass |
| Full results search/method switch, named track detail and personal results | `FullResults`, `PersonalResults` | UI test plus typecheck/build; synthetic visual pass |
| Refresh, retry, restart, account/season/mode/version isolation | Progress key and generic error flow | `Reveal.test.tsx` retry/resume/restart/rehearsal |
| Synthetic rehearsal without live results/lifecycle changes | `rehearsalData`, membership check | `Reveal.test.tsx` verifies no result RPC |
| Mobile/projector, long names, keyboard, reduced motion | Responsive CSS, large show type, keyboard handler, reduced-motion rule | Browser visual pass at 320×720, 390×844 and 1280×720; no horizontal overflow; keyboard/UI tests; reduced-motion CSS rule confirmed |

## Current limitations for review

- The result RPC returns the full eligible season presentation projection in one authorized response. For the expected group size this avoids new infrastructure, but a production volume/performance check must use synthetic data of similar size. Never calibrate with live ballots before REVEAL.
- The show uses manual button/key stages. Host pacing is not timed; a synthetic rehearsal should check whether 10–12 chosen insight moments fit a 15–25 minute party slot.
- The worktree has not been deployed. A full browser run against the disposable backend, rather than the synthetic in-memory visual preview, remains a release check. The visual preview used fallback fonts because this worktree linked dependencies outside Vite's file-serving allow list; the production build includes the font assets.

## Checks run in this worktree

`npm test`: 247 passing frontend tests. `npm run typecheck`, `npm run lint`, and `npm run build`: passing. The guarded full synthetic local database/Data API suite: 101 passing tests. The final focused Reveal database tests: 3 passing, including `Cache-Control: no-store`. A temporary Supabase project named `hardstyle-reveal-synthetic` was started on distinct ports and removed afterward; the repository's normal `supabase/config.toml` was restored. No production data or credentials were used.
