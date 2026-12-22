---
id: ETH-302
title: Expand selected floors with seeded bonus sections
type: feature
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-293, ETH-166]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Expand selected floors with seeded bonus sections.

## Why
Let players find sealed destinations before they can buy access.

## Acceptance criteria
- [x] Generate full extensions independently of owned charts in both dungeons. Preserve main routes, objectives, ordinary encounters and loot. Reuse the same section plan on return.
- [x] During development place one of every type per dungeon on randomly selected floors. Use distinct strata where possible. Enforce the dungeon-wide cap of one per type in every mode.
- [x] Provide tunable chances for normal play and a deterministic way to force every type for tests. Verify zero, partial and full placement without duplicates.
- [x] Test locked boundaries, expanded floor sizes, reachable entrances and reproducibility across chart ownership.
- [x] Add the section to the right of or below the finished floor, so main-floor tile positions, monsters and items are identical with and without it. Floors already built in an older save stay as they are.
- [x] Section size grows with its floor: from about 32 to 44 tiles wide in the Old Delve to about 44 to 60 on the largest Underfold floors (sizes per type on the bonus sections page). Monster counts grow with the space.
- [x] One section per floor. Floor 1 and mini-boss floors are used only when nothing else is left, and the Collapsed Survey is never on the last floor.
- [x] Add the registry of section types and a `RunConfig` field listing the types the guild can open. Generation never reads that field. ETH-301 fills it and ETH-303 reads it.
- [x] Placement runs over registered types only. No real type ships here, so normal runs have no sections yet. One test type covers the tests and forced smoke runs.
- [x] Add the section last, after every floor plan and stratum boss hook in `planFloor`.
- [x] Nothing reveals an unfound section: the snapshot and map keep the main floor's size until its gate opens. Add the two-seeds secrecy test (section present or not).

## Spec (approved by Nate, 2026-12-22)
**Approach: a sealed section is stored, not built.** `Floor.section?` holds its type, side, gate tile, tunnel, terrain and planned features, items and monsters. None of it is in the floor's terrain or in `state.entities` until it is joined. This matters because these all read the whole floor today:
- `explored()` counts every walkable tile, so the explored percentage would give a section away.
- The return surge and respawn scan every floor tile.
- Sleeping monsters draw from the shared combat RNG (`combat/sleep.ts`), and entity ids would shift.

**Parts**
- **Registry:** `BONUS_SECTIONS` in `src/content/bonusSections.ts` (name, size range, layout builder id, "needs a next floor" for the Survey). Empty in the shipped game.
- **Config:** `RunConfig.openSections` lists the types the guild can open; generation never reads it. A separate `RunConfig.bonusSections` sets placement: all (the default for now), none, or a chance per type.
- **Choosing floors:** a pure function of the seed, the rolled strata and the registered types, on its own stream. One section per floor, one of each type per dungeon, spread across strata. Floor 1 and mini-boss floors come last. Hand-built floors get none.
- **Building:** the last step of `planFloor` in `src/sim/floors/dungeon.ts`, after the stratum boss hooks, on its own per-floor stream. Size grows with floor area.
- **Gate and tunnel:** pick a side, then a wall tile beside a reachable dry floor tile with a straight run of solid rock to that edge that touches no other open tile, door or stairs. The outermost reachable tile is the fallback. If neither side works, the section is left out with a plan note; a test over many seeds checks that this never happens.
- **`joinSection(state, floorId)`:** enlarges the floor and the party's memory, re-keys what is stored by tile index (remembered features and items), carves the tunnel and creates the contents. Tested here, called by nothing in play until ETH-303.
- **Saves:** `STATE_VERSION` bump with a migration that leaves built floors alone, and an invariant for `Floor.section`.

**Test section** (never in the shipped game; registered by tests and by a harness flag): one hall with two guards from the floor's own pool, one single-use encounter paying gold, and a loop, so ETH-303 and ETH-376 can test the way in and out.

**Not in this item:** the gate feature, its look, opening it, and AI behavior (ETH-303, ETH-376).

**Tests**
- Same seed with no, one and all `openSections`: identical floors and sections.
- With and without a section: identical main floor, snapshot, events and AI for a whole run, with only the stored section differing.
- None, some and all types placed, with no duplicates. Every Old Delve and Underfold floor type gets a valid gate.
- After joining: every section tile reachable from the stairs, main-floor positions unchanged, memory intact, invariants hold.
- Save and reload before and after joining.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Moved to M5.6 (M5.5 split). Depends on ETH-166, which implies every floor type and stratum is in.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: this item owns the section registry and the `RunConfig` field that ETH-301 and ETH-303 share, so those two can be built side by side in Wave 12. Planned for Wave 11 with ETH-300.
- 2026-12-22: Started in M5.6 Wave 11 (with ETH-300) on `eth-302-bonus-sections`, from `m56-wave-11`; worktree `.claude/worktrees/eth-302`. Sonnet builder, Opus review. Spec approved by Nate. Peer review: High (generation, save format, hidden state). Nate allowed merging both item PRs into `m56-wave-11` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Nate: gates connect by a straight tunnel through rock, and the map grows when a gate opens, not when it is found.
- 2026-12-22: Done in [#348](https://github.com/nk3668/ethuathia/pull/348). T0 identity over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready`: every gameplay field matches the base, and still does with the test section switched on. A one-off check of about 5,000 floors left no section without a gate. A fresh-context Claude review found no blockers; six of its seven minor findings are fixed. Not changed: nothing warns when a type is too big for its floors (it is left out).
- 2026-12-22: Later items build on the "Bonus sections" contract in `docs/ARCHITECTURE.md`. It lists what ETH-303 must handle.
