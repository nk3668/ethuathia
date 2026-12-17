---
id: ETH-248
title: The Underfold long-run close-out - full measurements and cap fixes
type: chore
status: in-progress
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
- [ ] Full measurements at party 1 and 4 with `npm run sim -- --dungeon`: turns per floor and per run, whole-run limits and the auto-restart timer, return-trip wipe share against the 15 to 25% target, level by floor, Renown, Trophies and gold per wall-clock hour next to the Old Delve's, harness speed at the large floor sizes, and headless run time for time-away (ETH-128).
- [ ] Cap and surge fixes where a run cannot finish (area-scaled cap, per-dungeon `surge`, scaled stuck threshold if false stuck reports appear); anything that changes difficulty is left for ETH-166.
- [ ] Trim the deepest floor sizes if the report says so (Decision 1: for example 112x56 to 100x50).
- [ ] T0 identity check of the Old Delve; smoke runs at party 1 and 4 on the finished dungeon; report recorded in the Log.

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

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-15: Replanned to M5.5 Wave 7 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 9, was Wave 7 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 9 (branch `eth-248-underfold-long-runs` from `m55-wave-9`), alongside ETH-294 and ETH-329 (Nate: three builders at once). The final measurements and cap judgements wait for ETH-329's step budget to merge, so healthy long seeds don't read as caps.
- 2026-12-17: Phase 1 (diagnosis and spec): wrote the Spec and Questions with pre-329 measurements (20 seeds, party 1 and 4, both dungeons). No run hit the 25,000-step budget; Underfold party 1 won 16 of 20, party 4 won 20 of 20. Final numbers wait for ETH-329.
- 2026-12-17: Nate answered the four spec questions (see Decisions): order B, wall time per run as the time-away stand-in, scale the stuck threshold only if reports prove false, no floor trim. "Stuck events by floor size" dropped (ETH-330 breaks stuck events down by rule, floor and stratum; the stuck judgement should read that).
- 2026-12-17: Answered the 3,609-turn floor: pre-329 Underfold party 1 seed 10, floor 16 (a 108x54 flooded vast floor, explored 98.5%), a descent floor and not the return trip. Its area cap is 2,800 (1000 x 5,832 / 2,048, rounded to 100) and no stance `floorCapPercent` applies (Steady). The cap is a soft rule (`cond.floor_overstayed` sits below flee, chase and errand rules); the hard net (ETH-322) latches only after 1.5x the budget plus 150 idle turns, and it did latch once, on turn 12,765 on floor 16 (`floorNet` down 1). So 3,609 is 1.29x the cap: neither a counter mistake nor a stance factor, and not a cap failure. Seed 10 also fired stuck 6 times. For the final run: seed 10, floor 16.
- 2026-12-17: Harness part built (local commit): `SeedResult.floors[]` gains optional `level` and `floorType`; new `tools/headless/longRun.ts` prints gold per hour, level by floor and the longest floor; `tools/sim.ts` adds wall time per run to its "Ran in" line. Tests in `test/tools/longRun.test.ts`.
