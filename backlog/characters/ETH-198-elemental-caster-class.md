---
id: ETH-198
title: "The Mistcaller: a fifth class, an elemental caster with heal-over-time, fire and water trees"
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-160]
created: 2026-12-04
updated: 2026-12-05
---

## Summary
A new casting class. Its three talent trees are a healing tree built on heals over time, a fire tree and a water tree. It is the guild's second healer: the Lorekeeper stays the best healer (direct and area heals, resurrection), and this class heals by keeping heals over time running on the party ahead of the damage.

## Why
Nate (2026-12-04): "Let's make another casting class that has a healing specialization talent tree for casting heal of times. Its other trees should be like Fire casting and Water casting, I'll let you name them." It gives the party a second support pick with its own healing style, and a caster that deals damage, which the guild doesn't have.

## Names (confirmed by Nate, 2026-12-04)
- **Class: Mistcaller.** Fire meets water and makes mist.
- **Wellspring** (healing): heals over time on one ally, then on several. Later nodes make them last longer or tick harder, and add a small burst when one ends early. The capstone is a lasting spring on the floor that heals allies standing in it.
- **Pyre** (fire): damage and burns. Single-target bolts, burning damage over time and area fire. A taste of control (a fear from fire).
- **Undertow** (water): control and protection. Chill (slow), root, push back, a water ward, and cold damage that slows.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): lore, attributes and growth, kit, starting abilities, default tactics and unlock
- [ ] Class definition in `src/content/classes.ts`: attributes and growth, kit and upgrade kit, trinket, stamp and class default tactics (likely Healer · Back line)
- [ ] 1–2 starting abilities from the ability engine (ETH-037), including its minor heal over time, each with ability tags. Its spells cost MP as well as having cooldowns
- [ ] Unlocked through the town like the other classes (default: a Guild Hall node; settle in the spec)
- [ ] Its three talent trees are ETH-204
- [ ] Codex, tooltip and log text for the class and every ability
- [ ] The harness can field it (`--class`, `--classes`), and the T0 identity check passes with it unowned

## Notes
- Original names and lore only (`CLAUDE.md` §9, clean-room).
- The Lorekeeper's trees are Mending, Hexcraft and Insight (ETH-203), not elemental, so the two casters don't overlap.
- Its heals over time need the heal-over-time status from the status-effects work in M4 (ETH-199).
- Adding a fifth class touches the tests that list the classes (`test/sim/starterClasses.test.ts`, `test/meta/smithyKit.test.ts`, `test/meta/classUnlocks.test.ts`), the Smithy text that lists each class's kit pieces (`src/content/town/smithy.ts`), and new kit, Tier-1 upgrade and trinket items. The Codex, Prepare and the harness `--class` flags already handle any class.
- **Owner:** Claude, unless Nate gives this item and ETH-204 to Gemini as its fourth M4 item (decided later).

## Log
- 2026-12-04: Created from Nate's request during M4 planning.
- 2026-12-04: Nate confirmed the names Mistcaller, Wellspring, Pyre and Undertow. Trees split out to ETH-204.
- 2026-12-04: M4 plan: a possible fourth Gemini item with ETH-204; until then Claude's. Its starting abilities stay in this item (ETH-205 covers the other four classes).
- 2026-12-05: Stage 2 decided by Nate: the Mistcaller's trees (ETH-204) are approved as drawn. There is no default talent build: recruits roll theirs (ETH-217). The class still needs its default tactics.
