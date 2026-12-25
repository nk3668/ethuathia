---
id: ETH-421
title: Stop Guard the front stepping back and forth behind an ally in a corridor
type: bug
status: done
priority: P2
milestone: M5.7
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-25
---

## Summary
In a one-tile corridor, the rear of two front-liners steps up to take the foe before the ally ahead does, can't get past, steps back, and repeats until stuck detection drops the rule.

## Why
The rear fighter wastes its turns during a fight, and the player sees it dance in place. It isn't tied to route forks: runs on the usual route have `act.guard_front` stuck events too.

## Acceptance criteria
- [x] A front-liner that can't get past an ally holds its place or does something useful instead of stepping back and forth.
- [x] The trace gives the reason.
- [x] Guard the front works as before where there is room to pass.
- [x] A fixed-seed test with two front-liners in a one-tile corridor fails without the fix.
- [x] Stuck events over 20 seeds are compared before and after in both dungeons. No run goes over 20 seeds.

## Spec (approved by Nate, 2026-12-25)

### Outline
- **Changes:** what a Tank (or Bulwark) does when an ally is in its way to the foe.
- **Main parts:** walk around the ally if there is a short way. If not, hold behind them. If the ally is hurt and trying to run, swap places and take the front.
- **The player sees:** Tanks that join the fight or wait behind it, instead of dancing. The trace gives the reason.
- **Out of scope:** other roles, casters as the nearest foe (Rush the caster handles those), formations, and balance.

### Cause
Reproduced on `main` at e436c120, at the turns in the Notes.
1. `act.guard_front` steps up behind the ally, then can't pass, so it does nothing.
2. The baseline falls through to `act.explore` (or picking up, regrouping or leaving), which walks away.
3. There is room to step up again, and it repeats.

There is a second form. A foe that strikes and steps back is next to the ally only every other turn. Between blows the ally doesn't count as fighting, so the Tank wanders off.

### The fix
1. **Way around.** `act.guard_front` plans a route that crosses no party member, and takes it if it costs at most 8 more than the direct one. The foe must stay in view from every tile of it, and the walk is finished even if a wall hides the ally (added in review, 2026-12-25).
2. **Hold.** With no such route and an ally in the way, the Tank waits behind them. This is a new extra baseline rule, evaluated just before `act.hold_position`. Fleeing, healing, leaving a harmful zone, abilities and shooting all still come first. It only applies to an adventurer whose own rules include `act.guard_front`.
3. **Darting foes.** The hold lasts while the ally is within 2 tiles of the foe, so it covers the second form. It does not apply when the nearest foe is a `support` monster, which hangs back (added in review, approved by Nate, 2026-12-25).
4. **Swap in.** If the ally in the way is fleeing, the Tank trades places with them. Without this the Tank plugs the corridor, and the hurt ally has nowhere to run.

The rule is indexed after the existing extra rules, so no saved index moves. No `STATE_VERSION` bump. Stuck detection still limits a hold with nobody fighting ahead.

### What it says (trace)
- "no room to pass Brannoc: holding behind"
- "taking Brannoc's place at the front"
- The help text of Guard the front, Tank and Bulwark mentions it.

### Prototype, 20 seeds each, party of 4 Vanguards
| | Guard flips, Old Delve | Deaths, Old Delve | Guard flips, Underfold | Mean depth, Underfold |
|---|---|---|---|---|
| Now | 2736 | 6 | 2171 | 9.00 |
| Way around only | 2830 | 1 | 2561 | 9.70 |
| Way around and hold | 1555 | 12 | 1299 | 8.95 |
| ...and step aside for a hurt ally | 1618 | 11 | 1361 | 9.05 |
| **...and swap in for a hurt ally** | **1559** | **7** | **1523** | **10.00** |

- A flip is any return to a rule after one decision on another, so many are ordinary play. It won't reach 0.
- Every Underfold run wipes with or without the change, so depth is the measure there.
- 20 seeds are few. Small differences in deaths or depth may be chance.
- Four Vanguards is the worst case. A mixed party has fewer Tanks and should change less.

### Tests
- Two front-liners in a one-tile corridor: the rear one holds, never steps back and forth, and the test fails without the fix. The same with a foe that strikes and steps back.
- With a short way around, the Tank takes it and doesn't turn back halfway. With only a long one, it holds.
- A fleeing ally in the way: the swap happens once, and the two don't trade back. A rooted ally can't swap, so the Tank holds.
- A Healer or shooter in the way: no swap loop (the reason for today's behavior).
- A holding Tank still flees, heals, leaves a harmful zone and uses control. Nothing changes for other roles or a lone Tank.

### Gates
- `npm run check`.
- T0 over 20 seeds in both dungeons. A lone adventurer should be identical. A party with Tanks won't be: report deaths, depth and stuck events by rule, for four Vanguards and for one mixed party.
- Peer review: **High** (AI rules).

## Notes
- To see it: `npm run sim -- --from 8 --seeds 1 --dungeon underfold --forks stratum.ash_kilns:stratum.rime_larders --fork-route alternate --preset progressed --party 4`, on the ETH-415 branch. Turns 3555–3570 on floor 8 (`d8b`), against a Hanging side. Seed 5 has it against a Basalt giant. ETH-298 replaces `--fork-route` with `--route-preference`.
- Peer review: High (AI rules).

## Log
- 2026-12-24: Found by the ETH-415 builder and filed at Nate's request, in this milestone. Not yet reproduced outside that build.
- 2026-12-25: Claimed by Claude for M5.7 wave 5 (with ETH-420), wave branch `m57-wave-5`. Reproduced on `main`, a second form found, fixes prototyped and measured, spec drafted. Waiting for Nate.
- 2026-12-25: Nate approved the spec, and chose swapping places with a hurt ally over stepping aside or holding. Branch `eth-421-guard-front-loop` off `m57-wave-5`, worktree `.claude/worktrees/eth-421`.
- 2026-12-25: Built in 7ab6186f. Review found Tanks queuing behind a thurifer that nobody was fighting (54 Underfold stuck events). 1811da96 stops the hold for a `support` foe (29). This goes beyond the approved spec and was flagged to Nate.
- 2026-12-25: PR #415 into `m57-wave-5`. Typecheck, lint and 5,695 tests pass at 1811da96. Over 20 seeds, a lone adventurer is identical in both dungeons. Four Vanguards: Old Delve deaths 6 to 4, stuck events 16 to 7; Underfold deaths 80 to 80, depth 9.00 to 10.50, stuck events 21 to 29 in runs 27% longer, isolated deaths 6 to 16 (nobody was holding behind the front in the last 20 decisions before any of them). Mixed party: deaths 5 to 3 and 71 to 67.
- 2026-12-25: Self-review of the full diff: the support finding above, now fixed, and no others. Independent review is still to come (High).
- 2026-12-25: Nate approved leaving `support` foes out of the hold. The swapping seen here is ETH-374.
- 2026-12-25: Codex reviewed 1811da96 and asked for changes: the Tank gave up a way round when a wall hid the ally, then stood still or walked an eight-step circle that stuck detection doesn't see. Reproduced and fixed in a99fef2f. The same circling on lanes that lose sight of the foe is fixed by holding instead.
- 2026-12-25: Typecheck, lint and 5,699 tests pass at a99fef2f, and 5,720 merged with `m57-wave-5`. Over 20 seeds, four Vanguards: Old Delve deaths 6 to 8 and stuck events 16 to 2; Underfold deaths 80 to 80, depth 9.00 to 9.50, stuck events 21 to 12. Mixed party: deaths 5 to 3 and 71 to 69, stuck events 0 to 0 and 19 to 8. Replied on PR #415; the new head needs a second Codex look or Nate's waiver.
- 2026-12-25: Known gap: with a caster in range, Rush the caster takes the turn before `act.hold_front`, so a Tank behind a fleeing ally doesn't trade places. It shows in Old Delve seed 2 with four Vanguards (floor 8, turns 1922 to 1949), a wipe. Reported to Nate.
- 2026-12-25: Nate approved the merge without a second Codex look at the fix (a99fef2f), which is recorded as a waiver of that re-review. PR #415 merged into `m57-wave-5` as 158d3a47. The swap gap is ETH-426.
