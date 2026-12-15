---
id: ETH-317
title: Gear that eases wading through deep water
type: feature
status: idea
priority: P3
milestone: later
epic: combat-items
size: M
depends_on: [ETH-249]
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Equipment that cuts or removes the deep water movement penalty for its wearer, such as boots or a trinket, so a party can prepare for flooded floors.

## Why
`CLAUDE.md` section 1 (idle decisions matter): the Drowned Cisterns and the Black Fathoms (ETH-137, ETH-252) flood whole floors, and gear lets the player plan for that. ETH-249 makes a move into deep water cost double energy for anyone without the swimmer tag.

## Acceptance criteria
- [ ] At least one wearable item whose property lowers the deep water move cost for its wearer, either to normal cost (makes the wearer a swimmer) or partway (for example 150 instead of 200). Pick during the spec.
- [ ] The property is data on the item (a new `ItemPropertyKind`, an affix or an enchantment; pick during the spec), and goes through ETH-249's move cost hook, not a special case in movement.
- [ ] How the player gets it is decided in the spec: a Smithy starting kit, a dungeon find (possibly from the flooded strata), or both.
- [ ] The AI's equip logic values the property; path costs for the wearer follow it.
- [ ] Codex entry, tooltip and a log line; the §11.6 contract and property guards extended if a new property kind is added.
- [ ] Sim tests on a hand-built water map with a fixed seed; the Old Delve unchanged (T0) when the item is switched off.

## Notes
- Pitched by the ETH-249 spec agent (as "swimming boots or a trinket, as a Smithy kit option"); Nate liked gear that mitigates the water penalty, boots or other equipment (2026-12-14).
- Milestone open: could join M5.5 after ETH-249, or wait for later.

## Log
- 2026-12-14: Created as an idea at Nate's request, from the ETH-249 spec pitches.
