---
id: ETH-239
title: Per-monster spawn and kill counts in the sim report
type: chore
status: in-progress
priority: P2
milestone: M5
epic: tools-balance
size: S
depends_on: []
created: 2026-12-09
updated: 2026-12-09
---

## Summary
`npm run sim` reports how often each monster spawned (and was killed) across the seeds, broken down
by stratum, so a smoke run can show that new content actually appears.

## Why
The ETH-237 smoke run couldn't confirm that its five new monsters spawn: the report has no
per-monster counts, so spawning was covered only by unit tests on ecology weights. Every stratum,
unique and elite item from here on needs this check. See `CLAUDE.md` §9 (balance harness) and
`docs/DIFFICULTY_PHILOSOPHY.md` §9.

## Acceptance criteria
- [ ] The sim report has a spawn section: per monster id, the number of spawns and kills over all
      seeds, and the strata (or floors) it spawned on. Monsters with zero spawns are listed too.
- [ ] Compare mode (base vs head) shows the per-monster deltas, or at least flags monsters that went
      from zero to some spawns or back.
- [ ] Counts come from sim events or state the harness already sees; no change to sim behavior
      (T0 identity holds trivially, 20 seeds).
- [ ] Tests for the new report section. `npm run check` passes.

## Notes
- Keep the console output compact (e.g. a top-N plus the zero-spawn list), with the full table in
  the JSON output if the harness has one.

## Log
- 2026-12-09: Created from the ETH-237 review (Nate approved, to do now in Wave 4).
- 2026-12-09: Started.
