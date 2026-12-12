---
id: ETH-260
title: Match throw-order hints to awake targets
type: bug
status: done
assignee: codex
priority: P3
milestone: M5.4
epic: combat-items
size: S
depends_on: [ETH-246, ETH-097]
created: 2026-12-11
updated: 2026-12-12
---

## Summary
Make the pack hint reflect whether an autonomous throw order has an eligible target.

## Why
With only a sleeping monster in sight, the hint omits the wait message even though nearestThrowTarget excludes sleepers.

## Acceptance criteria
- [x] Show the hold message when the only visible in-range enemy sleeps.
- [x] When an awake enemy enters range, the hint reflects immediate eligibility even if a sleeper is closer.
- [x] Test actor-specific sight and range against the simulation decision. Preserve manual targeting while possessed.

## Notes
Compare enemyInThrowSight in src/ui/input/targetSight.ts with nearestThrowTarget in src/sim/ai/throwOrder.ts and visibleEnemies in src/sim/combat/rules.ts.

## Approved spec

- For a non-possessed adventurer's **Throw at nearest** hint, count only living, awake, hostile enemies in that adventurer's own sight and within `THROW_RANGE`. With no eligible enemy, retain the existing hold message; when an eligible awake enemy is present, omit it, even if a closer enemy sleeps. This is a snapshot-time hint; targets can change before the order executes.
- Adjust the UI's `enemyInThrowSight` predicate to exclude `asleep: true`, using the snapshot's existing visible sleep flag. Keep actor-specific FOV, current range, neutral and party exclusions. Leave the order, its execution and both manually picked throws (including possessed throws at sleepers) unchanged. No new data, save migration, RNG or simulation behavior.
- Tests: compare the hint predicate and the sim's `nearestThrowTarget` on the same fixed hand-built scenes: only sleeper, a closer sleeper plus an awake enemy, waking the sleeper, range boundary and out of range, an enemy visible to an ally but not the thrower, and no eligible target. Add a pack-level assertion that the hold text changes as snapshots change, and cover manually choosing a sleeper in possessed and ordered targeting. Preserve existing empty-target and neutral/dead behavior.

### Decision for Nate

1. How to align the hint? (a) Add the sleep exclusion to the existing snapshot predicate and test it against the simulation decision; (b) expose a precomputed eligibility flag from the simulation in snapshots; (c) change automatic targeting to include sleepers. **Recommend (a):** it fixes the discrepancy with the already visible sleep flag, keeps the existing sim behavior and avoids a snapshot contract change. Option (b) adds plumbing for a small predicate; (c) changes established sleeping behavior.

Optional thematic additions: none proposed; this is a focused correctness fix.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 3 on m54 (ETH-260). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-12: Codex claimed M5.4 Wave 3 (ETH-260) on m54-eth-260 in .claude/worktrees/m54-eth-260, targeting m54. Nate agreed to GPT-6.1 Terra for reproduction and spec drafting. Implementation awaits spec approval.
- 2026-12-12: Reproduced on unchanged code with a temporary focused Vitest test (removed afterward): a visible, in-range sleeping rat appeared as asleep in the snapshot and nearestThrowTarget returned undefined, but enemyInThrowSight returned true; the expected-false assertion failed. Proposed spec awaits Nate's approval; no implementation started.
- 2026-12-12: Nate approved the recommended UI-only fix and regression tests.
- 2026-12-12: [PR #237](https://github.com/nk3668/ethuathia/pull/237) targets m54. The pack now ignores sleepers for automatic throw hints and retains manual targeting. All 32 focused tests passed. On 3e18c53, npm run check passed outside the sandbox (3,139 tests across 264 files) after a sandbox account lookup failure. git diff --check passed. UI only, no balance runs required. Extended 200-seed runs remain on hold. Final M5.4 wave, awaiting independent review before merge and integrated regression review.
- 2026-12-12: Nate authorized Codex review and merge. Codex signed off 59305dd in PR #237 for m54. All 64 tests across eight targeted suites passed, including hint and simulation parity, manual throws and prior wave regressions. Full check passed on the same code (3,139 tests). Wave 3 is the final M5.4 wave. Next after the context reset is milestone review against main before M5.5.
