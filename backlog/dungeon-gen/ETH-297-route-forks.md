---
id: ETH-297
title: Build route forks with a final choice and one way home
type: feature
status: done
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-166, ETH-302, ETH-377]
created: 2026-12-14
updated: 2026-12-24
---

## Summary
Let a dungeon fork into two strata and rejoin: the graph, the two staircases, the final choice and the way home.

## Why
Give a party a meaningful choice of routes through the dungeon while preserving a complete round trip. The approved design is `docs/design/m57-route-forks.html` (ETH-377).

## Acceptance criteria
- [x] A middle stratum may name an alternate. The run then has both branches between the mini-boss floor above and the first floor of the stratum below, at the same depths. Content validation enforces the placement rules on the page.
- [x] The fork floor has two staircases down in one room. When the first member takes one, the choice is recorded, the other collapses, and every member uses the chosen one, fleeing members included.
- [x] The rejoin floor's one working staircase up leads to the branch taken. Retreat, the return surge, respawns and "deepest floor" follow the party's route. The branch not taken is never built.
- [x] Contract items, Reaches, caches, exclusive artifacts, rare uniques and Lost Charts follow "What sits on a branch" on the page, with today's odds.
- [x] Every row of the page's "Straight-line assumptions" tables is handled, or moved to a named item.
- [x] A simple fixed choice (the usual stratum) stands in until ETH-298. Rematch and a mid-run save and load reproduce the route. `STATE_VERSION` is bumped with a migration, and older runs keep their straight line.
- [x] Forks are off in live runs. With forks off, 20 seeds match today's runs exactly. Tests cover both routes of a hand-built dungeon, split parties and hidden information.

## Spec (approved by Nate, 2026-12-24)

### What the player sees
Nothing changes in live runs: no dungeon names an alternate stratum until ETH-298. In a run with forks on:
- The fork floor (the mini-boss floor) has two stairs down in one room. The party takes the usual one.
- A possessed member can already take the other one. That is the page's first way to choose.
- When the first member goes down, the other staircase becomes **Collapsed stairs** (glyph `:`): walkable rubble that does nothing. Anyone standing on it is unhurt. Log: "The other stairs collapse behind Mira. There is only one way on now."
- On the rejoin floor the same rubble lies near the working stairs up. Its Codex and tooltip text: "Rubble where a staircase used to be. Nobody is getting through."
- Both staircases read "Stairs down" for now. The signs are ETH-413.

### Turning forks on
- `DungeonStratumRef` gets an optional `alternate`. **That field is the live switch**: ETH-298 sets it for the Old Delve and ETH-416 for the Underfold. New strata can merge before that without being reachable.
- For tests and the harness only, `RunConfig.forks` (stratum id to alternate id) replaces the dungeon's own alternates, and `RunConfig.forkRoute` (`usual` or `alternate`) is the fixed choice. The harness gets matching flags. ETH-298 replaces `forkRoute`. Neither appears in the UI.
- Load-time validation checks the placement rules: not the first or last stratum, never two in a row, the alternate has a mini-boss and isn't already in the dungeon, and it pays the same arrival Fragments and Lost Chart as the stratum it replaces. `RunConfig.forks` is held to the same rules except the last two, so existing strata can stand in as alternates.
- A fork is left out when the run's depth ends before the rejoin floor.

### Graph and state
- The main line keeps `d5`; alternate floors are `d5b`. One parser reads the depth from either form, for the chronicle and the follow chip.
- `StratumSpan` gets an optional `alternate`. The rejoin node gets a second way up. `dungeon.routes` records the branch taken at each fork. All are absent without a fork, so nothing else in the state changes.
- Only the stairs down on a fork floor carry their target floor.
- `STATE_VERSION` 62 to 63. The migration only moves the number, since an older run has no forks and keeps its straight line.
- One lookup, "the floor at this depth on the party's route", replaces `floorIdAt` wherever the main line was assumed. Stratum, ecology, encounter and floor type lookups take a floor id.

### Generation
- The second staircase goes in after the floor is laid out and before contract items, encounters and the mini-boss, on its own random stream: a free dry tile in the same room, 2 to 4 steps from the first and in plain sight of it, else the nearest free tile. The boss's post then covers both.
- Rubble on the rejoin floor is placed the same way.
- Hand-built floors: a second `>` is the alternate's staircase. An optional map by floor id supplies the text of `d5b` floors.
- Contract items, caches, exclusives and Reaches follow the page: depth decides, and the one-sibling pick goes.

### AI
- `knownStairs` going down returns the staircase of the planned or taken route, never whichever has the lowest tile index. If only the other one is known, the party keeps exploring. Descending, gathering, the floor net, fleeing and errands all read it, so nobody picks by accident.
- No other AI rule changes.

### Where the code differs from the page
- **Missed by the page:** the `debugMonsters` stratum lookup in `host/session.ts`, `relicFloorId` in the quests invariant, a survey map still waiting for the branch not taken (it is dropped at the choice), and the remembered and surveyed copies of the collapsed staircase, which must change with the real one.
- **Not needed:** `arrivalStairs` and `stairsOn` don't have to match staircases when climbing. Once the other stairs are rubble, only one staircase is left.
- **Moved:** showing alternates in the Codex and Prepare goes to ETH-298, because no dungeon has one before that. Leaving route types out of the surge goes to ETH-413.

### Edge cases to test
- One member descends while another fights, flees, or stands on or beside the other staircase, or is still a floor above.
- A `stairs` action queued on a staircase that has just collapsed is refused with a reason.
- Turning back on the fork floor before and after the choice, inside a branch, and on the rejoin floor.
- Return surge and respawns on branch floors. Pursuers come from the route taken.
- Lay of the Land and survey notes on a fork floor, before and after the choice.
- Save and load before the choice, inside a branch and after the rejoin. A run saved at version 62 loads and carries on.
- A snapshot, event or log line never gives the hidden depth, a stratum's length or anything about the branch not taken.
- Two forks in one run, as in the Underfold.

### Size
Kept as one item. The lookup changes are only useful with the fork, and a second item would need its own wave. It is built as two commits: first the route lookups with no change in behavior, then the fork. Each is checked against `main` on its own.

### Gates
- `npm run check`, with the soak and determinism tests extended to a run with forks.
- T0 identity over 20 seeds in both dungeons with forks off. The version number is part of the state hash, so the fork commit is compared with the number held at 62 in a scratch copy.
- A 20-seed smoke run per dungeon and route with forks on, using existing strata as stand-in alternates.
- Peer review: **High** (state, saves, AI).

## Notes
Wave 1, alone: it touches state, saves and AI (peer review: High). About 60 files use main-line floor ids, most of them tests, so keep `d<depth>` ids for the main line. Route types and signs are ETH-413.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Dependencies reviewed: also depends on ETH-302 (section placement must respect forks).
- 2026-12-22: Moved to M5.7 (Nate) with ETH-298. Needs an approved design first (ETH-377). The sim assumes a straight line of floors, so expect to resize and probably split this at the spec.
- 2026-12-24: Rewritten to the design Nate approved in ETH-377. Route types split off as ETH-413. Wave 1.
- 2026-12-24: Claimed by Claude for M5.7 wave 1 (the only item), branch `eth-297-route-forks` off `m57-wave-1`, worktree `.claude/worktrees/eth-297`. Spec drafted, waiting for Nate.
- 2026-12-24: Nate approved the spec, kept the item whole (one PR, two commits), and moved showing alternates in the Codex and on Prepare to ETH-298.
- 2026-12-24: Built (`e0517161` lookups, `e844a181` the fork, `5b204f7b` more tests) and opened as [PR #400](https://github.com/nk3668/ethuathia/pull/400) into `m57-wave-1`. Claude self-review of `5b204f7b`: no open findings. 5,323 tests pass, T0 is the same for 20 of 20 seeds in both dungeons, invariants hold over 20 seeds on each dungeon and route with forks on, and the browser check is clean. The 200-seed runs stay deferred. Peer review: High, waiting for Nate to arrange it.
- 2026-12-24: Merged into `m57-wave-1` in [PR #400](https://github.com/nk3668/ethuathia/pull/400) on Nate's go-ahead, with no outside review. The fresh-context Claude review that the wave rules ask for before that go-ahead had not been run. It runs on the merged wave branch, before the wave goes to `main`.
- 2026-12-24: Fresh Claude review of the merged code: no defect in the game code, two important test problems and some minor ones. All fixed in `fe2f8096`, [PR #401](https://github.com/nk3668/ethuathia/pull/401). 5,331 tests pass.
