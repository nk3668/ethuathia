---
id: ETH-420
title: Stop a hurt adventurer switching between fleeing and rushing a caster
type: bug
status: done
priority: P2
milestone: M5.7
epic: adventurer-ai
size: S
depends_on: [ETH-298]
created: 2026-12-24
updated: 2026-12-25
---

## Summary
A hurt adventurer facing a caster flees one step, rushes it one step, and repeats until stuck detection drops Flee. It starts again about every 50 turns until they are back to 60% HP.

## Why
In the run it was traced in, it went on for about 300 turns. The adventurer neither gets away nor reaches the caster. It is a baseline AI loop, not tied to route forks: 20 Old Delve seeds had 18 stuck events on either route (all causes together).

## Acceptance criteria
- [x] A hurt adventurer facing a caster settles on fleeing or rushing, and doesn't switch back and forth in place.
- [x] The trace gives the reason for the one it picks.
- [x] Fleeing from a melee foe, and rushing a caster at healthy HP, work as before.
- [x] A fixed-seed test on a hand-built map fails without the fix.
- [x] Stuck events over 20 seeds are compared before and after in both dungeons. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-25)

### Outline
- **Changes:** a hurt adventurer who is cornered by a caster turns and fights it, and sticks to that.
- **Main parts:** one more way for a flight to give up, beside ETH-320's (a pursuer that is faster). It uses the same memory.
- **The player sees:** no more stepping back and forth. The log's AI tab says why the adventurer stopped running.
- **Out of scope:** which casters count as "in range" (ETH-336), casters with no MP left, the flee thresholds, the rule order, and balance.

### Cause
Reproduced on `main` at e436c120, at the turns in the Notes.
1. The adventurer runs into a dead end. `act.flee` has no step left, so `act.rush_caster` takes the turn.
2. The caster backs off one tile, as casters do. That opens a one-tile way out.
3. `act.flee` takes it, and the adventurer is cornered again.

ETH-320 doesn't catch this because it only counts pursuers that are faster. A weeping shade has the same speed as the party.

### The fix
- Each decision spent on Rush the caster during a flight counts. At the second, the casters in reach join `memory.futile` for the usual `FLEE_FUTILE_MEMORY` (400) turns. The flight ends if there is nothing else to run from; otherwise it goes on against the other threats.
- While a flight goes on, Rush the caster skips casters already given up on, and the adventurer holds still if it has nowhere to run (added 2026-12-25, approved by Nate).
- Flight then ignores those casters. The adventurer still runs from any other threat, and still drinks potions and heals.
- One rush in a flight changes nothing.
- The count is an optional field on `memory.fleeing`. No `STATE_VERSION` bump.

### What it says
- **Trace**, while it lasts: "no way to run from the weeping shade: standing to fight". ETH-320's text ("faster, and still in range after running") would be false here, so the memory records which reason applies.
- **No `stuck` event.** This is the rule working, as with `recovering` (ETH-382). A prototype that sent one raised the stuck count and hid the improvement.
- The help text of Flee and Fleeing mentions it.

### Prototype, 20 seeds each
| | Old Delve, 1 | Old Delve, 4 | Underfold, 4 |
|---|---|---|---|
| Flips between Flee and Rush | 82 → 18 | 33 → 4 | 64 → 25 |
| Deaths | 14 → 12 | 6 → 5 | 80 → 80 |
| Mean depth | 8.95 → 9.15 | 10.70 → 10.70 | 9.00 → 9.10 |

Counting only rush-then-flee pairs was tried too. It left more flips (22, 10 and 88), so it isn't used.

### Tests
- A dead end with a caster of equal speed: the flips stay under a small bound, and the test fails without the fix.
- One rush in a flight doesn't end it. A melee foe in the same dead end behaves as before.
- Another threat still starts a flight while the caster is ignored.
- Both reasons at once, save and load, revival, and the invariant for the new field. ETH-320's tests stay unchanged.

### Gates
- `npm run check`.
- T0 over 20 seeds in both dungeons. It won't be identical, because this changes the AI. Report each seed that moves, with deaths, depth and stuck events by rule.
- Peer review: **High** (AI rules).

## Notes
- To see it: Old Delve, seed 4, with the alternate stratum preferred, on the ETH-298 branch. On floor 8, turns 2595–2608, `act.flee` and `act.rush_caster` step between (52,12) and (51,12) against a weeping shade. It repeats at (24,11) during turns 2646–2946.
- Read ETH-320 (done) first: it analyzed the same flip between Flee and Rush the caster, against a fast kiter. Find out why its fix doesn't cover a weeping shade, which is not faster than the party.
- Also related: ETH-189 (done) fixed fleeing from a ranged foe and walking back, and ETH-336 is about which casters the rule recognizes.
- Peer review: High (AI rules).

## Log
- 2026-12-24: Traced by the ETH-298 builder and filed at Nate's request, in this milestone. Not yet reproduced outside that build.
- 2026-12-25: Claimed by Claude for M5.7 wave 5 (with ETH-421), wave branch `m57-wave-5`. Reproduced on `main`, fix prototyped and measured, spec drafted. Waiting for Nate.
- 2026-12-25: Nate approved the spec: stand and fight after two rushes in one flight. Branch `eth-420-flee-rush-loop` off `m57-wave-5`, worktree `.claude/worktrees/eth-420`.
- 2026-12-25: Built in 30fc2f1e, PR #414 into `m57-wave-5`. Typecheck, lint and 5,687 tests pass. Over 20 seeds in each of three setups, loops of four or more switches fell from 22 to 5 (Old Delve solo 10 to 1, Old Delve party of 4 3 to 0, Underfold party of 4 9 to 4). Deaths: 14 to 12, 6 to 5, 80 to 80. Stuck events: 18 to 11, 16 to 16, 21 to 32; the Underfold rise is not fully explained.
- 2026-12-25: Known limit: all five remaining loops are an adventurer who runs from one foe and rushes a caster it has already given up running from (Underfold seed 8, turn 6903). Closing it would mean no longer running from the other foe, which the approved spec keeps.
- 2026-12-25: Self-review of the diff at 30fc2f1e: no findings. Independent review is still to come (High).
- 2026-12-25: Codex reviewed 30fc2f1e and asked for changes: the second rush also cancelled the flight from other threats at 35% to 60% HP. Fixed in ece94292, but loops came back (8, 3 and 8, against 1, 0 and 4 at 30fc2f1e and 10, 3 and 9 before the item), because the adventurer still rushed the caster it had given up running from. This replaces the known limit above.
- 2026-12-25: Nate chose to stop that rush while a flight goes on, over keeping ece94292 as it was or ending the whole flight. Prototype over 20 seeds in each setup: loops 0, 1 and 2; deaths 13, 4 and 80; stuck events 9, 16 and 27. The new head needs another independent review.
- 2026-12-25: Built in 6df32c96, pushed to PR #414. The skip applies only while a flight is on, so a hurt adventurer still rushes the caster it stands to fight (the prototype got that wrong). Typecheck, lint and 5,698 tests pass. Over 20 seeds in each setup (Old Delve solo, Old Delve party of 4, Underfold party of 4): loops 10 to 0, 3 to 1 and 9 to 2; deaths 14 to 13, 6 to 4 and 80 to 80; stuck events 18 to 9, 16 to 16 and 21 to 26. The Underfold rise is not fully explained. Replied to Codex on the PR with per-seed evidence; waiting for its second look.
- 2026-12-25: Seen on the way, left alone: ETH-320's give-up on a faster pursuer also ends the flight from every other threat.
- 2026-12-25: Nate approved the merge without a second Codex look at the fixes (6df32c96), which is recorded as a waiver of that re-review. PR #414 merged into `m57-wave-5` as e183cdaa. Three short loops (4 or 5 switches) remain in the 60 runs, and none is the flee-one-rush-another kind.
