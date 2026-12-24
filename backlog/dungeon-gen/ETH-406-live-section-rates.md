---
id: ETH-406
title: Give each bonus section type its live 40% chance per run
type: feature
status: in-progress
priority: P2
milestone: M5.6
epic: dungeon-gen
size: S
depends_on: [ETH-304, ETH-305, ETH-306, ETH-307, ETH-308, ETH-311, ETH-312]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Normal runs stop placing every bonus section type. Each type gets its own 40% chance per run instead.

## Why
Every type was guaranteed while the sections were being built. Live rates make a Reach a find, and ETH-299 needs them in place to balance Chart Fragments. Split from ETH-296.

## Acceptance criteria
- [ ] A new run places each type on its own 40% chance (one tunable constant), in both dungeons.
- [ ] Both dungeons can roll fewer than all types, down to none, and never repeat a type.
- [ ] Tests and the harness can still force every type or none.
- [ ] A run in progress when the game updates keeps the placement it started with.
- [ ] What the guild owns never changes which sections a seed has.
- [ ] The player can read the chance where charts are sold, from the same constant.
- [ ] How often a one-chart guild finds its section is reported here for ETH-299, for each type and dungeon.

## Spec (approved by Nate, 2026-12-24)
- **Rate (Nate):** 40% for each of the seven types, about 2.8 Reaches a run. ETH-299 may tune it.
- **Where:** `buildRunConfig` sets `bonusSections: { chance }` from a constant in `src/content/`. The sim's own default stays `'all'`, so tests keep forced placement, and a saved run without the field keeps every type.
- **Rematch** builds a new config on the same seed, so it uses the live chance.
- **Harness:** headless runs use the live chance by default, as `buildRunConfig` does. `--bonus-sections all|none` still forces either. Reports and compare labels say which was used.
- **Preview:** the Prepare preview goes on ignoring sections.
- **Text:** the chance is said once, from the constant, where the Cartographer's charts are sold, and in the docs. It never says whether this run has one.
- **Measuring:** a pure count over many seeds of `chooseSectionFloors` or built floors is not a sim run. Include types left out because a dungeon had no floor or no gate site for them.
- **Save impact:** none. The field already exists in `RunConfig`.
- **Checks:** T0 over 20 seeds with sections off is identical. Forcing `all` matches the base's default runs. A short smoke run uses the live chance.
- **Peer review:** High (it changes what every run holds, and Fragment income).

## Notes
- `SectionPlacement` already has `{ chance }`, and each type rolls on its own stream (`bonus/chance/<type>`).

## Log
- 2026-12-24: Split from ETH-296 with Nate at the start of Wave 18.
- 2026-12-24: Spec approved by Nate. Wave 18, on `m56-wave-18`. Nate lets item PRs merge into the wave branch after Claude's checks and a fresh-context Claude review, which waives outside peer review for them. `main` still waits for Nate.
