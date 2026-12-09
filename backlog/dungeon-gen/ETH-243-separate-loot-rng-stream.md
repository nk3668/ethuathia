---
id: ETH-243
title: Give floor loot its own RNG stream so loot-table changes stop moving monster spawns
type: chore
status: done
priority: P2
milestone: M5
epic: dungeon-gen
size: S
depends_on: []
created: 2026-12-09
updated: 2026-12-09
---

## Summary
`generateFloor` rolls floor loot on the layout RNG by default (`options.loot ?? rng`), so adding,
removing or reweighting a loot entry shifts every later draw on that stream, including monster
spawns. Split loot onto its own seeded stream (and check any other content-driven rolls that share
the layout stream) so a loot change moves only loot.

## Why
Found while merging Wave 4: ETH-054's six food entries moved the Danger 7 monster count in
`test/sim/encounters.test.ts` from 18.65 to 17.85 without touching spawning (fixed by loosening the
bound in #213). It also made the T0 identity check impossible for a loot-only item: the food PR
needed its loot weights zeroed to compare. With separate streams, loot items can pass T0 exactly and
monster-count tests stop drifting with unrelated content. See `CLAUDE.md` §9 (seeded RNG, balance
harness) and `docs/DIFFICULTY_PHILOSOPHY.md` §9.

## Acceptance criteria
- [x] Floor loot draws from a stream derived from the floor seed with its own label, never the layout
      or encounter stream. Other generation rolls that depend on content tables are audited and split
      the same way where they share a stream with spawns.
- [x] A test: adding a loot entry (a test fixture) leaves a floor's layout and spawns identical for
      fixed seeds.
- [x] Loaded saves keep working: generation of floors already in a save is unaffected (or a migration /
      note explains why not needed).
- [x] This shifts every seed once. Record the before/after harness numbers (T1, 50 seeds) so ETH-166
      starts from the new baseline, and revisit the bound loosened in #213 (`encounters.test.ts`, D7).
- [x] `npm run check` passes.

## Notes
- Do it before ETH-166 so the capstone tunes against stable streams.

## Log
- 2026-12-09: Created from the Wave 4 merge (Nate: file it in M5).
- 2026-12-09: Started and finished. Findings:
  - A run's floors already had a loot stream: `planFloor` passes `lootRngState(seed, floorId)` (`loot/<floor>`, ETH-061),
    and affixes, caches and mini-bosses already use labelled streams. The leak was only the `generateFloor` default
    (`options.loot ?? rng`), which tests and any direct caller use, so `encounters.test.ts` (D7) drifted when food
    entered the loot table. The default is now a stream derived from the layout RNG's state under the label `gen/loot`,
    taking no draws from it (`derivedLootRng` in `src/sim/gen/generate.ts`).
  - Audit of content-table rolls on the layout stream: `gen.fountains` rolls draughts from the draught table, but one
    `rng.int` per draught whatever the table holds, so a table change moves no later draw (left as is). `gen.monsters`
    and encounters draw the monster tables themselves, so a monster change moving spawns is intended. Nothing else
    reads a content table on the layout stream.
  - Test: `test/sim/lootStream.test.ts` adds a loot entry and checks terrain, features, starts and spawns are identical.
    It fails with the old default.
  - Loaded saves: no migration. Floors already built are stored in the save and never regenerated, and a run's new
    floors take the `planFloor` path, whose streams did not change, so a save and a fresh run generate exactly as before.
  - T1 harness (`npm run sim -- --seeds 50 --compare m5-wave-5`), before vs after: every row identical (wipe rate 2.0%,
    run turns 4151.9, renown banked 1280.8, kills 218.4, deaths 1, contracts 49, ...), no spawn-count change, and all 50
    state hashes match. The harness runs real runs through `planFloor`, so nothing shifts there: ETH-166's baseline is
    unchanged. Only direct `generateFloor` callers (tests) shift once.
  - D7 bound in `encounters.test.ts`: the mean is now 18.75 on the 20 seeds, so the floor is back to 18 (was loosened to
    17.5 in #213). Not tuned: the number came out of the stream change alone.
- 2026-12-09: Merged into m5-wave-5 (PR #217). Done.
