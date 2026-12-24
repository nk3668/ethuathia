---
id: ETH-407
title: Stop a lone survivor stepping between an item and the stairs forever
type: bug
status: done
priority: P1
milestone: M5.6
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
In one Underfold run, the last living adventurer steps back and forth between two tiles for the rest of the run: `act.pick_up` steps one way and `act.descend` the other. The floor net fires but does not break the loop. Find the cause and fix it.

## Why
The app has no step cap, so an unattended run never ends; only Retreat gets the survivor out. A run like this also skews the capstone's numbers. The baseline should never loop (`CLAUDE.md` §5.3).

## Acceptance criteria
- [x] The cause is traced and written down here, including why the floor net does not break the loop.
- [x] The seed below ends without hitting the step cap.
- [x] A fixed-seed test on a hand-built map covers it.
- [x] T0 in both dungeons: runs that never hit the loop end the same, or each difference is explained.
- [x] An item an adventurer declined while standing on it is not walked to again on that floor (from ETH-327).

## Spec (approved by Nate, 2026-12-24)
**Cause** (traced on the seed in the Notes, 2026-12-24)
- `aiPathGrid` (`src/sim/ai/navigate.ts`) makes a tile dearer when an adjacent creature stands on it, but never checks that the creature is alive. Dead party members stay on the floor, so each body adds 2. The mover itself ignores bodies.
- The survivor wants the pile at (70,16), which also holds a Mending draught. Two allies lie on (71,13) and one on (71,14). From (71,12) the pile costs 8, the most `act.pick_up` walks. One step closer, at (71,13), the second body is adjacent too and it costs 9. The pickup is out of range, `act.descend` steps back, and the pair repeats. Without the bodies it costs 4, then 3.
- **Why the floor net doesn't break it:** `cond.stuck -> act.back_off` ranks above `act.floor_net`. The net steps from (71,12) to (71,11). Back off, still running from the dropped pickup at (71,13), sees a dead-end room and runs for the corridor, so it steps back to (71,12). There it treats the body on (71,13) as a blocked tile and stops. The two alternate until the net is itself dropped as stuck, then `act.descend` takes its place, and so on.

**Changes**
1. **Bodies don't count as standing in the way.** `aiPathGrid` skips an actor with no HP left, for both the extra cost and the `'blocked'` grid. Living allies and foes cost what they did.
2. **The floor net outranks backing off.** Once the net has latched on this floor, `act.back_off` stands down, unless the dropped goal is the net itself (someone is blocking the way, which backing off is for). No rule is added and no index moves.
3. **A declined tile is remembered** (from ETH-327, folded in by Nate). When an adventurer stands on a tile where the party's memory shows an item it wants, but it wants none of the real items there, that tile goes in its own memory and `act.pick_up` stops walking to it from a distance until it leaves the floor. An item underfoot is still judged on the spot. Only such a mismatch is recorded, so a run without one plays the same. For the rest of the floor, not until the pack changes, so a pack that drops and picks up can't restart the loop. The memory is optional `AiMemory` state, recorded outside rule choice (which changes nothing), checked by the engine invariant, and absent from old saves.

**Measured with runtime patches** (no repo code changed yet)
- The looping seed: change 1 alone ends it at turn 3995 on floor 7 with 0 stuck events. Change 2 alone ends it at turn 5713 on floor 7 with 71.
- Progressed party of 4, default sections, seeds 1-20, change 1: Old Delve 0 of 20 hashes differ. Underfold 6 of 20 differ (seeds 3, 9, 10, 11, 14, 18) and stuck events go from 41 to 33.
- Change 2 alone, Underfold seeds 11-20: 0 of 10 differ. A broader form of it (never back off while the net is latched), added to change 1, moved nothing more in either dungeon.

**Out of scope**
- ETH-389 stays separate: a threat going in and out of sight, not path costs.
- A living ally who never moves could in theory tip the 8-step limit the same way. Not seen in these runs. Change 2 would get the party off the floor.

**Checks**
- Hand-built map, fixed seed: a survivor, bodies in a corridor, an item at the edge of the detour. It is picked up with no stuck event. A second test latches the net after a dropped goal and expects a straight walk to the stairs. Each must fail without its change.
- A living ally still costs extra and still blocks for `act.back_off`.
- A memory that loses what the real item shows (the ETH-319 bug, put back by the test) causes no walking back and forth and no stuck event. The declined tile survives a save, clears on a new floor, and an old save loads.
- T0 in both dungeons, 20 seeds. Change 3 alone must differ in none. Each Underfold difference is checked to start at a body.
- **Save impact:** one optional AI memory field; no version bump (as in ETH-319 and ETH-322). **Peer-review priority:** High (pathing and AI rules).

## Notes
- To see it: `npm run sim -- --from 2 --seeds 1 --dungeon underfold --preset progressed --party 4 --bonus-sections all --stuck-by-rule`. It hits the 25,000-step cap on floor 6 with 2,148 stuck events, the first on turn 3452. The survivor alternates between (71,12) and (71,13), after a pair of Soft boots; the other three lie dead beside those tiles.
- Same state hash on `main` before Wave 18. With the live section chance, or no sections, this seed plays a different run and does not loop.
- A retreat ordered at turn 5000 got the survivor out by turn 5319.
- This item absorbs ETH-327. ETH-389 is a similar flip under Delve.

## Log
- 2026-12-24: Found in ETH-296 (Wave 18). Nate wants it fixed before Wave 19.
- 2026-12-24: Claimed by Claude (branch `eth-407-dead-ally-path-cost`, worktree `../ethania-eth-407`). Cause traced; spec drafted for Nate.
- 2026-12-24: Nate approved changes 1 and 2, and had ETH-327 folded in as change 3. Claude chose "rest of the floor" for how long a tile stays declined.
- 2026-12-24: Built in 43217280, PR #396, waiting for review (High: pathing and AI rules). Looping seed ends at turn 3995 with 0 stuck events. T0, 20 seeds: Old Delve 0 differ; Underfold 6 (3, 9, 10, 11, 14, 18), each first differing next to a body; change 3 alone 0 in both.
- 2026-12-24: Self-review of 43217280: no findings to fix. Three tests hit the 20 s timeout in the full suite run beside lint and typecheck; their files pass on their own. Left for the reviewer: a declined tile also counts as nothing left when collecting a section reward (no test on a section floor).
- 2026-12-24: Nate said the review is finished and gave the go-ahead to merge #396. No review text is posted on the PR. Closed. Deferred: the 200-seed suites, until ETH-299. Next: Wave 19 (ETH-299).
