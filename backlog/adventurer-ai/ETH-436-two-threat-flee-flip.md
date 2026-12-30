---
id: ETH-436
title: "Stop a fleeing adventurer switching between two threats"
type: bug
status: done
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: []
assignee: codex
created: 2026-12-26
updated: 2026-12-30
---

## Summary
A hurt adventurer can step back and forth between two foes, fleeing first one and then the other, for about ten turns.

## Why
It wastes turns and looks like a mistake to the player. It sorts itself out, so it is a small problem.

## Acceptance criteria
- [x] The case below no longer steps back and forth, and a fixed-seed test on a hand-built map fails without the fix.
- [x] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- Seen in the Underfold, seed 8, solo, spore beds on, about turns 1147 to 1157, Warren floor 3.
- Spore beds only expose it: with their path cost at 2, 3 or 4 it happens, at 1 it does not. The flaw is in the flight between two threats.
- Related, but not the same: ETH-425 (giving up on one pursuer) and ETH-373 (a stale floor).
- Peer review: High (AI rules).

## Log
- 2026-12-26: Found by the ETH-325 build and review.
- 2026-12-28: Planned for M6.1 wave 4, Codex's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Codex started the wave 4 fix and seed 8 replay.
- 2026-12-29: Opened [PR #489](https://github.com/nk3668/ethuathia/pull/489) from eth-436 (.claude/worktrees/eth-436) into m61-wave-4 alongside ETH-335 and ETH-388. Scope and evidence checked on 577a1087. No findings or open threads.
- 2026-12-29: Kept fresh sightings on the escape map when another foe appears. The fixed-seed hall test failed on the base. Underfold seed 8 moved east without reversing on turns 1147-1157. Edge checked Flee help and corridor behavior with a clean console.
- 2026-12-29: Solo seeds 1-20, 16aeb92d to 6d05e5b0. Old Delve stuck events 5 to 4, deaths 16 to 15, mean depth 9.15 to 9.35. Underfold stuck events 2 to 0, deaths 20 to 20, mean depth 3.95 to 3.60. Changed hashes 15 and 8 respectively for this always-on fix. Only the reporting test fixture changed after that comparison. npm run check passed on 577a1087 (6,720 tests). High priority for AI rules, peer review on the wave PR as Nate confirmed. Extended runs remain on hold.
- 2026-12-30: PR #492 review fix (Antigravity / Gemini): `ACT_FLEE` now ignores remembered threat marks whose `pos` is currently in the actor's own FOV (`cachedFovSet`), so visibly-empty stale marks (including the actor's own tile) cannot block flight or steer toward a live visible threat. Added regression tests for visibly-empty marks, standing on an old mark, and active side-escape fleeing with the `, avoiding ... last seen nearby` trace text; synced `ACT_FLEE` and `GAME-DESIGN.md` wording. `npm run check` passed (493 files, 6,736 tests). 20 solo seeds vs `90dead9c`: Old Delve stuck events 5 to 4, wins 4 to 5, deaths 16 to 15, mean depth 9.15 to 9.40 (16/20 hashes changed); Underfold runs with stuck 2 to 1, stuck events 2 to 4 (all on seed 8, which now reaches floor 13 / 13,332 turns: 3 `cond.cycle_blocked act.rest`, 1 `cond.fleeing act.flee`), deaths 20 to 20, mean depth 3.95 to 4.15, max depth 9 to 13 (9/20 hashes changed). Extended runs remain on hold.
- 2026-12-30: Claude's recheck of 107cc2f4 found two problems. With no enemy in sight, a remembered mark on a visibly empty tile was still dropped, so a fleeing adventurer whose pursuer slipped round a corner held position beside the corner (on 90dead9c it runs on). The visible-tile filter now applies only while an enemy is in sight. The Flee help text also had a doubled phrase; it now says what happens with and without a threat in sight. Added a corner-map regression test that fails on 107cc2f4.
- 2026-12-30: Checks on 05fe0fa1: typecheck and lint passed, full suite passed (493 files, 6,737 tests). 20 solo seeds in both dungeons, given as 90dead9c / 107cc2f4 / 05fe0fa1. Old Delve: stuck events 5 / 4 / 4, runs with stuck 5 / 4 / 4, wins 4 / 5 / 3, deaths 16 / 15 / 17, mean depth 9.15 / 9.40 / 9.25, max depth 12 / 12 / 12 (hashes changed: 14 of 20 against 90dead9c, 11 against 107cc2f4). Underfold: stuck events 2 / 4 / 4, runs with stuck 2 / 1 / 1, wins 0 / 0 / 0, deaths 20 / 20 / 20, mean depth 3.95 / 4.15 / 4.05, max depth 9 / 13 / 13 (8 and 5 changed). Underfold seed 8 has the same hash on 05fe0fa1 as on 107cc2f4, so its 4 stuck events remain.
- 2026-12-30: Gemini reviewed 05fe0fa1; Nate reported it and approved merging [#492](https://github.com/nk3668/ethuathia/pull/492). The review is not posted on the PR.
