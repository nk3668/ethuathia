---
id: ETH-293
title: Design bonus sections that expand dungeon floors and open through Cartographer charts
type: spike
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: S
depends_on: []
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Generate optional, dangerous sections beyond the usual boundaries of selected dungeon floors. The sections exist from the first run. Cartographer charts let the party enter them. Start with seven types (three from the first proposal, two from Claude, two from Gemini), each with its own reason to venture inside.

## Why
A sealed entrance found early in the Old Delve gives the player a concrete reason to seek the Cartographer. Spending [Chart Fragments](../town-meta/ETH-292-underfold-currency.md) can give a familiar dungeon new value on a return trip.

## Acceptance criteria
- [x] **Deliverable: a design page** for Nate's approval, published as a claude.ai artifact and committed to `docs/design/` with its row in `docs/design/README.md` (as `m55-deep.html` was). It covers every section type, placement, access, the AI's choices and Chart Fragment payouts.
- [x] Confirm the lower normal placement chances and the charts. Compare the same seed with no charts, one chart and all charts. Section locations, layouts, guards and rewards match across all three. Only access changes.
- [x] Sketch each section's added space, threat, reward and way back. Preserve the base floor, stair connections, boss, quest placements and ordinary loot. The main route always works with every entrance sealed.
- [x] Define discovery, optional exploration and retreat for idle play and possession. Cover saved runs, Rematch, return trips and charts bought mid-run.
- [x] Plan checks for map fit on expanded floors, floor time limits, stuck parties, reward pacing and the effect of detours on survival. Include how often a player with one chart actually finds a usable entrance.
- [x] Every interaction (opening the chest, the keepers' offer, ringing the bell, and the like) is an ETH-116 encounter. No section builds its own interaction system.
- [x] Review the split across ETH-302 to ETH-308 and Gemini's two section items. Confirm the dependencies on ETH-116 and ETH-166.

## Decisions (Nate, 2026-12-22)
The approved design is [the bonus sections page](../../docs/design/m56-bonus-sections.html). It wins where the Notes below differ.
- Each type appears in 40% of runs once development ends (ETH-296). Until then every type is guaranteed.
- *Cautious* enters at 70% combined party HP or more, instead of the retreat threshold. It enters the Elder Grove when anyone is below 70%.
- Rematch uses the charts owned when it starts.
- The Grove heals every living member on the floor to full and leaves two healing potions and two foods.
- The Trial Hall champion is two Danger above its floor and follows a fleeing party out.
- The map keeps the main floor's size until a gate is found.
- Sections are bigger than first sketched and grow with their floor. Claude set the starting sizes: 32 × 20 to 44 × 16 in the Old Delve, up to 60 × 22 or 52 × 32 on the largest floors.
- Gemini's two types get open slots, tied to the Drowned Cisterns and the Black Fathoms. Until then those mini-bosses drop spare Lost Charts (ETH-292).

## Notes
### Terms (Nate, 2026-12-14)
- **Bonus section** and **Reach** are the same thing, and the docs may use either. Players see **Reach** (gates, tooltips, Codex, log); code uses `bonusSection` (proposed, change it in the spec if you prefer).
- **Sealed** describes one the party has found but has no chart for. Its entrance is the **gate**, and every type has its own themed gate.
- **Chart:** what the Cartographer sells to open one type. **Lost Chart:** the named piece a chart also needs. **Chart Fragments:** the currency.

### Section types

| Chart (Cartographer purchase) | Section and danger | Reward | Item |
|---|---|---|---|
| Vault Plans | **Treasure Vault**. A sentry gallery leads to a strongroom. A patrol can flank the party through a parallel passage. Add traps later with ETH-046. | A guarded chest guarantees magical equipment appropriate to the floor, with a better quality roll than ordinary loot, and can roll the dungeon's exclusive uniques (ETH-294). | ETH-304 |
| Rootpaths | **Elder Grove**. Predators hunt in a ring of overgrown paths around a sheltered clearing. The grove keepers wait inside. | The keepers heal survivors and offer food and potions. Their supplies are less valuable than vault loot. | ETH-305 |
| Bellfoundry Plans | **The Silent Bellfoundry**. Cross two casting halls to ring a cracked bronze bell. Its peal wakes the dormant sentinels lining the way out. | Each survivor gains a ward worth 25% of maximum HP (proposed). It absorbs damage only, stacks with Warded, and lasts until used up or the run ends. | ETH-306 |
| Survey Ledger | **The Collapsed Survey** (Claude). A lost survey expedition's camp in a half-collapsed gallery. Burrowers erupt from the rubble once the party reaches the camp. | The expedition's notes reveal the next floor's layout, and the largest Chart Fragment award of any section. | ETH-307 |
| Trial Writ | **The Trial Hall** (Claude). A sealed hall where striking the challenge stone calls a champion and its retinue. | Bonus XP for each survivor, a run-end Mastery XP bonus and Chart Fragments. | ETH-308 |
| (Gemini) | Gemini's two section types, to be added. | | (pending) |

Every section also pays a guaranteed Chart Fragment award when its reward is claimed, in either dungeon. Each reward is claimed once per section. Returning upstairs, leaving and re-entering, or reloading a save cannot refresh it. Unspent wards expire at run end.

### Placement and access
- Roll once per type across the whole dungeon each run. At most one of each type can appear, even across seven strata. Randomize their floors, preferably in different strata. Guarantee every type during development. At M5.6 close switch normal runs to lower tunable chances, allowing zero to all types. Keep guaranteed placement for tests.
- Choose type and floor from the run seed independently of purchases. Build the full section when its floor is generated, including while locked. Extend the map with new connected tiles beyond its base footprint. A branch can contain several chambers, paths or open clearings on the same floor. Keep its rolls separate from the main floor's layout and loot.
- A discovered entrance shows its type and the chart it needs ("Vault Plans, sold by the Cartographer"). Keep the interior under fog of war. Sealed gates block movement, sight, attacks and monster aggro. Exclude sealed areas from exploration targets, ordinary spawns, surge placement and the accessible area used for turn limits. **Every gate matches its section's theme** (Nate, 2026-12-14): a riveted strongroom door for the Vault, a curtain of living roots for the Grove, bronze bell-cast doors for the Bellfoundry, a shored-up collapse with a survey stake for the Survey, a carved challenge arch for the Trial Hall. ETH-303 builds the mechanism; each section item supplies its gate. Never told apart by color alone.
- **Return surge:** spawns in any area the party can reach, opened sections included, never inside a sealed one (Nate, 2026-12-14).
- Charts are bought like other town upgrades and apply from the next descent.

### Whether the party enters (Claude's call, 2026-12-14, until Nate has played with it)
No new per-type Prepare preference in the first pass. The **party stance** decides, and the AI trace names the reason:
- *Steady*, *Plunder* and *Reckless*: enter every section they can open.
- *Cautious*: enters a section only while every member is above the stance's retreat threshold, except the Elder Grove, which it enters when someone is hurt.
- *Delve* and *Fall back*: skip sections.
- No new detours on the way home, and a retreat order always wins.
- A per-type override (always / never) is a candidate follow-up once Nate has tried this.

### Grove keepers
For now the keepers are **not creatures**: they are scenery around an ETH-116 encounter, so they can't be targeted, hit by area effects or attacked by predators. ETH-310 (M6) turns them into neutral or friendly creatures once the sim supports factions.

### Saves
Keep original floor plans intact for already visited floors in older saves. Measure the largest expanded layout on top of the Hollow Court's proposed 112×56 base. Resuming a run after a failed save is ETH-309 (after M5.6).

### Related work
[ETH-116](ETH-116-dungeon-encounters.md) (pulled into M5.6) provides the interact action, one-time uses and outcomes. [ETH-098](ETH-098-hand-made-vaults.md) covers hand-made rooms placed among normal rooms in M8. Its layouts could furnish part of a section.

## Log
- 2026-12-14: Nate requested pre-generated floor expansions, Cartographer access, a magical treasure vault, a healing grove and a third dangerous reward area. The bellfoundry, chart names, placement rate, timing and specific effects are proposals.
- 2026-12-14: Nate added grove supplies, a persistent damage shield and guaranteed currency. Capped each type at one per dungeon and separated development placement from normal rates.
- 2026-12-14: Claude review with Nate: moved to M5.6; design page made this item's deliverable; ETH-116 is the interaction system; keepers are not creatures for now (ETH-310 in M6); the ward blocks damage only and stacks with Warded; the return surge uses opened sections; the stance decides entry; Claude added the Collapsed Survey (ETH-307) and the Trial Hall (ETH-308); Gemini adds two more.
- 2026-12-14: Nate: themed gates per section, not a shared gate.
- 2026-12-22: Started in M5.6 Wave 10 (with ETH-116 and ETH-292) on `eth-293-bonus-sections`, from `m56-wave-10`; worktree `.claude/worktrees/eth-293`. Peer review: Low (design only). ETH-292 owns the payout and price numbers, and ETH-293's page quotes them. Nate: the page leaves two open slots for Gemini's section types.
- 2026-12-22: Page written and approved by Nate, published as an artifact and committed to `docs/design/`. The split into ETH-302 to ETH-308 holds; their criteria now carry the page's rules. ETH-166 is done, so only ETH-116 is still to land.
- 2026-12-22: Done. PR [#344](https://github.com/nk3668/ethuathia/pull/344) into `m56-wave-10`. Self-review found no further issues. Merged under Nate's permission for this wave's item PRs.
