---
id: ETH-206
title: Ability bar on the party card, and casting and throwing while possessed
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-208]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
The party card shows each adventurer's abilities with their cooldowns and MP costs. A possessed adventurer can cast them from the keyboard, picking a target on the map. The same target picker also lets a possessed adventurer throw flasks.

## Why
`CLAUDE.md` §5.4: a possessed adventurer has full roguelike controls. Today the pack buttons cover equip, take off and use only. There is no targeting UI, so a possessed adventurer can't throw, and couldn't cast an ally or enemy ability. §8: every number and icon has a tooltip, and color alone never carries meaning.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the keys and the picker's flow
- [ ] **Ability row** on each party card: one entry per ability, with its name or glyph, the turns of cooldown left and the MP cost as text, and a ready or not-ready state that doesn't rely on color. Tooltips give the full ability text, the same as the Codex.
- [ ] **Keys for casting while possessed.** Digits 1–5 are already bound to speed (`src/ui/input/keymap.ts`), so the spec picks other keys (e.g. a cast key that opens a list, or Shift with a digit). The keyboard help and the Options key list show them.
- [ ] **Target picker:** after choosing an ability or a thrown item, the player moves a cursor over valid targets (keyboard and mouse), sees the range and area, and confirms or cancels. Invalid targets say why.
- [ ] **Possessed Throw:** thrown items (`usable` leaves them out today, `src/sim/items/index.ts`) can be thrown through the picker.
- [ ] **Possessed Fire:** an adventurer with a ranged weapon (ETH-208) shoots a target chosen with the picker.
- [ ] Respects `prefers-reduced-motion`. Works at tablet width.
- [ ] UI tests for the row, the keys and the picker. Check it in `npm run dev` with no console errors.

## Notes
- The sim side already exists: `PlayerActionCommand` queues any parsed `ActionRequest`, and ETH-037 makes casting a normal action. This item is UI only; if it needs a sim change, raise it first.
- `describePlayerAction` (`src/sim/ai/possession.ts`) should name the ability in the log line.

## Log
- 2026-12-04: Created when ETH-037 was split (M4 plan with Nate). Possessed throwing was an M3 follow-up idea (ETH-195).
- 2026-12-04: Also covers possessed firing of the ranged weapons from ETH-208.
