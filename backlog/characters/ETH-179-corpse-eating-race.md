---
id: ETH-179
title: A woodland race that heals by consuming the fallen but can't drink healing potions
type: content
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-160, ETH-035]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-04
---

## Summary
A fourth race, an elf-like woodland folk (name and lore to be written, original), that regains HP by consuming the bodies of slain foes and cannot use healing potions.

## Why
Nate (2026-11-24): a race with a real tradeoff that changes how a run plays, not just its numbers. Tabled because it needs systems that don't exist yet.

## What it needs (all built in this item)
- **Corpses.** A monster's death removes it today (`src/sim/combat/death.ts`); there is no body to consume. Corpses would be a floor feature or item that decays after some turns.
- **Race traits that change rules**, not only attributes and speed: "can consume corpses", "healing potions don't work". They sit next to the race aptitudes from ETH-035 (survey 1.1).
- **AI support.** The baseline must know to consume a nearby body when hurt instead of reaching for a potion, and the potion-quaffing logic must skip a race that can't use them: a "consume corpse" condition and action.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): name, lore, numbers, and how consuming works (time taken, HP per body, decay, monster types that can't be consumed)
- [ ] Its unlock building: the roster plan (`_epic.md`) puts it at the Ossuary, which doesn't exist in M4, so pick an existing building in the spec
- [ ] **Race traits that change rules:** a `traits` field on `RaceDef` (`src/content/races.ts`), validated at load, with at least "can't use healing potions" and "consumes corpses". Moved here from ETH-035, which keeps proficiencies and aptitudes.
- [ ] **Corpses:** a slain foe leaves a body (a floor feature or an item) that decays after some turns. Monster types that leave none are data.
- [ ] **The AI:** a hurt adventurer of this race consumes a nearby body instead of reaching for a potion, and every potion path skips them. The trace and log say why.
- [ ] Codex, tooltip and log text for the race, its traits and corpses. Sim tests with a fixed seed and a hand-built map. T0 identity check with the race unowned, so 0 hash diffs, plus a smoke run with it in the party.

## Seams with other items
Gemini (Antigravity) builds this item, its third in M4, and writes its spec for Nate to approve. Start once ETH-035 has merged.
- **Owns:**
  - the race traits field and the race itself (name and lore original, `CLAUDE.md` §9)
  - corpses in `killActor` (`src/sim/combat/death.ts`), which removes a dead monster today. **Create corpses only when a party member can consume them**, so runs without the race keep the same state hash.
  - the potion block. The hard stop is the `use` action (`src/sim/items/actions.ts`). The AI paths that pick a potion must skip it too: `bestHealing` and `act.quaff_healing` (`src/sim/items/rules.ts`), `cond.needs_healing` and the Curious habit (`src/sim/items/habitRules.ts`), item sources in `sourcesByTag` (`src/sim/ai/abilities.ts`, the item branch only), and `carriesHealingPotion` (`src/sim/floors/fountains.ts`).
  - a consume-corpse condition and action, in the baseline rules and wherever the Healer role or *Quick to quaff* would reach for a potion
- **Must not touch:** the ability engine or class abilities (ETH-037, ETH-205). A class heal still works on this race; only potions don't.
- **Uses from ETH-035:** the race aptitude shape on `RaceDef`.

## Log
- 2026-11-24: Created from Nate's idea; tabled to M4 because corpses, rule-changing race traits and AI support come first.
- 2026-12-04: Kept in M4 (Nate), no longer optional: P3 → P2. Depends on ETH-035, where rule-changing race traits land. Corpses are new to this item; if they turn out large, split them into their own item at spec time.
- 2026-12-04: Assigned to Gemini (Antigravity), its third M4 item (Nate). Rule-changing race traits moved here from ETH-035. Added acceptance criteria and the seams.
