---
id: ETH-052
title: Elite monsters and mini-bosses with better loot
type: feature
status: idea
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-041, ETH-045, ETH-117, ETH-228, ETH-229]
created: 2026-11-17
updated: 2026-12-08
---

## Summary
Elite monsters can appear on any floor with a name prefix and 1–2 traits (e.g. "Venomous", "Swift"). A mini-boss appears every 3 floors (default), often guarding the stairs down. Both drop magic items from a better loot table.

## Why
Regular peaks of danger and reward between floors. See `CLAUDE.md` §6.

## Acceptance criteria
- [ ] Elite traits are data (bundles of modifiers, triggers and ETH-228 abilities) with Codex and tooltip text; an elite's name shows its prefix
- [ ] A mini-boss is placed on the last floor of each stratum (ETH-229), guarding the stairs down: a unique (ETH-041) or an elite version of the stratum's family leader
- [ ] Elites and mini-bosses drop from a better loot table: more affixes, higher rolls, more enchantment, and a chance of an artifact
- [ ] Log lines on engaging and killing an elite or mini-boss
- [ ] Elite frequency is a run parameter, so an Omen can raise it later

## Notes
- Mini-bosses can reuse named uniques or be elite versions of the floor's family leader.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-19: Added ETH-117 (monster templates) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-11-24: Removed ETH-067 from depends_on (elites are M5, Omens M6). The Elite Spawns Omen criterion moved to ETH-067.
- 2026-12-08: M5 planning: wave 3. Mini-bosses move from every 3 floors to the last floor of each stratum (Nate). Depends on ETH-228 and ETH-229.
