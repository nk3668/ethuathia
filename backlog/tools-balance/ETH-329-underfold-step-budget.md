---
id: ETH-329
title: Give the headless harness a step budget that fits a full Underfold run
type: chore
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
The headless harness stops every run at 25000 steps and reports it as a turn cap. A full Underfold run to the exit already takes about 23500 steps, so a slower but healthy seed reads as a cap. Give the harness a budget that fits the dungeon being run (or judge caps by game turns to the exit), so a "cap" in a report means a stalled run again.

## Why
Found in ETH-323 (2026-12-16): Underfold seed 14 flipped from a base victory to a "cap" at 24967 steps. The party was climbing out steadily, about 10 steps from the exit, with no loop and no stuck events after floor 20; base seed 14 exits at about step 23500, only ~1500 under the budget. ETH-166 balances the Underfold on these reports, so false caps would read as stalls. Design: `docs/DIFFICULTY_PHILOSOPHY.md` §9.

## Acceptance criteria
- [x] The step budget is set per dungeon (or derived from its depth), or the report separates a real stall from a run that simply ran out of steps while progressing. Old Delve reports are unchanged.
- [x] Underfold seed 14 on the ETH-323 code reads as a victory (or as "out of steps while progressing", not a cap). Seed 14 no longer caps on the Wave 9 base (a floor-15 wipe), so Underfold seed 10 on a lowered extendable budget stood in for it: a hard 20,000 reads cap, the extendable 20,000 finishes as a victory.
- [x] The harness docs (`docs/DIFFICULTY_PHILOSOPHY.md` §9 and the harness help text) say what a cap means.
- [x] T0 identity on the Old Delve (harness-only change).

## Notes
- Options: a per-dungeon budget (e.g. scaled by max depth), a higher global budget, or a progress test at the budget (floor and explored share still moving in the last N steps).
- A higher budget slows the 100- and 200-seed suites; measure the cost.
- Needed before ETH-166.

## Spec

**Diagnosis (2026-12-17, on `m55-wave-9` 8be65b2).** The budget already scales: `defaultCapFor` (`tools/headless/args.ts`, ETH-230) gives `6000 x max depth / 6`, so 25,000 for the Underfold (max 25) and 6000 for any dungeon of 12 floors or fewer. `runSeed` (`tools/headless/runner.ts`) loops `while (steps < cap)` and starts at `outcome = 'cap'`, so any run still going at the budget reads as a cap, stalled or climbing out. The report says "party turns" but the unit is harness steps (about one per game turn; seed 10 below ended at turn 20245 on a 20000 budget). Seed 14 cannot be reproduced on this base: `--dungeon underfold --seeds 1 --from 14` is now a wipe on floor 15 of 24 (turn 9610), because ETH-323 and later items moved the RNG stream. The false cap is still easy to show: Underfold seed 10 is a victory at turn 22013 (88% of the budget), and with `--cap 20000` it reads "hit the turn cap on floor 22 of 22 at 28.9% explored".

**Measured (shared machine, 4 jobs; times move with load).** Underfold seeds 1-20, default budget: 238.7 s, 16 victories, 4 wipes, 0 caps, longest victory 22,013 turns (seed 10), so headroom to 25,000 is only 12% (the ETH-323 seed had 6%). Old Delve seeds 1-20: 24.6 s, 0 caps. One Underfold seed alone: 20,000 steps in 43 s, about 2.1 ms per step. A run costs only the steps it takes, so a bigger budget costs nothing for runs that finish; only runs that reach the budget pay, at most (new - old budget) x 2.1 ms.

| Option | Extra wall-clock | Old Delve | What a "cap" means after |
|---|---|---|---|
| A. Per-dungeon budget, higher scale (`6000 x max / 4` = 37,500 Underfold) | 0 for finishers; +26 s per capped or stalled seed (a true stall burns 79 s, not 52 s). 100 seeds about 20 min at 4 jobs, 200 about 40 min, plus 26 s per cap | unchanged (6000 stays for <= 12 floors) | still "ran out of steps"; moves the line, so a slower seed eventually reads as a cap again |
| B. Higher global budget | as A for the Underfold; Old Delve stalled runs cost far more | any Old Delve seed that caps changes (T0 identity at risk) | as A |
| C. Progress test at the budget: if the party changed floor in the last N steps (N = 2500), keep going in N-step chunks up to a hard ceiling of 1.5x the budget; `cap` only when a window passes with no floor change, or at the ceiling | 0 for finishers and true stalls (they stop at the budget as now); a slow healthy run pays only what it needs, at most +12,500 steps (+26 s) | unchanged if applied only to the default budget of dungeons deeper than 12 floors (or everywhere, with 0 hash diffs on seeds 1-20 as proof) | "no floor change in the last N steps" (stalled), or "ceiling hit while still progressing" (separate wording in the flag line) |

**Recommended behavior (C on top of the existing depth scaling).**
- The base budget stays `defaultCapFor`, so the Old Delve is byte-identical. An explicit `--cap T` is a hard budget with no extension, so scripts and `--compare` keep their meaning.
- Default budget only: at the budget, if the party's current floor or `deepest` changed in the last 2500 steps, continue; re-check every 2500 steps; hard ceiling 1.5x the budget (37,500 Underfold). A run that ends first reports its real result (`done`, `early`) with no trace of the extension.
- Flag lines: stalled reads "hit the turn cap (25000 steps) on floor F of B at X% explored; no floor change in the last 2500 steps". A ceiling hit reads "out of steps while progressing (ceiling 37500 steps)". Add a new `Outcome` only if Q3 says so (`tools/compare.ts` matches `done|early|idle|cap|stalled`).
- The unit label changes from "party turns" to "steps" in usage text and flag lines. `--cap` help says the default is extended while the party keeps changing floors.
- Scope: harness only (`tools/headless/args.ts`, `runner.ts`, `config.ts`, `summary.ts`, `format.ts`; `compare.ts` only with a new outcome). No `src/` change.
- Edge cases: the return trip (floor index falls; counts as progress); a party camping on one floor (no change, stays a cap); a run ending exactly at the budget; party 4 stalemates in one corridor (stay caps); `--tactics-sweep` and `--party-sweep`, which share `runSeed`; callers passing `options.cap` directly (hard).
- Save impact: none. The harness writes no saves, the sim is untouched, no `STATE_VERSION` change and no state hash change.

**Tests.** `test/tools/headless.test.ts`: (1) a tiny budget on a short run with no floor change in the window still reads `cap`; (2) a default budget set below a known run length extends to the real result (same hash as the uncapped run); (3) an explicit cap never extends; (4) flag text for stalled vs ceiling hit; (5) `defaultCapFor` unchanged for the Old Delve. Verification: Old Delve 20 seeds `--compare 8be65b2` shows 0 diffs; Underfold seed 10 on a lowered default budget reads a victory.

**Docs.** `docs/DIFFICULTY_PHILOSOPHY.md` §9 (what a cap means, the extension rule, the unit "steps"; it says nothing about caps today) and the `--cap` and `--dungeon` lines of `USAGE` in `tools/headless/args.ts`. No Codex or in-game text.

## Questions

1. **Which fix?** (a) A only: raise the scale to `x max / 4`; simplest, but a cap can still mean a slow run. (b) C, the progress test with extension (recommended): the only option that makes "cap" mean stalled again, as the item asks, and free for finishers. (c) A and C together (37,500 is then the ceiling anyway). (d) B, a higher global budget; not recommended, it puts Old Delve T0 at risk. Recommendation: (b).
2. **Window and ceiling?** (a) N = 2500 steps, ceiling 1.5x (recommended: floors take 700-1500 steps, and the worst case is about 79 s per seed). (b) N = 1500, 1.25x: cheaper, but a long boss-floor rest (ETH-323's seed 14 spent 1571 turns on d24) could read as stalled. (c) N = 5000, 2x: safest against false caps, up to 105 s per stalled seed.
3. **Separate outcome?** (a) Keep `cap` and put the reason in the flag line (recommended: no change to `compare.ts` parsing or the table). (b) Add an outcome `slow` ("out of steps while progressing"): clearer in the table, but the table, summary counts and the `--compare` regex all learn a sixth outcome.
4. **Explicit `--cap`?** (a) Always a hard budget with no extension (recommended: you asked for that number and comparisons stay exact). (b) Extend explicit caps too: one simple rule, but `--cap 6000` sweeps would run longer than asked.

## Log
- 2026-12-16: Created from the ETH-323 seed 14 diagnosis (Nate: file it for M5.5).
- 2026-12-16: Placed in M5.5 Wave 9 lane C beside ETH-248 and ETH-294; ETH-166 depends on it (Nate). Peer-review priority: Low (harness-only).
- 2026-12-17: Started in Wave 9 (branch `eth-329-step-budget` from `m55-wave-9`), alongside ETH-248 and ETH-294. It merges first, because ETH-248's final measurements need the new budget.
- 2026-12-17: Phase 1 diagnosis and spec written (Claude): the budget already scales by depth (25,000 Underfold); seed 14 is a wipe on this base, seed 10 shows the false cap at a lowered budget; costs measured; 4 questions in the Spec. Awaiting Nate's answers before building.
- 2026-12-17: Nate answered the four questions, all recommendations: progress test with extension on top of the depth scaling; 2500-step window, 1.5x ceiling; keep the cap outcome with the reason in the flag line; an explicit --cap is a hard budget.
- 2026-12-17: Built (commit 1f2c0a4 on eth-329-step-budget). New `extendCap` and `capWindow` options, `capExtends` on SimArgs (default budget only, dungeons deeper than 12 floors), `capNote` on a capped result, flag text ("no floor change in the last 2500 steps" / "out of steps while progressing (ceiling N steps)"), "party turns" renamed "steps" in usage and report text, `--compare` leaves an extendable default `--cap` to the ref, DIFFICULTY_PHILOSOPHY.md §9 explains what a cap means. 5 new tests in test/tools/headless.test.ts. `npm run check` green (soak timed out under load, passes alone). T0 Old Delve, 20 seeds vs 8be65b2: all 20 state hashes identical (85 s, both sides). Underfold smoke, 20 seeds vs 8be65b2: all 20 hashes identical, 0 caps, 244 s on 4 jobs (base alone 239 s). Repro: Underfold seed 10 with a 20,000 default budget and extension reads a victory at step 23,607 (turn 22,013 at the bottom), where a hard 20,000 reads a cap.
- 2026-12-17: Review fixes (commit e7d3856). (1) `capExtends` is now in the report args (--json/--baseline) and `simArgv` leaves --cap out for the ref only when it is true, so an explicit `--cap 25000` is a hard budget on both sides; tests in test/tools/compare.test.ts. (2) Progress is now a new deepest floor going down, or after the turn back a new shallowest floor on the way out (new `tools/headless/progress.ts`, unit-tested with a stair-bounce sequence that reads as a stall); the §9 text says so. (3) The window the run used is stored on the result (`capWindow`) and printed. (4) ARCHITECTURE.md and the `SeedResult.steps` comment say steps. `npm run check` green (workerHost and soak timed out under load; both pass alone). T0 Old Delve, 20 seeds vs 8be65b2: state hashes and results identical (the report text differs from the base only by the "steps" label rename, so it is not byte-identical text). Underfold smoke, 20 seeds: the 20 seed rows (turns, depth, result, hash) match the base run exactly, 0 caps, 297 s on 4 jobs under heavy load. `--compare` against a ref made before this change now refuses the Underfold, because the report args differ by `capExtends`; use a post-change ref or compare the seed rows directly.
- 2026-12-17: Orchestrator verification on e7d3856: npm run check green (296/296 files), T0 on the Old Delve, 20 seeds vs 8be65b2, all state hashes identical (report text differs only by the steps label). Fresh-context Claude review: one important (an explicit --cap equal to the default extended on the ref side under --compare) and minors (stair bounce counted as progress, window text, steps wording), all fixed in e7d3856. Note: an Underfold --compare against a ref from before this change now refuses (different report args), as intended. Done. PR into m55-wave-9; peer-review priority Low (harness-only), merged on Nate's Wave 9 standing go-ahead.
