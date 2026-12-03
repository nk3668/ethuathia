---
id: ETH-197
title: The Library building and its building quest
type: feature
status: done
priority: P1
milestone: M3
epic: town-meta
size: S
depends_on: [ETH-093, ETH-170]
assignee: antigravity
created: 2026-11-25
updated: 2026-12-03
---

## Summary
Add the Library as a town building, opened by its own building quest in the chain after the Smithy (`CLAUDE.md` §4). The tree itself is ETH-163.

## Why
Neither the Library nor its quest exists yet: `src/content/buildingQuests.ts` says the quests of later buildings "come with those buildings". The Library is where tactics are unlocked.

## Acceptance criteria
- [x] A Library building quest offered once the set share of the open buildings' nodes is bought (ETH-093, ETH-161 pacing). The quest has to be doable with today's content. CLAUDE.md's example, "recover a tome from a named foe", needs named foes (ETH-026, M6), so the spec picks a stand-in, e.g. recover a tome from a mid-depth floor. Checked with Nate.
- [x] The Library appears in the town, locked until the quest is done, and its tier quest uses the ETH-170 mechanism.
- [x] The starter tactics set (ETH-163) works before the Library opens.
- [x] Codex, tooltip and log text. `npm run check` passes.

## Spec decisions (Nate, 2026-11-25)
- **Stand-in quest (`contract.chained_folio`, *The Chained Folio*):** `recover` objective for `item.chained_folio` (*Chained folio*) on floor 4, paying 120 Renown, using the default `BUILDING_QUEST_SHARE` (30% of open buildings' upgrades). Deeper than the Smithy's floor 3 and leaves floors 5–6 for Library Tier II.
- **Tier II gate and tier quest:** deferred to `ETH-163` alongside the Library's upgrade rows (matching Guild Hall / ETH-132 and Smithy / ETH-159, and avoiding a `0 of 0` tier quest while the Library has no nodes). Will use the `ETH-170` mechanism once nodes exist.
- **Starter tactics:** unaffected by the Library lock (`ETH-162`/`ETH-163` starter options require no Library upgrade).

## Log
- 2026-11-25: Created from the tactics design (Nate, 2026-11-25).
- 2026-11-25: Spec confirmed with Nate (stand-in floor-4 tome recovery, 120 Renown, 30% default gate; Tier II gate/quest deferred to ETH-163). Implemented `building.library` (`src/content/town/library.ts`), `item.chained_folio` and `contract.chained_folio` (`src/content/buildingQuests.ts`), plus meta/sim/UI tests on `eth-197-library-building-quest`.
- 2026-12-03: Rebased onto `origin/main` (`1f70e94`), added starter-tactics and Codex tests, and committed implementation in `3faa5f6`. Verified `npm run validate:content` (no problems), `npm run typecheck`, `npm run lint`, `npm test` (150 files / 1831 tests passed), and `npm run build`. Sim (`3faa5f6`): T0 identity `--seeds 20 --compare origin/main` gave 0/20 hash diffs; 20-seed smoke `--contract chained_folio` fresh solo gave 17 victory / 3 wipe (85.0% win, 20/20 reached floor 4, mean 1325 turns, mean 250.3 Renown banked, 0 turn-cap hits, 0 stalls) and `--preset progressed --contract chained_folio` (party of 3) gave 19 victory / 1 wipe (95.0% win, 20/20 reached floor 4, mean 1204 turns, mean 263.6 Renown banked, 0 turn-cap hits, 0 stalls). Status `pending-review`.
- 2026-12-03: Reviewed by Claude (npm run check 150 files / 1831 tests; T0 0/20 hash diffs; folio smoke matches). Merged in PR #144. Status done.
