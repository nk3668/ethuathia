---
id: ETH-307
title: Add the Collapsed Survey, a bonus section that reveals the next floor
type: content
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376, ETH-387]
created: 2026-12-14
updated: 2026-12-23
---

## Summary
A bonus section (ETH-293) opened by the **Survey Ledger** chart. A lost survey expedition made camp in a half-collapsed gallery and never came back. The party crosses unstable rubble to the camp. When it reaches the camp, burrowers erupt from the rubble walls around it. The expedition's notes reveal the next floor down, and the section pays the largest Chart Fragment award of any section.

## Why
This is the Cartographer's own section: its reward is knowledge, not gear or healing, so it doesn't compete with the Vault, Grove or Bellfoundry. Revealing the next floor helps an idle party directly (less exploring, a shorter path to the stairs) and makes the next floor feel different.

## Acceptance criteria
- [x] A rubble gallery approach and a camp chamber with an exit back to the main floor. The burrowers spawn as an ETH-116 `spawn` outcome when the party reaches the camp (a triggered ambush, not a standing group). Scale them to the floor's Danger.
- [x] Reading the notes (an ETH-116 encounter, once per section) reveals the **next floor's** layout to the party's map memory when the party arrives there: walls, floors, doors, the stairs and any bonus-section entrances. It never reveals monsters, items or anything deeper than one floor.
- [x] Never placed on a dungeon's last floor, so the hidden depth stays hidden (finding the camp says only that one more floor exists).
- [x] Pays the biggest guaranteed Chart Fragment award of the section types (amount set in ETH-292), once per section per run.
- [x] Log text, a Codex entry for the section and its chart, and tooltips. Decide how the revealed tiles look on the map until they are seen (for example dimmed as remembered tiles).
- [x] Tests: fixed seed, the reveal matches the next floor exactly, it doesn't leak beyond one floor, a reload doesn't refresh it, and it works with Rematch.
- [x] Its own themed gate (ETH-303): a timber-shored collapse with the expedition's survey stake driven in front.
- [x] Add a "reveal the next floor on arrival" outcome to ETH-116's set, and a trigger that fires the ambush when a party member enters the camp.
- [x] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Spec (approved by Nate, 2026-12-23)
- **Type:** `section.collapsed_survey`, 40x16 beside the smallest floor to 54x22 beside the largest, never on the last floor. The Survey Ledger chart already names it.
- **Layout:** a quiet gallery broken up by rubble, then one opening into the camp. The survey notes lie in the middle of the camp. Rubble is plain rock, so every open tile stays reachable.
- **Ambush:** the first party member to step into the camp, a possessed one included, brings four burrowers (multiplied by `draft.scale`) out of the camp's walls. It happens once per section. Their places are fixed when the floor is built and kept hidden: nothing in the snapshot, log or Codex tells of them first.
- **Burrowers:** a new monster, `monster.rubble_burrower` (Nate), found only here and scaled to the floor's Danger with ETH-387's helper.
- **Notes:** used once, from an adjacent tile. They pay 12 Fragments and mark the next floor as mapped. The party reads them once the fight is over, by the existing reward rule.
- **Reveal:** applied when the first member arrives on that floor, or at once if the party has already been there. It shows walls, floors, doors, both stairs and any section gate. It never shows monsters, items, fountains or other encounters, caches, or what lies behind a gate, and nothing deeper.
- **Mapped is not seen (Nate):** mapped tiles are kept apart from the party's own memory of the floor. Pathfinding and the known stairs use them. Exploring, the explored percentage and stuck detection count only ground the party has really seen, so Steady and Plunder still look for loot, Delve and Reckless still need their usual share, and a contract item is still searched for.
- **On the map:** mapped tiles are dimmer than remembered ones and carry a light pattern, so they don't rely on color. The tooltip says "From the survey notes, not seen yet".
- **Lay of the Land:** on a mapped floor the stairs are already known, so the talent has nothing to add and stays quiet.
- **New outcome:** `mapNextFloor`. The ambush is a new trigger on entering an area.
- **Reserved names and glyphs:** `feature.survey_stake` `÷` sealed and `º` open, `feature.survey_notes` `¿`, `monster.rubble_burrower` `w` in a color of its own. Check that the bundled font has each.
- **Save impact:** none expected, since the new fields are optional. No `STATE_VERSION` bump.
- **Tests:** the reveal matches the next floor and holds nothing it shouldn't; nothing leaks two floors down; reload before reading, after reading and after arriving; a floor already visited; a relic on a mapped floor is still found; each stance on a mapped floor; a member who flees the ambush; a possessed member who springs it; Rematch; never on the last floor.

## Notes
- Check the overlap with the Cartographer's planned "starting map knowledge" and the Outrider's Lay of the Land. They should stack or one should take precedence; pick one in the spec.
- The next floor is generated lazily (ETH-058). The reveal can be stored as a flag ("reveal floor N+1 on arrival") rather than generating the floor early, which keeps floor generation order unchanged.

## Log
- 2026-12-14: Created by Claude at Nate's request (two section types from Claude, two from Gemini).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 15. Also depends on ETH-376, split from ETH-303.
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. Specs still need Nate's approval, and the PR to `main` waits for Nate.
- 2026-12-23: Spec drafted. Nate decided: burrowers are a new monster scaled to the floor, and mapped ground still counts as unseen, so each stance explores as it does now.
- 2026-12-23: Spec approved by Nate. To be built on `eth-307-collapsed-survey`, from `m56-wave-15`, once ETH-387 is merged there. Sonnet builder, Opus review. Peer review: High, waived for this wave's item PRs (above).
- 2026-12-23: Started on `eth-307-collapsed-survey`, from `m56-wave-15` with ETH-387 (#361) merged; worktree `.claude/worktrees/eth-307`.
- 2026-12-23: Done in [#364](https://github.com/nk3668/ethuathia/pull/364). 4,604 tests pass with ETH-306 and ETH-382 merged in. T0 with sections off differs from the wave's base only by ETH-382's renamed rest event.
- 2026-12-23: A fresh-context Claude review found no blockers. Fixed from it: the party read the notes in the middle of the ambush (13 of 16 seeds on three stances, now 0), the gate's text hinted at the ambush, and tests and docs. The orchestrating session checked the fixes; there was no second review round.
- 2026-12-23: The existing reward rule didn't wait for a fight, as the spec assumed. It does now, only in a section whose def has an `ambush` (`ambushHold.ts`). The Vault and Grove are unchanged.
- 2026-12-23: The ambush is `BonusSectionDef.ambush` with its own `ambushSprung` event, sprung at the end of the turn that brings a member in, not an encounter's `spawn` outcome. The way back to the main floor is the gate: the approved layout has no second exit.
- 2026-12-23: Still to do with the wave: a look in the browser. The burrowers' numbers are untuned until ETH-299.
- 2026-12-23: Browser check done on the merged wave (seed 1, floors 5 and 6): gate, ambush, notes and Codex pages read as specified. One fault: the notes mapped every rock tile, so the next floor was a solid block of `#`. Fixed in [#365](https://github.com/nk3668/ethuathia/pull/365): only rock beside open ground is mapped.
