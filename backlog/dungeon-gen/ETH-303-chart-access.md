---
id: ETH-303
title: Seal bonus sections behind gates that charts open
type: feature
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-116, ETH-302]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Build the gate of a bonus section: sealed or open, what it blocks, and what the player learns about it. How the party decides to go in is ETH-376.

## Why
A sealed gate the party finds is the reason to seek the Cartographer. It has to be readable, and it must leak nothing about what is behind it.

## Acceptance criteria
- [x] Show discovered entrances and their required chart. Sealed areas block travel, sight, targeting and aggro. Keep them out of exploration, surge placement and accessible-area turn budgets.
- [x] Build the gate mechanism here: sealed and open states, the chart check, tooltip and Codex entry. **Every section type has its own themed gate** (Nate, 2026-12-14), never a shared one: each section item supplies its gate's look, name and text, and gates are never told apart by color alone.
- [x] The return surge can spawn in any area the party can reach, opened sections included, never in a sealed one.
- [x] With the matching chart, the gate opens when a party member steps up to it, stays open for the run and always leaves a way out. Until ETH-376, only a possessed adventurer opens gates: the AI neither opens one nor explores an opened section.
- [x] Nothing reveals an unfound section: the snapshot, map size, sounds, log and AI are the same with and without one (extends ETH-302's two-seeds test).
- [x] When the gate opens, join the stored section to the floor with ETH-302's `joinSection`. The map grows then, not when a sealed gate is found (Nate, 2026-12-22). Check that the map camera and any open targeting survive the resize.
- [x] Every interaction is an ETH-116 encounter. One reward claim per section, deterministic.
- [x] Test locked and unlocked gates on the same seed, including return visits and a mid-run reload.
- [x] Owned charts are read when a run starts (the `RunConfig` field from ETH-302), Rematch included, so buying one mid-run changes nothing in that run.

## Spec (approved by Nate, 2026-12-22)
**The gate is created when it is first seen.** Until then nothing outside the stored section mentions it, and entity ids don't shift.

- **Content:** `BonusSectionDef` gains a required `gate`, a `feature.*` id with `sealed` and `open` looks. Each type supplies its own name, glyph and text, and validation rejects two types sharing a gate. The test section gets a test gate.
- **State:** a new `gate` feature part (`section`, `open`), `STATE_VERSION` 62 with a migration, and invariants.
- **Finding it:** `perceive` creates the gate when its tile is first in view and emits `gateSighted`. Gates in view at the start of a run are announced as encounters are. The tile stays rock until opened, so it already blocks movement, sight, targeting and noise.
- **Opening it (Nate):** a possessed adventurer walks into it, or presses F beside it. It costs a turn, like a door. A new `openGate` action checks `openSections`, calls `joinSection`, marks the gate open, refreshes the party's memory of the tile and emits `gateOpened`. Without the chart it names the one needed and costs no turn.
- **Its chart:** the upgrade node that grants `unlock` of the section's id (ETH-301), with fallback text when there is none.
- **The AI stays out until ETH-376:** one shared "inside an opened section" check (gate and tunnel included) removes those tiles from the exploration frontier and from errand targets (items, encounters, corpses). It limits goals, not paths, so an adventurer released inside can always walk out. Fighting and following a possessed leader work as usual.
- **Surge and turn limit:** already right once joined. Tested sealed and opened.
- **UI:** gate looks, hover text, log lines, Codex discovery and the F help text. Cameras, hover and an open targeting cursor are checked across the resize.

**Tests:** the same seed locked and unlocked; leaving and returning; reload before and after opening; `joinSection` mid-action on both sides; one reward claim; the two-seeds secrecy test extended to sounds, log and AI; an unpossessed party never opens or explores a section; the way out always works; buying a chart mid-run changes nothing. The new events and action join the guards in `docs/ARCHITECTURE.md` §11.6.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; built on ETH-116; stance decides entry; surge uses opened sections; gate look decided here.
- 2026-12-14: Nate: gates match the theme of the section they lead to.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: split. This item keeps the gate; the party's behavior moved to ETH-376. No longer depends on ETH-301: both use the `RunConfig` field ETH-302 adds. Planned for Wave 12.
- 2026-12-22: From the Wave 11 planning: ETH-302 stores a sealed section beside the floor, so this item places the gate on the stored gate tile and joins the section when it opens.
- 2026-12-22: Started in M5.6 Wave 12 (with ETH-301) on `eth-303-gates`, from `m56-wave-12`; worktree `.claude/worktrees/eth-303`. Sonnet builder, Opus review. Spec approved by Nate. Peer review: High (save format, hidden state, AI goals). Nate allowed merging both item PRs into `m56-wave-12` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#352](https://github.com/nk3668/ethuathia/pull/352). With no section types, T0 over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready` matches the base in every gameplay number; the state hashes differ (`STATE_VERSION` 62). A fresh-context Claude review found no blockers; its fixes are in.
- 2026-12-22: With `--test-section` the numbers do change once a gate is seen: the gate is an entity, so later entity ids shift, and some rolls depend on ids. On 20 Old Delve seeds, events were identical until after the sighting, and identical to the end once the other run was given the same id shift. So a run where a gate is seen can't be compared seed by seed with one without sections.
- 2026-12-22: Beyond the spec: the AI enters an opened section for a contract item left there (the run couldn't be won otherwise) or to revive a fallen ally. While the player leads the party through one, followers don't gather at the stairs, and on the bottom floor don't start home.
- 2026-12-22: Checked with ETH-301 in the dev browser, using the test section from a scratch script: the locked gate names its chart and costs no turn, a chart bought mid-run changes nothing, and on Rematch the gate opens and the map grows from 64 to 96 tiles in both camera modes. The party followed in, the strongbox paid once, and after release both walked out and won. Covered by tests only: completing the quest to open the building, returning by the stairs, reloading, and an open targeting cursor across the resize.
