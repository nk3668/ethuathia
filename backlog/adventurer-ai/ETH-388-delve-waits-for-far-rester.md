---
id: ETH-388
title: Stop a Delve party waiting at the stairs for a member who rests far away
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
On Delve, when one member rests far from the stairs after giving up on a foe, the others wait at the stairs for them. The wait is dropped as stuck after 50 turns, they back off, come back and wait again.

## Why
It is most of what is left of Delve's stuck events after ETH-382. One loop on floor 11 lasted from turn 1,943 to turn 2,485.

## Acceptance criteria
- [x] A Delve party with a member resting far off goes to them, or waits without being counted as stuck.
- [x] It can't lock up if the resting member never recovers or dies.
- [x] Steady and Plunder play as before (T0).
- [x] A fixed-seed test on a hand-built map covers it.

## Spec (approved by Nate, 2026-12-29)
**Chosen (A): go back to them.** `cond.delve_ready` doesn't hold while another party member on the floor is resting to recover. Delve's own rows for the stairs then stand down, and the baseline's `act.wait_for_ally` takes over, as it does for the other stances: walk back, wait beside them, then go down together.

- **Player sees:** the log says "Wait for an ally: going back to Oren, who is resting" in place of the stairs wait and its give-ups. The Delve text gains a sentence saying so. No new screen, option or save field.
- **Bounds:** `cond.floor_overstayed` and the floor net rank above the wait, so a member who never recovers can't hold the party past the floor's turn cap. A dead member is no longer resting.
- **Reckless** has the same two rows and condition, so it gets the same behavior.
- **Tests:** a hand-built map with the rester far away and the others at the stairs; a rester who never recovers; a rester who dies; T0 for Steady and Plunder.
- **Out of scope:** the trips between loot and the stairs (ETH-389), which are most of the `act.descend` stuck events left on Delve in the Old Delve.

**Not chosen (B): wait patiently.** The others stay at the stairs, and that wait doesn't count as stuck while the missing member rests.

**Measured** (in-memory prototypes, 20 seeds, progressed preset, no bonus sections; stuck events / deaths / mean depth):

| Setup | Now | A | B |
|---|---|---|---|
| Delve, party of 3, Old Delve | 30 / 42 / 9.85 | 30 / 42 / 9.85 | 30 / 42 / 9.85 |
| Delve, party of 3, Underfold | 23 / 60 / 6.90 | 8 / 60 / 6.90 | 9 / 60 / 6.90 |
| Delve, party of 4, Old Delve | 54 / 37 / 10.45 | 54 / 38 / 10.45 | not run |
| Delve, party of 4, Underfold | 38 / 80 / 8.70 | 16 / 80 / 8.60 | not run |
| Reckless, party of 3, Old Delve | 0 / 48 / 9.65 | 0 / 48 / 9.65 | not run |
| Reckless, party of 3, Underfold | 1 / 60 / 6.00 | 1 / 60 / 6.00 | not run |

The seeds in the Notes no longer show the bug. It now shows in the Underfold: seed 3 with a party of 3, seeds 16 and 17 with a party of 4. With A no `act.gather` give-up is left in any of these runs, and the helpers didn't go back and forth.

## Notes
- To see it: `npm run sim -- --seeds 10 --preset progressed --party 3 --stance delve --bonus-sections none --stuck-by-rule`, seeds 5 and 8.
- Cause: Delve's own `act.gather` row sits above the baseline's "wait for a resting ally" row, so they never go to the resting member, and waiting at the stairs counts as stuck.


## Log
- 2026-12-23: Found while tracing ETH-382 in Wave 15. Not placed in a wave yet.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 wave 4, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-29: Started in M6.1 wave 4 with ETH-335 and ETH-436 (Codex). Branch and worktree `eth-388`, from `m61-wave-4`. The options are measured first; the spec then goes to Nate.
- 2026-12-29: Measured two options and wrote the spec. Nate chose A, for Delve and Reckless both.
- 2026-12-29: Built on bc1232c1 and opened [PR #490](https://github.com/nk3668/ethuathia/pull/490) into `m61-wave-4`. Scope and evidence checked, no findings. T0 is identical for Steady and Plunder in both dungeons, and the before/after runs match the table above.
- 2026-12-29: With ETH-436 merged in (98124e4b), typecheck passes and so do 6,725 of 6,728 tests in the full suite. The other three hit the 20 s timeout under load and pass when their files run alone. The table was measured before ETH-436 merged. High priority (AI rules): the peer review comes with the wave PR.
- 2026-12-30: Measured again on the wave branch with ETH-436 in (ab8c8252), with and without this fix, 20 seeds. Party of 4 in the Underfold: stuck events 95 to 18, deaths 80 to 80, mean depth 8.25 to 8.10. No difference in stuck events, deaths or depth in the other three Delve setups, where the bug no longer comes up in these seeds.
- 2026-12-30: Peer-reviewed by Gemini on [#492](https://github.com/nk3668/ethuathia/pull/492#issuecomment-8224261192) at 406522b2; clean. No code changes to this item since.
