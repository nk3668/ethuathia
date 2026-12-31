---
id: ETH-389
title: Stop Delve going back and forth between loot and the stairs
type: bug
status: done
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-382]
created: 2026-12-23
updated: 2026-12-30
---

## Summary
A threat in sight switches Delve off, and the baseline's looting rule walks back toward an item. Then the threat is out of sight, Delve is on again, and the adventurer turns back to the stairs.

## Why
It is the same kind of flip ETH-382 fixed for exploring. ETH-382's approved spec keeps looting ahead of heading down, so it was left alone there.

## Acceptance criteria
- [x] The adventurer picks up the item or leaves it, without turning round again and again.
- [x] Steady and Plunder play as before (T0).
- [x] A fixed-seed test on a hand-built map covers it.

## Spec (approved by Nate, 2026-12-30)
**Chosen: B, loot first, for Delve only.** Reckless keeps playing exactly as it does now.
**In short**
- **The bug:** once Delve is ready to head down, it walks past loot. A threat in sight switches the stance's stairs row off, so the baseline's looting turns back for the item. The threat goes out of sight and the stairs win again.
- **The choice:** leave the item (A), pick it up before going down (B), or finish only a walk already begun (C). All three stop the loop.
- **Recommended: B.** It makes the stance text true ("picks up loot within 4 steps"), and it had the fewest stuck events in the Old Delve with no clear rise in deaths.
- **Size:** one condition or one rule action, stance text and tests. No new option, screen or save field.

**Options**
- **A. Leave it.** While only a threat in sight holds the stance back, `act.pick_up` doesn't walk to an item, as `act.explore` already doesn't (ETH-382). An item underfoot is still taken. The Delve text is corrected.
- **B. Loot first.** `cond.delve_ready` doesn't hold while the baseline would go for a wanted item within the stance's 4 steps, unless stuck detection has dropped that walk. This also changes calm descents, which now walk past loot.
- **C. Finish what it started.** `cond.delve_ready` doesn't hold while the adventurer's last decision was walking to an item it still wants. The text stays partly wrong: a calm Delve party still walks past loot it hasn't started toward.

**Measured** on 42602cf6 (in-memory prototypes, 20 seeds, progressed preset, no bonus sections; stuck events / deaths / mean depth / items):

| Setup | Now | A | B | C |
|---|---|---|---|---|
| Delve, party of 3, Old Delve | 28 / 38 / 9.80 / 942 | 10 / 45 / 10.00 / 949 | 7 / 34 / 10.05 / 1,056 | 9 / 47 / 9.95 / 961 |
| Delve, party of 4, Old Delve | 37 / 27 / 10.40 / 1,029 | 21 / 39 / 10.25 / 969 | 5 / 30 / 10.50 / 1,182 | 39 / 30 / 10.35 / 1,060 |
| Delve, party of 3, Underfold | 9 / 60 / 6.95 / 757 | 7 / 60 / 6.60 / 707 | 9 / 60 / 7.15 / 866 | 5 / 60 / 6.70 / 718 |
| Delve, party of 4, Underfold | 16 / 80 / 7.95 / 881 | 15 / 80 / 8.20 / 880 | 31 / 80 / 8.80 / 1,162 | 12 / 80 / 7.85 / 904 |
| Reckless, party of 3, Old Delve | 0 / 47 / 9.65 / 884 | no change | 4 / 36 / 10.10 / 1,153 | 0 / 38 / 9.75 / 943 |
| Reckless, party of 3, Underfold | 0 / 60 / 6.10 / 649 | no change | 1 / 60 / 6.10 / 719 | 0 / 60 / 6.25 / 670 |

- **The loop itself** (the same adventurer giving up on the same item again within 12 turns, Delve in the Old Delve only): party of 3, now 50, A 0, B 0, C 0; party of 4, now 93, A 1, B 0, C 0.
- **Deaths are noisy** at 20 seeds. Single seeds swing by a whole party in both directions, so A's rise is a warning, not proof.
- **Stuck clusters that are not looting:** 11 of B's 31 in the Underfold are seed 14, where a wounded member explores around a threat and turns back to the stairs, the case ETH-382 kept on purpose. C's 23 in Old Delve seed 17 mostly go back and forth between a fountain and the stairs. The rest were not traced.
- **Cost of B:** more loot on every floor (Delve 12 to 32% more items) and up to 29% more turns, so it shifts balance slightly.

**Tests:** a hand-built map with a threat that comes in and out of view beside an item, for each stance changed; an item no path reaches, and one whose walk was dropped as stuck, don't hold the party; an item beyond 4 steps is left; T0 for Steady and Plunder in both dungeons.

## Notes
- To see it: `npm run sim -- --seeds 10 --preset progressed --party 3 --stance delve --bonus-sections none --stuck-by-rule`, seeds 3 and 6.
- For the spec: whether Delve finishes going for an item it has started toward, or drops it once it is ready to head down.


## Log
- 2026-12-23: Found while tracing ETH-382 in Wave 15. Not placed in a wave yet.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 wave 6, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Another case, seen in the M6.1 wave 4 check on ab8c8252: Old Delve, seed 9, party of 4, `--preset progressed --stance delve --bonus-sections none`. On floor 8 the party goes back and forth between a Mending draught and the stairs from about turn 1,065, for 32 stuck events in the run.
- 2026-12-30: Started in M6.1 wave 6 with ETH-373 (Codex). Branch and worktree `eth-389`, from `m61-wave-6`. The options are measured first; the spec then goes to Nate.
- 2026-12-30: Traced and measured three options on 42602cf6; spec drafted for Nate. The case from Old Delve seed 9 no longer gives stuck events there, though the turnarounds still happen.
- 2026-12-30: Nate approved the spec: option B, for Delve only. Reckless showed no stuck events, so it stays as it is.
- 2026-12-30: Built on 27d7f205 and opened [PR #497](https://github.com/nk3668/ethuathia/pull/497) into `m61-wave-6`. Delve is marked by a new stance setting, `lootFirst`, not a parameter on its rule rows, because the `core.tactics` invariant compares a save's rows with freshly built ones. No save migration.
- 2026-12-30: Scope and evidence checked, no findings. Typecheck, lint and 6,779 tests pass. T0 is identical for Steady, Plunder and Reckless in both dungeons, and the Delve runs match column B exactly. A staged run in the browser fetches the item and then heads for the stairs, with no console errors.
- 2026-12-30: The fountain and stairs flip also happens in the finished build (Old Delve seed 14, party of 4) and is filed as ETH-473. High priority (AI rules): the peer review comes with the wave PR.
- 2026-12-30: Gemini reviewed [PR #499](https://github.com/nk3668/ethuathia/pull/499) and found a blocker: with loot exactly 4 steps away, a baseline rule above `act.pick_up` (a fountain, for one) could lead the adventurer out of its reach, and the stairs row led it back, until it was stuck. Fixed in 681cb1c4: Delve now has its own first row, `cond.delve_ready` with `act.pick_up`, and `lootFirst` is gone. Still option B, for Delve only. The 78 to 79 save step adds the row to saved Delve runs. The new fountain test fails on the old code. Typecheck, lint and 6,790 tests pass. Steady and Reckless are identical to d437bc86 over 20 seeds in both dungeons; the Delve numbers are in the PR.
- 2026-12-30: Gemini approved the wave PR ([#499](https://github.com/nk3668/ethuathia/pull/499#issuecomment-8240639185)). Wave 6 closed.
