# Reveal V2 design review and implementation plan

Status: owner review in progress, updated 13 December 2026. This is the FEATURE-004 (#5) review package. The owner approved the six-act order and existing dark/lime styling in chat, and asked to use existing track artwork. No new scoring, access rule, deployment, or database operation is approved by this plan.

## Accepted constraints

- D54: the season admin alone may read real results after REVEAL and open synthetic rehearsal. SETUP, VOTING, and LOCKED expose no group preferences even to admins. Server checks remain authoritative.
- D55: original Hardstyle awards-show identity, dedicated track/participant/statistic/comparison/hypothetical/ranking scenes, one visual focus, visible track title and ordered artists before questions and after answers, human host control, keyboard clicker compatibility, five factual game formats, and meaningful repeated stories. Twenty to thirty minutes is welcome, not a cap.
- Existing strengthened/dry formulas, frozen eligible member and catalog sets, actual-rating denominators, competition ranks and complete top-30 boundary ties are authoritative. The full results route remains available to the authorized admin. Do not interpret concept images or pilot screenshots as scoring evidence.

## Current implementation and gaps

`calculateReveal` consumes the authorized `reveal-v1` projection (member ID/nickname, eligible track ID/title/ordered artists, current eligible choices). Its `Insight` objects retain `trackIds` and `memberIds`, but most display fields are strings. The guarded `get_reveal_dataset` RPC has no artwork; after it authorizes the admin in REVEAL, the client reads existing catalog artwork for only its eligible track IDs through catalog RLS. Missing or failed images use a fallback. BUG-001 and BUG-005 resolve single-track identity without changing the RPC. Equal-strength featured stories stay separate, and the old 12-story cap is removed. `buildMoments` spreads eligible stories across ranking beats and favors changes of insight type, member and track. Adjacent track-based identity quizzes for the same person and insight kind become one hidden-name question followed by paged evidence; the composer only names a shared artist when the track credits verify it. Any other unavoidable run of three or more same-kind stories becomes one themed moment with paged evidence, without implying a shared voter. Six-act chapters remain pending. Playback remains a manual question/clue/answer cursor with basic local recovery. These gaps are presentation and composition gaps, not evidence of calculation failure.

The multi-track presentation correction uses artwork cards for divisive ties, close ranking neighbors, and the three-star identity game. The host exposes each identity track in a separate action before the member name appears. Shared-love questions name the pair and hide the answer track until reveal. These are display and wording changes over the authorized result; scoring, tie caps, and ballot rules are unchanged.

The repeated-story fallback now gives star-voter groups an explicit person-identification question above the track clues. A ranking-shift group hides track identities until answer, then shows the common change in rank once and explains that dry and strengthened use the same votes with different Super Like weighting. Each artwork card carries the track identity once; it does not repeat title strings from the underlying insight answer.

## Proposed vertical slice for review

1. **Statistic:** one `no_stars_all` track scene with a large `LIKE / rated` metric, explicit `rated / frozen members` coverage, track card, and answer hidden until a host action. Use the existing thresholds and synthetic incomplete ballots.
2. **Game:** one `identity_three` Guess the DJ round with three ordered Super Liked track cards, each exposed by a host action, a held verbal-guess beat, and a final explicit answer beat. Verify the chosen triple identifies exactly one member; omit a round if no valid triple exists.
3. **Ranking:** one tied strengthened-rank scene with the shared competition rank and score once, separately associated track cards, and paging when a tie exceeds the TV-safe card count. The page count and every tied track remain visible; no tie breaker is invented.
4. **Playback:** one typed manifest and deterministic controller shared by these scenes. A keyboard advance completes motion or advances one held beat; back, replay, skip scene, jump chapter, pause/resume and fullscreen use the same state. No network sync or audio in the slice.

The initial visual treatment proposed for this slice retains the existing near-black stage, lime accent, Barlow Condensed titles and DM Sans detail text. Use CSS transitions already in the app, short non-flashing entrances, and `prefers-reduced-motion` to show the final visual state immediately. Proposed motion sample: on a statistic scene, the track card enters first (roughly 250 ms), then the metric grows/fades into place (roughly 350 ms), then the host-held question remains static until advance. No auto reveal of an answer. The exact timings are calibration values for review, not product rules. The [FEATURE-004 concept](https://github.com/BarAshual/hardstyle-rankings/blob/473f7f557f64547e39aa76d25a0df1253c8f86da/docs/reveal-v2-media/concepts/FEATURE-004-concept.png), [scene concept](https://github.com/BarAshual/hardstyle-rankings/blob/473f7f557f64547e39aa76d25a0df1253c8f86da/docs/reveal-v2-media/concepts/SCENE-011-concept.png), and [host concept](https://github.com/BarAshual/hardstyle-rankings/blob/473f7f557f64547e39aa76d25a0df1253c8f86da/docs/reveal-v2-media/concepts/PLAY-013-concept.png) are wireframes only.

## Proposed contracts

The presentation adapter should map each authorized `RevealResult` into a discriminated `Scene` union. Every scene has a stable ID, chapter ID, family, source insight/rank references, structured tracks/members/metrics, and ordered beats. Beats explicitly distinguish timed non-answer motion from host-held clues, questions and answers. The controller stores only manifest version, scene ID, beat ID and paused/held state under account/season/mode/result signature. It never persists choices, answer text, raw ballots or a result DTO. Recomputing a different manifest invalidates stale progress safely.

Artwork is optional in the track view model. The authorized result's eligible IDs scope a separate read-only catalog artwork query; failed reads or image loads use an accessible local fallback. The existing `reveal-v1` RPC and pure calculation remain unchanged. Any later RPC field or DTO version change needs a separate contract review and synthetic authorization tests.

## Proposed show arc

| Act | Content | Host control |
| --- | --- | --- |
| Opening | Season title and ground rules | Start/skip |
| Year in Numbers | Actual ratings and supported statistics | Timed entrance, held answer |
| Group DNA | Similarity, differences and games when eligible | Held clues and verbal guesses |
| Artists | Existing artist-affinity stories only until an artist-award formula is approved | Manual advance |
| Track Countdown | Strengthened top 30 including every boundary tie; increasingly focused cards near the top | Skip/replay/jump |
| Finale | All rank-1 co-winners; optional dry-method comparison after podium; authorized full/personal handoff | Held reveal |

The owner accepted this six-act order on 13 December. The current top-30 scope remains the approved show-ranking boundary. Artist aggregation awards beyond existing affinity insights are undefined. No runtime cap, automatic deduplication, or suppression of eligible repeated stories is proposed. A host may shorten the show using controls.

## Issue sequence and verification

1. #19 baseline matrix; #6 and #9 track context. These are underway/implemented locally and recorded in [the QA matrix](reveal-v2-qa-matrix.md).
2. #5 owner review, then #15 typed scene/visual slice.
3. #16 composition and #17 playback share one manifest/beat contract; verify sparse and large fixtures, stable IDs, timers, key repeats, input focus, tab visibility and recovery.
4. #8, #10, #11 and #12 migrate existing statistic, split, counterfactual and score-gap stories with verified structured associations. #7 and #18 provide tied cards and finale without changing ranks.
5. #14 defines eligibility and ambiguity rules for the five games; #13 implements progressive Guess the DJ. Unexpected Taste stays unimplemented until a defensible baseline is approved.
6. #19 integration: local synthetic security tests, 16:9/narrow/reduced-motion checks, slow or missing assets, clicker hardware where available, and a private read-only human-pilot review if separately authorized. Report pass/fail/not-tested, not screenshot-based score claims.

## Decisions requested before broad implementation

1. Six-act order accepted in chat on 13 December. The already approved strengthened top 30 remains the initial countdown scope. All tied boundary entries and all rank-1 co-winners remain included.
2. Dark/lime visual identity accepted in chat on 13 December. Exact motion timing and audio remain open; audio is omitted pending rights and a separate decision.
3. Approve the typed scene/beat/manifest approach and local progress scope described above. Clicker mappings, default timing and hidden-tab resume behavior can be calibrated with the first slice.
4. Resolved in chat on 13 December: use existing catalog artwork in Reveal now, with fallback. The client reads it after the guarded result RPC succeeds; no new RPC field is needed for the first slice. This does not affect scoring.
5. The Loyal Fan, The Rebel, Musical Twins and Unexpected Taste need separate game-specific eligibility and ambiguity rules before new calculations. Existing insight categories may be displayed, but their labels should not imply an unapproved formula.

Owner review of this package is required by #5 before broad implementation. Approval of the first four decisions permits the vertical slice; game rules remain separate review items. No production or Preview deployment follows automatically.

## Local typed playback foundation (16 December 2026; pending owner review)

`src/domain/reveal-playback.ts` now adapts the existing deterministic `RevealMoment` order into stable scene IDs, chapter labels, structured scene payloads, and ordered beats. The representative payloads are ranking/tie, `no_stars_all` statistic, and `identity_three` game; other established insights remain structured by source IDs, track IDs, and member IDs while their legacy copy continues to render. Invalid source references are omitted from the presentation manifest. This adapter does not call the result RPC, change scoring, or change insight eligibility.

One pure reducer handles timed entrances, held questions/clues/answers, tied-rank and evidence pages, backward movement, replay, skip, pause/resume, and chapter jump. An entrance may advance automatically after 450 ms; a host advance during its motion completes that entrance and requires another advance to move on. No timer advances a held answer. Leaving the tab pauses playback. Local recovery stores only scene ID, beat ID, paused/motion state under account, season, mode, result signature, and `show-v7`, and resumes paused. The show surface adds fullscreen, hideable controls, and clicker-compatible Arrow/Page/Space/Enter navigation. Repeated keydown events and rapid identical keys are ignored; editable targets retain their native keyboard behavior.

Chapter labels follow the existing composer order: after the first rank the show is in Countdown, and rank 1 begins Finale. This does **not** implement the full accepted six-act composition. Opening, Year in Numbers, Group DNA, and Artists still require a deliberate composer migration without spoiling top-30 tracks. Other insight layouts also still use legacy presentation copy. No deployed Preview or physical clicker validation is implied by this local foundation.
