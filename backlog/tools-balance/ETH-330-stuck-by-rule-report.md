---
id: ETH-330
title: Break the harness's stuck events down by rule, floor and stratum
type: feature
status: in-progress
priority: P2
milestone: M5.5
epic: tools-balance
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-17
---

## Summary
The headless report counts `stuck` events and lists the seeds that triggered them, but not which rule or action stalled or where. Add a summary (e.g. `npm run sim -- --stuck-by-rule`) that breaks stuck events down by the rule and action that fired, by floor and stratum, and in `--compare` mode shows the change per row.

## Why
Every stall item in M5.5 (ETH-319, ETH-320, ETH-322, ETH-323, ETH-324, ETH-328) was diagnosed with temporary prints added to the harness and then reverted (ETH-323 builder, 2026-12-16). ETH-166 has to judge the stuck mix of both dungeons, and stuck counts swing with run paths, so it needs the breakdown to tell a real loop from noise. Design: `docs/DIFFICULTY_PHILOSOPHY.md` §9.

## Acceptance criteria
- [ ] A flag prints stuck events grouped by rule id and action (e.g. `act.leave_zone`, `act.flee`), by floor and by stratum, with the seeds behind each row.
- [ ] `--compare` shows base vs new per row.
- [ ] It counts only `stuck` events (not `zoneTolerated` or other notices); the flag is documented in `docs/DIFFICULTY_PHILOSOPHY.md` §9 and the harness help.
- [ ] A tools test covers the grouping; T0 identity (report-only change).

## Notes
- The `stuck` event already carries `rule`, `action`, `floor` and `pos`.
- Could also show futile-flee give-ups and ETH-323's chase give-ups as their own rows.
- Wanted before ETH-166.

## Spec

**Player-visible behavior:** none. Harness only (`tools/`); the sim, saves and content are untouched. Save impact: none.

**Flag:** `--stuck-by-rule`. After the normal report it prints a "Stuck events by rule" block. Without the flag nothing is recorded or printed, so the report, the `--json` file and every state hash are byte-identical (T0 identity).

**What is counted:** only `type === 'stuck'` events. `zoneTolerated`, `zoneHoldEnded` and `floorBudgetSpent` are not stuck events; they appear only in a separate "Notices (not stuck)" table under the same flag, so nobody adds them into the stuck total. Futile-flee give-ups are `stuck` events (action `act.flee`, `detail` starting "Ran from") and are split out as their own row label `act.flee (futile)` (see Question 1).

**Data:** with the flag, `runSeed` appends one record per event to a new optional `SeedResult.stuckEvents?: StuckRecord[]`: `{ kind: 'stuck' | 'futileFlee' | 'zoneTolerated' | 'zoneHoldEnded' | 'floorBudget', rule, action, depth, stratum, width, height, floorType }`. `rule` is a label: baseline rules resolve through `BASELINE_RULES[index].condition.id` (for example `baseline#9 cond.cycle_blocked`); own, player and status rules read `own#3 (option-id)`. Floor size comes from `snapshot({ floor })` (cached per floor id), the stratum from `snapshot.domains.floors.strata[depth]`, the floor type from the stratum def (or `--floor-type`). No new sim events.

**Output (example):**
```
Stuck events by rule (50 seeds, 212 events in 31 runs)
 rule / action                          events  runs  seeds
 baseline#9 cond.cycle_blocked act.rest     88    14  3, 7, 12, 14, 19 (+9 more)
 baseline#22 cond.zone_hold act.leave_zone  61     9  5, 10, 33
 act.flee (futile)                          24     6  10, 41
By floor      events  runs  runs reaching  seeds
 d14              40     8            31   ...
By stratum    events  runs  seeds
 ash-flats        52    10  ...
By floor size and type   events  runs  seeds
 112x56 flue-works           37     7  ...
Notices (not stuck): zoneTolerated 7 (4 runs), floorBudgetSpent 12 (9 runs)
```
Rows sort by events, descending. Seeds are listed ascending, the first 12 then "(+N more)". The floor table shows how many runs reached that floor, so a deep floor with few visits is not read as a hotspot.

**--compare:** each row prints `base -> new (delta)` for events and runs; a row on one side only shows 0 on the other. The base's rows come from running the base ref with `--stuck-by-rule --json`, so the base must carry the flag (checked with `flagSupported`, as for the tactics flags). The flag is report-only, so it stays out of `ReportArgs` (equal args are required to compare) and is forwarded to the base through a separate argument of `runRef`. With `--baseline FILE` the rows come from that file's `stuckEvents`; a file without them gets the new-side table and the note "baseline has no per-rule data". A base ref that predates the flag: see Question 2.

**Edge cases:** no stuck events prints "no stuck events" (no empty tables); `--tactics-sweep` and `--party-sweep` already reject `--compare` and get a clear error when the flag is given; `--jobs` workers return `stuckEvents` inside `SeedResult` (already cloned across threads); stalled and cap runs still contribute their events; hand-built floors (floorText) show stratum `-`.

**Affected files:** new `tools/headless/stuckReport.ts` (record type, grouping, `formatStuckReport`, `formatStuckComparison`); small hooks in `tools/headless/runner.ts` (record on the stuck and notice events), `config.ts` and `runOptions.ts` (the option), `args.ts` (flag and USAGE text), `tools/sim.ts` (print), `tools/compare.ts` and `compareFlags.ts` (forward the flag, compare tables), `docs/DIFFICULTY_PHILOSOPHY.md` §9 (flag and how to read it). ETH-329 is merged in first (it edits args.ts, runner.ts, config.ts, runOptions.ts, compare.ts and sim.ts); the hooks are a few lines each, so conflicts should be trivial. ETH-248's `longRun.ts` is independent.

**Tests (`test/tools/stuckReport.test.ts`):** grouping from hand-built `StuckRecord`s (rule x action, floor, stratum, size, futile split, seed truncation, notices kept out of the stuck total); compare rows with one-sided rows; one real `runSeed` with the option on, asserting `stuckEvents.length === stuck.count + futile`-free count of kind `stuck`; and an identity test that a result without the option has no `stuckEvents` key and an unchanged hash. T0: `--seeds 20 --compare origin/main` expects 0 hash diffs; smoke `--stuck-by-rule` on 3 Underfold seeds.

## Questions

1. Futile-flee and notice rows. How should they show?
   - A (recommended): futile-flee as its own row inside the stuck table (split by `detail`); notices (`zoneTolerated`, `zoneHoldEnded`, `floorBudgetSpent`) in a separate table that never adds to the stuck total.
   - B: add a `kind` field to the sim's `stuck` event so the split is not by text (touches `src/sim`, no hash change).
   - C: stuck events only; notices skipped.
2. A base ref that predates the flag (every ref until this lands). What does `--compare` do?
   - A (recommended): print the new rows with a note "base has no per-rule data"; real base-vs-new rows work once the base carries the flag, or via `--baseline` with a saved `--json`.
   - B: overlay this checkout's `tools/` onto the base worktree so the base's sim is measured with the new harness (works now, but fragile: tools import src APIs that may differ).
   - C: error out, like an unknown tactics flag.
3. Floor-size grouping.
   - A (recommended): exact `WxH` buckets with the floor type, since the dungeons have few distinct sizes.
   - B: area bands (small, medium, large, huge) with cut points chosen from the Underfold's sizes.
   - C: both, exact size under each band.
4. Where the data rides.
   - A (recommended): optional `SeedResult.stuckEvents`, written to `--json` only with the flag (full detail for `--baseline`, default reports unchanged).
   - B: always record the compact records, so any later `--json` can be re-analysed without rerunning (changes the default JSON; not byte-identical).

## Log
- 2026-12-16: Created from the ETH-323 builder's off-story note (Nate: file it for M5.5).
- 2026-12-16: Placed in M5.5 Wave 9 lane C beside ETH-248 and ETH-294; ETH-166 depends on it (Nate). Peer-review priority: Low (harness-only).
- 2026-12-17: Started in Wave 9 (branch `eth-330-stuck-by-rule` from `m55-wave-9`) when ETH-294's lane freed. It merges ETH-329 in before building, since both edit the harness. ETH-248 handed over its "stuck events by floor size" column: include floor size (and floor type) as a breakdown.
- 2026-12-17: Phase 1 spec and 4 questions written by the builder; no code yet. Planned additively in a new `tools/headless/stuckReport.ts`, fitted to the ETH-329 diff.
