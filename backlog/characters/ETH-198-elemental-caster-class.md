---
id: ETH-198
title: A fifth class - an elemental caster with heal-over-time, fire and water trees
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-160]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
A new casting class. Its three talent trees are a healing tree built on heals over time, a fire tree and a water tree. It is the guild's second healer: the Lorekeeper stays the best healer (direct and area heals, resurrection), and this class heals by keeping heals over time running on the party ahead of the damage.

## Why
Nate (2026-12-04): "Let's make another casting class that has a healing specialization talent tree for casting heal of times. Its other trees should be like Fire casting and Water casting, I'll let you name them." It gives the party a second support pick with its own healing style, and a caster that deals damage, which the guild doesn't have.

## Working names (Claude's proposal; Nate to confirm in the spec)
- **Class: Mistcaller.** Fire meets water and makes mist. Alternative: Tideweaver.
- **Wellspring** (healing): heals over time on one ally, then on several. Later nodes make them last longer or tick harder, and add a small burst when one ends early. The capstone is a lasting spring on the floor that heals allies standing in it.
- **Pyre** (fire): damage and burns. Single-target bolts, burning damage over time and area fire. A taste of control (a fear from fire).
- **Undertow** (water): control and protection. Chill (slow), root, push back, a water ward, and cold damage that slows.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): name, lore, attributes and growth, kit, starting abilities, default tactics, unlock, and the three trees
- [ ] Class definition in `src/content/classes.ts`: attributes and growth, kit and upgrade kit, trinket, stamp and class default tactics (likely Healer · Back line)
- [ ] Starting abilities from the ability engine (ETH-037), including its minor heal over time, each with ability tags
- [ ] Unlocked through the town like the other classes (default: a Guild Hall node; settle in the spec)
- [ ] The class's three talent trees are written as content once the talent engine (ETH-088) exists; that may be its own per-class content item, as for the other classes
- [ ] Codex, tooltip and log text for the class and every ability
- [ ] The harness can field it (`--class`, `--classes`), and the T0 identity check passes with it unowned

## Notes
- Original names and lore only (`CLAUDE.md` §9, clean-room).
- The Lorekeeper's own third tree should not be elemental, so the two casters don't overlap. Proposal: Mending, Hexcraft and Insight (reading the dungeon), which fits its "reads the dungeon" description.
- Its heals over time need the heal-over-time status from the status-effects work in M4.

## Log
- 2026-12-04: Created from Nate's request during M4 planning.
