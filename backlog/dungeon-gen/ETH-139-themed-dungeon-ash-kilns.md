---
id: ETH-139
title: "Stratum theme: The Ash Kilns (second dungeon)"
type: content
status: idea
priority: P3
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-133, ETH-042, ETH-229, ETH-231]
created: 2026-11-23
updated: 2026-12-08
---

## Summary
Add *The Ash Kilns* as a high-tier unlockable dungeon (around `depth: 10–14`, starting Danger ~6) set in abandoned underground smelteries filled with high-armor constructs and cinder-kin casters behind brute frontlines.

## Why
Rewards Smithy-upgraded parties and armor-piercing/caster party compositions while demonstrating multi-dungeon Danger curves (`docs/DIFFICULTY_PHILOSOPHY.md` §2 & §3.2).

## Acceptance criteria
- [ ] Clean-room `DungeonDef`, smeltery hall theme, and construct/cinder bestiary entries with full `hint`, description, and Codex support (`ETH-091`)
- [ ] High-Danger curve and high-armor encounter patterns verified in `npm run sim` and `npm run check`

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
