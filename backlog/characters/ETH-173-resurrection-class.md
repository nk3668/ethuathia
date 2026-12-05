---
id: ETH-173
title: Resurrection - the capstone of the Lorekeeper's healing tree
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-160, ETH-203]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-05
---

## Summary
A costly resurrection ability that brings a fallen party member back during the run. It is the capstone of the Lorekeeper's healing tree (Nate, 2026-12-04), not a class of its own. It needs a rare reagent, bought in town (so the party comes prepared) or found in the dungeon.

## Why
Nate's idea (2026-11-24). Death is permanent, so a way to undo one, at a real price, is a strong reason to build a Lorekeeper for it and to prepare for it. As the healing tree's capstone, it makes the Lorekeeper the guild's best healer.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate)
- [ ] Only during the run: once the run ends, the dead stay dead (assumed; confirm in the spec)
- [ ] The reagent is sold in town and appears rarely in the dungeon
- [ ] **Call Back** as drawn and approved on the design page (Nate, 2026-12-05): revives a fallen ally on the same floor at a third of their HP, for 12 MP and one reagent, at most **once a floor**. Use-when: an ally has fallen on this floor and no foe is within 3. This item sets the reagent and its price
- [ ] The resurrected member comes back weakened; the AI and rules can trigger it
- [ ] Codex, tooltip and log text

## Notes
- **Owner: Gemini** (Nate, 2026-12-05), its third M4 item after ETH-209 and ETH-200. Gemini writes the spec for Nate, then builds. ETH-203 (Lorekeeper trees, Claude) must be merged first: it holds the capstone slot.

## Seams
- Death handling in `src/sim/combat/*` and dead-ally targeting in `src/sim/abilities/{targets,cast,candidates}.ts`: a fallen ally becomes a valid target only for revival effects. Every other target filter must still skip the dead.
- A per-floor "used" flag and any revival state are run state: register invariants and bump `STATE_VERSION`.
- The reagent goes in `src/content/items.ts`, with town shop content and rare dungeon loot. ETH-143's reachability check must see it.

## Log
- 2026-11-24: Created from the progression discussion with Nate.
- 2026-12-04: Rescoped by Nate: resurrection is the Lorekeeper's healing-tree capstone, not a new class. Now depends on the talent engine (ETH-088); P3 → P2 since it is part of the Lorekeeper's trees. The file name keeps its old slug so links stay valid.
- 2026-12-04: Depends on ETH-203, the Lorekeeper trees item, which holds the capstone slot that this item fills.
- 2026-12-05: Stage 2 decided by Nate: Call Back works once a floor and needs a reagent, as drawn.
- 2026-12-05: Rest-of-M4 plan (Nate): assigned to Gemini as its third item.
