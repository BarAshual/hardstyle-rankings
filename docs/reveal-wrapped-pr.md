# PR: Implement approved Reveal and Wrapped v0.7

## Summary

- Reconcile the 30 November approved design with the historical result and privacy decisions; retain v1 history and add an explicit v2 taste/result contract.
- Freeze eligible member and track IDs at LOCKED in an additive migration; add a REVEAL-only, same-season, no-store presentation RPC without changing raw ballot or audit grants.
- Add pure scoring and the complete approved insight candidate pool, full/personal results, and a host-paced group show with synthetic rehearsal and versioned presentation progress.

## Verification

- Synthetic frontend suite, typecheck, lint and build.
- Full guarded synthetic local PostgreSQL/Data API suite on a separate disposable Supabase project.
- Reviewable requirement matrix and remaining visual/rehearsal checks: [implementation handoff](reveal-wrapped-implementation.md).

## Deployment boundary

Do not merge, deploy, apply this migration to production, or change the live season as part of this PR. Review the freeze/backfill semantics and the migration recovery plan before any separately approved rollout. No real ballots or result aggregates were queried in development.
