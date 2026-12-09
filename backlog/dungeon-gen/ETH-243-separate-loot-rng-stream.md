---
id: ETH-243
title: Give floor loot its own RNG stream so loot-table changes stop moving monster spawns
type: chore
status: ready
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
- [ ] Floor loot draws from a stream derived from the floor seed with its own label, never the layout
      or encounter stream. Other generation rolls that depend on content tables are audited and split
      the same way where they share a stream with spawns.
- [ ] A test: adding a loot entry (a test fixture) leaves a floor's layout and spawns identical for
      fixed seeds.
- [ ] Loaded saves keep working: generation of floors already in a save is unaffected (or a migration /
      note explains why not needed).
- [ ] This shifts every seed once. Record the before/after harness numbers (T1, 50 seeds) so ETH-166
      starts from the new baseline, and revisit the bound loosened in #213 (`encounters.test.ts`, D7).
- [ ] `npm run check` passes.

## Notes
- Do it before ETH-166 so the capstone tunes against stable streams.

## Log
- 2026-12-09: Created from the Wave 4 merge (Nate: file it in M5).
