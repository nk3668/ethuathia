---
id: ETH-248
title: The Underfold long-run close-out - full measurements and cap fixes
type: chore
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-253]
created: 2026-12-10
updated: 2026-12-17
---

## Summary
ETH-230's second half ("230b"): measure the finished Underfold and fix caps where a run cannot finish. It does not tune difficulty (ETH-166 does).

## Why
The relic is on the bottom floor, so a victory needs 21 to 25 floors down and back up. See the "Long runs" section of the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10).

## Acceptance criteria
- [x] Full measurements at party 1 and 4 with `npm run sim -- --dungeon`: turns per floor and per run, whole-run limits and the auto-restart timer, return-trip wipe share against the 15 to 25% target, level by floor, Renown, Trophies and gold per wall-clock hour next to the Old Delve's, harness speed at the large floor sizes, and headless run time for time-away (ETH-128).
- [x] Cap and surge fixes where a run cannot finish (area-scaled cap, per-dungeon `surge`, scaled stuck threshold if false stuck reports appear); anything that changes difficulty is left for ETH-166.
- [x] Trim the deepest floor sizes if the report says so (Decision 1: for example 112x56 to 100x50).
- [x] T0 identity check of the Old Delve; smoke runs at party 1 and 4 on the finished dungeon; report recorded in the Log.

## Notes
- Repeats the first report ETH-230 recorded on halls-only placeholders.

## Spec

Phase 1 (2026-12-17). Numbers marked **pre-329** use the 25,000-step harness budget that ETH-329 is replacing; the final report and every cap judgement are redone on `m55-wave-9` after ETH-329 merges.

### Findings from the code (no change yet)
- **Per-floor cap:** `floorTurnCap(state, floorId)` in `src/sim/floors/rules.ts` already scales `FLOOR_TURN_CAP` (1,000) by the floor type's area against 64x32 and rounds to 100 (72x36 gives 1,300, 112x56 gives 3,100). The real Underfold floor types are 72x36 caves, flooded halls, an 88x44 placeholder (Salt Catacombs, not yet built), 96x48 wide halls, 100x50 vast caves, vast flooded and 112x56 vast fortress. So the "area-scaled cap" fix from the page is already in; ETH-248 only judges it.
- **Whole-run limits:** the sim has no run-level turn cap; only the harness `--cap` (default `6000 x depth.max / 6` for a dungeon deeper than 12 floors, 25,000 for the Underfold; ETH-329 changes it). The auto-restart timer is `AUTO_RESTART_MS` = 5,000 ms (`src/ui/stores/runStore.ts`), counted from the run summary and independent of run length, so nothing needs raising per dungeon.
- **Return-trip surge:** `dungeon.underfold` reuses `OLD_DELVE_ENCOUNTERS` (window 2, template bonus 0.1, count x1.1) and no stratum sets a `surge` (`deepEncounters()` in `src/content/underfoldStrata.ts` leaves it out), so every stratum inherits the dungeon's. A per-dungeon override is a content-only change (`DungeonDef.encounters.surge`).
- **Stuck detection:** `STUCK_TURNS` = 10 decisions, `LOITER_RADIUS` 1, `WAIT_STUCK_TURNS` 50, `DROP_TURNS` 20 in `src/sim/ai/engine.ts`. They are not area-scaled.
- **Time-away:** ETH-128 is still an `idea` (M8), so there is no headless catch-up path to time. "Headless run time" is measured as the harness's wall time per run (the same step loop catch-up will use), with the machine load noted.
- **Harness gaps:** it reports end level only (no level by floor) and gold per run but not per hour. These are added to the harness (tools only, no sim change).

### Preliminary measurements (pre-329; 20 seeds, `--jobs 2`, fresh preset, baseline rules; other builders were running on the machine)
| | Underfold p1 | Underfold p4 | Old Delve p1 | Old Delve p4 |
|---|---|---|---|---|
| Outcomes | 16 win, 4 wipe | 20 win | 18 win, 2 wipe | 20 win |
| Run cap hit | 0 | 0 | 0 | 0 |
| Depth reached (mean) | 20.9 (11-25) | 22.6 (21-25) | 10.4 | 10.7 |
| Turns to bottom (mean, min-max) | 17,945 (14,807-22,013) | 14,074 (12,307-17,120) | 3,692 | 3,001 |
| Turns whole run (mean, max) | 17,648, 23,856 | 16,196, 19,563 | 4,107, 5,651 | 3,700, 4,448 |
| Turns per floor (mean, max) | 768, 3,609 | 623, 1,221 | 338, 1,033 | 280, 528 |
| Return-trip wipes (relic runs) | 0 of 16 | 0 of 20 | 0 of 18 | 0 of 20 |
| Party level at the end (mean) | 30.4 | 29.8 | 12.5 | 12.0 |
| Renown per run, per hour at 1x | 5,533, 5,678/h | 6,398, 7,201/h | 1,244, 5,472/h | 1,305, 6,374/h |
| Trophies per run, per hour | 9,781, 10,038/h | 13,098, 14,740/h | 1,326, 5,834/h | 1,752, 8,559/h |
| Gold per run (mean) | 2,059 | 2,314 | 251 | 262 |
| Stuck detection fired (runs) | 19 of 20 (1-6x) | 20 of 20 | 4 of 20 | 8 of 20 |
| Harness wall time (20 runs, 2 jobs) | about 6 min | 923 s | 61 s | 148 s |

Preliminary reading (to confirm after ETH-329):
- With the real strata the Underfold is no longer a free win: party 1 lost 4 of 20 on the way down (floors 11, 13, 15, 15; no return-trip loss). Party 4 won 20 of 20. A whole run takes about 4.3x the Old Delve's party turns.
- The slowest healthy seeds reach 22 to 24k steps. No run hit the 25,000 budget pre-329, but the margin is about 1k, so "caps" can only be judged after 329.
- Worst floor 3,609 turns at party 1 exceeds the 3,100 area cap; check which counter that is (floor turns include the return trip, or `floorCapPercent`) before calling the cap sufficient.
- Return-trip wipes are 0 of 54 relic runs against the page's 15 to 25% target: below target. Not a cap problem; difficulty is ETH-166's. Report it, do not tune it.
- Rewards: per hour the Underfold pays about 1.04x (p1) to 1.13x (p4) the Old Delve's Renown and 1.7x its Trophies, so it is barely worth more per hour than the Old Delve for 4x the length (input for ETH-141 and ETH-166).
- Stuck detection fires on nearly every Underfold run (up to 6 times at party 1). Every run still finishes, so this is a wasted-turn and log-noise question, not a blocker.

### Scope
1. **Harness additions** (`tools/headless`, output only; built in phase 2a): level by floor (mean member level on first arrival per floor), gold per hour, the longest floor with its floor type and size, and wall seconds per run (the "Ran in" line in `tools/sim.ts`). New JSON fields are optional, so `--compare` stays comparable. "Stuck events by floor size" is dropped from this item: ETH-330 breaks stuck events down by rule, floor and stratum, so the stuck-threshold judgement below reads its output (or the raw `stuck` counts and first turns) rather than a new column.
2. **Final measurements** after ETH-329 is merged into `m55-wave-9`: the matrix above (Underfold and Old Delve, party 1 and 4, 20 seeds each, in runs of at most 20 seeds). Re-check floor sizes if the Salt Catacombs land first.
3. **Cap and surge judgement**, each fix only if the data calls for it (test: can a healthy run finish):
   - *Area-scaled floor cap* is already in. Raise it only if floors end on the cap (`floor_overstayed`) before being explored on seeds that would otherwise win. Measure floors sent on early (explored share under 100% at the cap) per 100 floors: 0 means leave it.
   - *Per-dungeon surge:* the Underfold keeps the Old Delve's surge unless the climb is the part of the run that cannot finish. With 0 return-trip wipes none is expected. A change that moves wipe share is a difficulty change and goes to ETH-166.
   - *Scaled stuck threshold:* compare stuck events per 1,000 turns on the large floors against 64x32 ones. Treat reports as false only if `stuck` drops land while the party was still making progress. If so, scale `STUCK_TURNS` with floor area above 2,048 tiles (a pure function of floor size, no RNG) and keep the Old Delve at 10 so T0 holds. If every report is a true loiter, change nothing.
4. **Floor sizes (Decision 1): no trim** (Nate, 2026-12-17: he would rather find other options). If the final data shows the big floors are a problem (slow, stuck or capped), diagnose why and propose alternatives, each with its expected effect and whether it changes difficulty (ETH-166's): layout or room density, a faster return along known paths, explore pruning of low-value frontier, the per-floor cap. None is built before Nate picks one.
5. **Difficulty (left for ETH-166):** monster Danger, budgets, XP, rewards, surge strength, return-trip wipe share, and the Underfold being too easy or hard at party 1 or 4. Only changes that let a healthy run finish are in scope.
6. **Record:** the report goes in this item's Log (table, with a pre-329 vs final note). `docs/design/m55-deep.html`, "Long runs", gets a short "Measured" note with the final numbers, the cap and surge outcome and the trim decision. `docs/design/README.md` stays as is (no new page). INDEX gets the status line.

### Save impact
None expected: no `RunState` fields, no `STATE_VERSION` bump, no `SAVE_VERSION`. Sizes and surge are content; a stuck-threshold scaling would be derived from floor size in the engine. If a fix needs state, stop and ask first.

### Determinism and tests
- T0: Old Delve 20 seeds, 0 state-hash diffs against the base (`--compare`); harness additions touch output only, and any stuck scaling is keyed to area above 2,048 tiles so the Old Delve is identical.
- Tests: harness summary tests for the new columns (level by floor, gold per hour); if the cap or stuck scaling changes, rules tests with a synthetic 112x56 floor and a 64x32 floor unchanged.
- Smoke: Underfold and Old Delve at party 1 and 4 after the changes, then `npm run check`.

## Decisions (Nate, 2026-12-17)
1. Order B: harness additions now, final matrix after ETH-329 merges into `m55-wave-9`. 2. Time-away stand-in: harness wall time per run. 3. Stuck threshold: scale by floor area above 2,048 tiles only if the final data shows false reports, else report only. 4. No floor trim; find other options if big floors are a problem.

## Final long-run report (2026-12-17)

Measured with ETH-329 and ETH-294 merged: the matrix ran on a2ea906 (wave 9a800c0 plus this item's harness columns); the stuck-by-rule table and T0 ran on 841f9d4 (wave 669d09b, with ETH-330, plus the harness columns). 20 seeds each, `--jobs 2`, fresh preset, baseline rules. Replaces the pre-329 numbers in the Spec (those ran before ETH-294's exclusive gear, so exact wipe seeds moved).

| | Underfold p1 | Underfold p4 | Old Delve p1 | Old Delve p4 |
|---|---|---|---|---|
| Outcomes | 18 win, 2 wipe | 20 win | 19 win, 1 wipe | 20 win |
| Run budget hit (`--cap`, steps) | 0 (budget 25,000) | 0 | 0 (6,000) | 0 |
| Largest steps in a run | 22,865 | 18,823 | 5,630 | 4,430 |
| Turns to the bottom (runs that reached it and won; mean, min-max) | 17,663 (15,177-20,822) | 14,182 (12,124-16,607) | 3,609 | 3,040 |
| Whole-run turns (all 20 runs, wipes included; mean, max) | 18,468, 23,129 | 16,295, 19,075 | 4,126, 5,651 | 3,732, 4,448 |
| Climb out (winning runs only: whole run minus to the bottom, mean) | 2,056 | 2,113 | 647 | 692 |
| Turns per floor (mean, max) | 766, 1,840 | 628, 1,323 | 333, 756 | 284, 510 |
| Return-trip wipes (relic runs) | 0 of 18 | 0 of 20 | 0 of 19 | 0 of 20 |
| Party level at the end | 32.2 | 29.5 | 12.6 | 11.9 |
| Renown per run, per hour at 1x | 6,035, 5,931/h | 6,400, 7,159/h | 1,282, 5,611/h | 1,306, 6,323/h |
| Trophies per run, per hour | 10,865, 10,677/h | 13,076, 14,627/h | 1,364, 5,969/h | 1,736, 8,406/h |
| Gold per run, per hour | 2,178, 2,141/h | 2,331, 2,607/h | 255, 1,115/h | 261, 1,261/h |
| Stuck reports (runs with any; mean per run) | 18 of 20; 2.2 | 20 of 20; 11.7 | 4 of 20; 0.3 | 7 of 20; 0.8 |
| Harness wall time (20 runs, 2 jobs, machine shared with other builders) | 473 s | 902 s | 44 s | 96 s |

The climb row is over winners only, so it does not equal the all-runs whole-run mean minus the winners' to-the-bottom mean (18,468 - 17,663). Outcome, level, currency and stuck rows are over all 20 runs. The stuck-by-rule table below is a separate run: party 4, 10 seeds (not the 20-run matrix row).

Level by floor (Underfold, party 1, mean member level on first arrival): floor 5: 4.0, 10: 10.0, 15: 17.6, 20: 26.7, 22: 30.4, 25: 36.0 (full list in the report line). The Old Delve ends at 12 to 13.

Turns per floor by floor type (both parties, mean; tiles in brackets): `floor.caves` 72x36 (2,592) 304 to 368; `underfold_88x44` (3,872) 506 to 581; `halls_wide` 96x48 (4,608) 712 to 908; `caves_vast` 100x50 (5,000) 678 to 953; `flooded_vast` 108x54 (5,832) 879 to 1,095; `fortress_vast` 112x56 (6,272) 920 to 1,095; Old Delve halls 64x32 (2,048) 284 to 333. Floor 1 is counted in its own type (caves for the Underfold, halls for the Old Delve). That is 0.12 to 0.2 turns per tile, rising roughly 20 to 30% with floor size (72x36 caves 0.12 to 0.14, Old Delve halls 0.14 to 0.16, the vast types 0.15 to 0.2); the big floors cost a little more per tile than the small ones.

Judgements (nothing tuned; difficulty is ETH-166's):
- **Caps:** no run in the 80 hit a budget or a floor cap. The step budget (25,000) is enough for every healthy seed, with the slowest at 22,865 steps (9% headroom), so ETH-329's progress extension was never needed in this matrix but protects a slow seed. No `floorNet` latch fired in any Underfold run and the longest floor (1,840 turns) is 66% of its 2,800 cap. The area-scaled cap is sufficient; no change.
- **Pre-329 3,609-turn floor:** seed 10 floor 16 was 1.29x its cap and latched the net once; after ETH-294 shifted the RNG that seed's floor 16 takes 1,144 turns (party 1) and 737 (party 4), so it was a slow random floor, not a systematic cap problem.
- **Return trip:** 0 of 38 Underfold relic runs and 0 of 39 Old Delve runs wiped on the climb, against the page's 15 to 25% target. The Underfold climb is 2,056 to 2,113 turns (11 to 13% of a run) against 647 to 692 in the Old Delve. A per-dungeon surge change would raise lethality, which is a difficulty change, so none is made; the number goes to ETH-166.
- **Stuck:** reports rise with floor size and depth (party 4: 117 events in 10 runs; 1.5 per floor on 112x56, 1.0 on 108x54, 0.8 on 96x48, 0.2 on 88x44, 0.1 on 100x50 caves and about 0 on the small floors). By rule, 56 of 117 are `baseline cond.always act.pick_up`, 20 `act.explore`, 12 `tactic.bulwark act.guard_front`, 10 `cond.overloaded act.drop_lowest` and 5 `cond.party_scattered act.regroup`. A loiter threshold scaled by floor area would not touch these: pick-up and guard events are a party that is not moving next to an item or an ally, not a long walk that exceeded 10 decisions. They cost about 20 skipped turns each (DROP_TURNS), about 230 turns of a 16,300-turn run (1.4%), and every run finished at 100% explored. Result: **no threshold scaling**; the pick-up stalls at party 4 on big deep floors are proposed as a follow-up idea (below).
- **Floor sizes:** no trim (Nate). The data does not show a problem: no caps, no net latches and the longest floor at 66% of its cap (turns per tile rise only slightly with size). Harness speed is about 2.1 ms per step regardless of floor size on this machine; party 4 Underfold takes 902 s for 20 runs on two jobs.
- **Time-away stand-in (ETH-128):** one Underfold run takes about 47 s (party 1) to 90 s (party 4) of wall time per job on a loaded machine, 4.4 s to 9.6 s per Old Delve run. An 8-hour catch-up at 5 steps per second is 144,000 steps, or about 6 to 8 Underfold runs of step budget, and about 5 to 10 minutes of headless compute at these rates. ETH-128 should size its budget from this.
- **Rewards:** per hour the Underfold pays 1.06x (party 1) to 1.13x (party 4) the Old Delve's Renown, 1.8x (p1) to 1.7x (p4) its Trophies and 1.9x to 2.1x its gold, so it is only a little better per hour than the Old Delve for four times the length. Input for ETH-141 and ETH-166.
- **Compare note:** `--compare` against a ref from before ETH-329 refuses for the Underfold (different report args, the `capExtends` field); compare against 9a800c0 or later, or run plain reports.

T0: Old Delve 20 seeds against 669d09b: all 20 state hashes identical (the two changes in this item touch report text only).

Ideas for other items: (1) party-4 `act.pick_up` stalls (about half of all stuck events on deep big floors) are worth a look in ETH-166 or a bug item; (2) Underfold party 1 ends at level 32 against 12.6 in the Old Delve, gaining about 1.9 levels a floor, so XP per kill by Danger is the knob to look at; (3) deep floors never exceed 66% of their cap, so a per-stratum cap is not needed.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-15: Replanned to M5.5 Wave 7 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 9, was Wave 7 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 9 (branch `eth-248-underfold-long-runs` from `m55-wave-9`), alongside ETH-294 and ETH-329 (Nate: three builders at once). The final measurements and cap judgements wait for ETH-329's step budget to merge, so healthy long seeds don't read as caps.
- 2026-12-17: Phase 1 (diagnosis and spec): wrote the Spec and Questions with pre-329 measurements (20 seeds, party 1 and 4, both dungeons). No run hit the 25,000-step budget; Underfold party 1 won 16 of 20, party 4 won 20 of 20. Final numbers wait for ETH-329.
- 2026-12-17: Nate answered the four spec questions (see Decisions): order B, wall time per run as the time-away stand-in, scale the stuck threshold only if reports prove false, no floor trim. "Stuck events by floor size" dropped (ETH-330 breaks stuck events down by rule, floor and stratum; the stuck judgement should read that).
- 2026-12-17: Answered the 3,609-turn floor: pre-329 Underfold party 1 seed 10, floor 16 (a 108x54 flooded vast floor, explored 98.5%), a descent floor and not the return trip. Its area cap is 2,800 (1000 x 5,832 / 2,048, rounded to 100) and no stance `floorCapPercent` applies (Steady). The cap is a soft rule (`cond.floor_overstayed` sits below flee, chase and errand rules); the hard net (ETH-322) latches only after 1.5x the budget plus 150 idle turns, and it did latch once, on turn 12,765 on floor 16 (`floorNet` down 1). So 3,609 is 1.29x the cap: neither a counter mistake nor a stance factor, and not a cap failure. Seed 10 also fired stuck 6 times. For the final run: seed 10, floor 16.
- 2026-12-17: Harness part built (local commit): `SeedResult.floors[]` gains optional `level` and `floorType`; new `tools/headless/longRun.ts` prints gold per hour, level by floor and the longest floor; `tools/sim.ts` adds wall time per run to its "Ran in" line. Tests in `test/tools/longRun.test.ts`.
- 2026-12-17: Phase 2: merged ETH-329 and ETH-330, ran the final matrix, judged caps, surge, stuck and sizes; see "Final long-run report". No cap, surge, stuck or size change needed (0 caps, 0 net latches, linear turns per tile, 0 return-trip wipes, stuck costs about 1.4% of turns); T0 vs 669d09b identical for 20 seeds. Nate decided no trim, so none was made.
- 2026-12-17: Review fixes: turns per tile reworded (0.12 to 0.2, rising slightly with size; the no-trim call rests on the cap headroom), Old Delve wall time per run corrected to 4.4 to 9.6 s, floor 1 now records its real floor type, level by floor counts living members only, per-run-per-job time uses min(jobs, runs), table rows say which runs they cover, the stuck-by-rule run is named (party 4, 10 seeds), and a test covers the return trip leaving arrival data alone.
- 2026-12-17: Orchestrator verification on 6a84d43: npm run check green (299/299 files), T0 on the Old Delve, 20 seeds vs 669d09b, all state hashes identical. Fresh-context Claude review: nothing important in the code; two overstated report claims (turns per tile, Old Delve wall time) and five minors (floor 1 type, fallen members in level by floor, jobs > runs timing, table populations, stuck-run set) fixed in 6a84d43. No cap, surge, stuck-threshold or floor-size change was needed. Note: the matrix ran on a2ea906 (before ETH-294's exclusives); the combined wave-close smoke rechecks it on the full wave. Done. PR into m55-wave-9; peer-review priority Low (harness report columns and docs only; no sim change), merged on Nate's Wave 9 standing go-ahead.
