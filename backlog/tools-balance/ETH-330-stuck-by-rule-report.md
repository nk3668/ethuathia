---
id: ETH-330
title: Break the harness's stuck events down by rule, floor and stratum
type: feature
status: done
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
- [x] A flag prints stuck events grouped by rule id and action (e.g. `act.leave_zone`, `act.flee`), by floor and by stratum, with the seeds behind each row.
- [x] `--compare` shows base vs new per row.
- [x] It counts only `stuck` events (not `zoneTolerated` or other notices); the flag is documented in `docs/DIFFICULTY_PHILOSOPHY.md` §9 and the harness help.
- [x] A tools test covers the grouping; T0 identity (report-only change).

## Notes
- The `stuck` event already carries `rule`, `action`, `floor` and `pos`.
- Could also show futile-flee give-ups and ETH-323's chase give-ups as their own rows.
- Wanted before ETH-166.

## Spec

**Player-visible behavior:** none. Harness only (`tools/`); the sim, saves and content are untouched. Save impact: none.

**Flag:** `--stuck-by-rule`. After the normal report it prints a "Stuck events by rule" block. Without the flag nothing is recorded or printed, so the report, the `--json` file and every state hash are byte-identical (T0 identity).

**What is counted:** only `type === 'stuck'` events. `zoneTolerated`, `zoneHoldEnded` and `floorBudgetSpent` are not stuck events; they appear only in a separate "Notices (not stuck)" table under the same flag, so nobody adds them into the stuck total. Futile-flee give-ups are `stuck` events (action `act.flee`, `detail` starting "Ran from") and are split out as their own row label `act.flee (futile)` (see Question 1).

**Data (Nate's answers: Q1 A, Q2 A, Q3 A, Q4 A after correction):** with the flag only, `runSeed` appends one record per event to a new optional `SeedResult.stuckEvents?: StuckRecord[]`: `{ kind: 'stuck' | 'futileFlee' | 'zoneTolerated' | 'zoneHoldEnded' | 'floorBudget', rule, action, depth, stratum, width, height, floorType }`. `rule` is a label: baseline rules resolve through `BASELINE_RULES[index].condition.id` (for example `baseline#9 cond.cycle_blocked`); own, player and status rules read `own#3 (option-id)`. Floor size comes from `snapshot({ floor })` (cached per floor id), the stratum from `snapshot.domains.floors.strata[depth]`, the floor type from the stratum def (or `--floor-type`). No new sim events.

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

**--compare (Q2 A):** each row prints `base -> new (delta)` for events and runs; a row on one side only shows 0 on the other. The base's rows come from running the base ref with `--stuck-by-rule --json`, so the base must carry the flag (checked with `flagSupported`, as for the tactics flags). The flag is report-only, so it stays out of `ReportArgs` (equal args are required to compare) and is forwarded to the base through a separate argument of `runRef`. With `--baseline FILE` the rows come from that file's `stuckEvents`; a file without them gets the new-side table and the note "baseline has no per-rule data". A base ref that predates the flag: see Question 2.

**Edge cases:** no stuck events prints "no stuck events" (no empty tables); `--tactics-sweep` and `--party-sweep` already reject `--compare` and get a clear error when the flag is given; `--jobs` workers return `stuckEvents` inside `SeedResult` (already cloned across threads); stalled and cap runs still contribute their events; hand-built floors (floorText) show stratum `-`.

**Affected files:** new `tools/headless/stuckReport.ts` (record type, grouping, `formatStuckReport`, `formatStuckComparison`); small hooks in `tools/headless/runner.ts` (record on the stuck and notice events), `config.ts` and `runOptions.ts` (the option), `args.ts` (flag and USAGE text), `tools/sim.ts` (print), `tools/compare.ts` and `compareFlags.ts` (forward the flag, compare tables), `docs/DIFFICULTY_PHILOSOPHY.md` §9 (flag and how to read it). ETH-329 is merged in first (it edits args.ts, runner.ts, config.ts, runOptions.ts, compare.ts and sim.ts); the hooks are a few lines each, so conflicts should be trivial. ETH-248's `longRun.ts` is independent.

**Tests (`test/tools/stuckReport.test.ts`):** grouping from hand-built `StuckRecord`s (rule x action, floor, stratum, size, futile split, seed truncation, notices kept out of the stuck total); compare rows with one-sided rows; one real `runSeed` with the option on, asserting `stuckEvents.length === stuck.count + futile`-free count of kind `stuck`; and an identity test that a result without the option has no `stuckEvents` key and an unchanged hash. T0: `--seeds 20 --compare origin/main` expects 0 hash diffs; smoke `--stuck-by-rule` on 3 Underfold seeds.

## Decisions (Nate, 2026-12-17)

1. Futile-flee has its own row (split by detail text); notices go in a separate table outside the stuck total.
2. A base that predates the flag prints the new rows with the note that it has no per-rule data.
3. Floor size: exact WxH plus floor type.
4. Records go in `SeedResult.stuckEvents` and `--json` ONLY with `--stuck-by-rule` (A). Nate first answered "always" (B), then corrected it the same day: without the flag the JSON, text report and hashes stay exactly as today.

## Log
- 2026-12-16: Created from the ETH-323 builder's off-story note (Nate: file it for M5.5).
- 2026-12-16: Placed in M5.5 Wave 9 lane C beside ETH-248 and ETH-294; ETH-166 depends on it (Nate). Peer-review priority: Low (harness-only).
- 2026-12-17: Started in Wave 9 (branch `eth-330-stuck-by-rule` from `m55-wave-9`) when ETH-294's lane freed. It merges ETH-329 in before building, since both edit the harness. ETH-248 handed over its "stuck events by floor size" column: include floor size (and floor type) as a breakdown.
- 2026-12-17: Phase 1 spec and 4 questions written by the builder; no code yet. Planned additively in a new `tools/headless/stuckReport.ts`, fitted to the ETH-329 diff.
- 2026-12-17: Nate answered Q1 A, Q2 A, Q3 A; Q4 first B (always record), corrected to A (only with the flag). Phase 2 built: `tools/headless/stuckReport.ts`, flag in args/runOptions/runner/sim/compare (the base ref gets the flag only when it knows it), `test/tools/stuckReport.test.ts`, DIFFICULTY_PHILOSOPHY §9 and usage text.
- 2026-12-17: Merged origin/m55-wave-9 (9a800c0, ETH-329): one conflict in runner.ts, kept both hooks. `npm run check` green (3705 tests). T0 on the Old Delve, 20 seeds vs 9a800c0: all 20 hashes identical, no stuck tables in the default output. Underfold smoke, seeds 1-3 with the flag: 8 stuck events in 3 runs, 18 zoneTolerated notices.
- 2026-12-17: Review fixes: sweeps refuse the flag, rule rows keyed by condition+action (index left out), neutral missing-data note, FUTILE_FLEE_DETAIL exported from the sim, real-run test (depth 3, party 2, seed 5) asserts stuck.count > 0. check green (soak timeout rerun alone passes), T0 vs 9a800c0 20/20 identical, Underfold smoke rerun.
- 2026-12-17: Orchestrator verification on 0218b46: npm run check green apart from the soak load timeout (passes alone, 4/4); T0 on the Old Delve, 20 seeds vs 9a800c0, all state hashes identical; --party-sweep --stuck-by-rule exits 2 with a clear error. Fresh-context Claude review: no identity or determinism problems; one spec gap (sweeps ignored the flag) and four minors, all fixed in 0218b46 (also touches src/sim/combat/futileFlee.ts to export FUTILE_FLEE_DETAIL; no behavior change). Done. PR into m55-wave-9; peer-review priority Low (harness-only), merged on Nate's Wave 9 standing go-ahead.
