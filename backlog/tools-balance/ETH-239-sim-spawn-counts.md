---
id: ETH-239
title: Per-monster spawn and kill counts in the sim report
type: chore
status: done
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
- [x] The sim report has a spawn section: per monster id, the number of spawns and kills over all
      seeds, and the strata (or floors) it spawned on. Monsters with zero spawns are listed too.
- [x] Compare mode (base vs head) shows the per-monster deltas, or at least flags monsters that went
      from zero to some spawns or back.
- [x] Counts come from sim events or state the harness already sees; no change to sim behavior
      (T0 identity holds trivially, 20 seeds).
- [x] Tests for the new report section. `npm run check` passes.

## Notes
- Keep the console output compact (e.g. a top-N plus the zero-spawn list), with the full table in
  the JSON output if the harness has one.
- Design choices: a spawn is a monster entity first seen alive in the run, sampled every step through a new read-only `debugMonsters` (in `src/sim/host/session.ts`, like `debugDungeonDepth`), so respawn waves and summons count too. A monster that spawns and dies inside one step is caught from its `died` event and filed under stratum `?`. Kills are party kills only. Strata are the stratum ids (`-` for a dungeon without strata). Spawn counts per seed live on `SeedResult.monsters`; the full table is `spawns` in the `--json` report. Compare mode flags zero to some (`NEW`) and some to zero (`GONE`) and lists the 8 biggest other changes; against a ref from before this item it says it did not compare.
- The sim itself is unchanged: 20 seeds against `m5-wave-4` end with identical state hashes.

## Log
- 2026-12-09: Created from the ETH-237 review (Nate approved, to do now in Wave 4).
- 2026-12-09: Started.
- 2026-12-09: Done. `tools/headless/spawns.ts`, `test/tools/spawns.test.ts`. T0 identity holds (20 seeds); `npm run check` green.
