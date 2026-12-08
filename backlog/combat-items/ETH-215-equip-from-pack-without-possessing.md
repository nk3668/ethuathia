---
id: ETH-215
title: Equip gear from an adventurer's pack without possessing them
type: feature
status: idea
priority: P2
milestone: M5.1
epic: combat-items
size: M
depends_on: []
created: 2026-12-04
updated: 2026-12-08
---

## Summary
The player can equip, take off or swap gear from any adventurer's pack on their party card during a run, without possessing them. The adventurer carries out the order on their next turn, and the AI leaves the player's choice in place.

## Why
Today the pack on the selected party card (`src/ui/shell/PartyPack.tsx`) can be viewed at any time, but Equip, Take off and Use buttons appear only while the adventurer is possessed (ETH-066). The AI equips only clear upgrades, so tradeoff gear (mail's armor against evasion, an untrained weapon, ETH-211) or a known-cursed item can sit in a pack that the player can see but not use without taking over. Nate (2026-12-04): the player should be able to equip from a character's inventory without possessing them. This fits design principle 1: watching is optional, planning is the game (`CLAUDE.md` §1 and §5.2, where tactics also change mid-run without possession).

## Acceptance criteria
- [ ] The UI sends an equip or take-off order as a sim command; it never changes sim state directly (`CLAUDE.md` §9). The order is carried out as the adventurer's next action and spends that turn, like a possessed equip. It is refused with a reason (a cursed slot, a two-hander over a shield, a dead or absent adventurer), in a tooltip and the log.
- [ ] **The AI respects the choice:** auto-equip doesn't swap a player-equipped item back on its own. Spec question: until the end of the run, until the player clears it, or until a strictly better item appears?
- [ ] **Secrecy:** ordering an unidentified item on uses only known information and leaks nothing hidden (`docs/ARCHITECTURE.md` §11.6). Putting on a cursed item still locks the slot, and the log says so.
- [ ] Works paused and at every speed. A Range-pick weapon swap (ETH-208) and a training note (ETH-035) show in the item's tooltip before the player confirms.
- [ ] Log line and trace text name the order ("Bram puts on the Riveted mail (your order)"), with Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map: the order runs on the next turn, refusals, the AI keeps the choice, secrecy. T0: with no orders given, outcomes match main.

## Notes
- Open question: does Use (potions, scrolls) get the same treatment? Use is more tactical and overlaps with Habits like *Quick to quaff*. Recommend equip and take off first, Use as a follow-up.
- Open question: should an order wait until the adventurer is out of a fight, like the Range-pick swap's no-mid-fight-swap rule (ETH-208)? Recommend no: the player chose to spend the turn.
- Related: ETH-216 (shared inventory) would let the same panel move items between packs.

## Log
- 2026-12-04: Created on Nate's request.
- 2026-12-08: Moved to M5.1 (miscellaneous changes after M5), Nate in M5 planning.
