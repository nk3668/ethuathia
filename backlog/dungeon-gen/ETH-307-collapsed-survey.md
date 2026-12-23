---
id: ETH-307
title: Add the Collapsed Survey, a bonus section that reveals the next floor
type: content
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376]
created: 2026-12-14
updated: 2026-12-23
---

## Summary
A bonus section (ETH-293) opened by the **Survey Ledger** chart. A lost survey expedition made camp in a half-collapsed gallery and never came back. The party crosses unstable rubble to the camp. When it reaches the camp, burrowers erupt from the rubble walls around it. The expedition's notes reveal the next floor down, and the section pays the largest Chart Fragment award of any section.

## Why
This is the Cartographer's own section: its reward is knowledge, not gear or healing, so it doesn't compete with the Vault, Grove or Bellfoundry. Revealing the next floor helps an idle party directly (less exploring, a shorter path to the stairs) and makes the next floor feel different.

## Acceptance criteria
- [ ] A rubble gallery approach and a camp chamber with an exit back to the main floor. The burrowers spawn as an ETH-116 `spawn` outcome when the party reaches the camp (a triggered ambush, not a standing group). Scale them to the floor's Danger.
- [ ] Reading the notes (an ETH-116 encounter, once per section) reveals the **next floor's** layout to the party's map memory when the party arrives there: walls, floors, doors, the stairs and any bonus-section entrances. It never reveals monsters, items or anything deeper than one floor.
- [ ] Never placed on a dungeon's last floor, so the hidden depth stays hidden (finding the camp says only that one more floor exists).
- [ ] Pays the biggest guaranteed Chart Fragment award of the section types (amount set in ETH-292), once per section per run.
- [ ] Log text, a Codex entry for the section and its chart, and tooltips. Decide how the revealed tiles look on the map until they are seen (for example dimmed as remembered tiles).
- [ ] Tests: fixed seed, the reveal matches the next floor exactly, it doesn't leak beyond one floor, a reload doesn't refresh it, and it works with Rematch.
- [ ] Its own themed gate (ETH-303): a timber-shored collapse with the expedition's survey stake driven in front.
- [ ] Add a "reveal the next floor on arrival" outcome to ETH-116's set, and a trigger that fires the ambush when a party member enters the camp.
- [ ] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Notes
- Check the overlap with the Cartographer's planned "starting map knowledge" and the Outrider's Lay of the Land. They should stack or one should take precedence; pick one in the spec.
- The next floor is generated lazily (ETH-058). The reveal can be stored as a flag ("reveal floor N+1 on arrival") rather than generating the floor early, which keeps floor generation order unchanged.

## Log
- 2026-12-14: Created by Claude at Nate's request (two section types from Claude, two from Gemini).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 15. Also depends on ETH-376, split from ETH-303.
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. Specs still need Nate's approval, and the PR to `main` waits for Nate.
