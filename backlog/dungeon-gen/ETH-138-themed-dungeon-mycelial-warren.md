---
id: ETH-138
title: "Stratum 1: The Mycelial Warren (caves, Danger 1 to 3)"
type: content
status: in-progress
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-232, ETH-254]
created: 2026-11-23
updated: 2026-12-16
---

## Summary
Stratum 1 of The Underfold, **The Mycelial Warren** (caves (`floor.caves`, 72x36), floors 1 to 3, Danger 1 to 3): root tunnels lit by fungus where the floor gives under your boots, built from Vermin, Mossfolk and Fungi. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: Mulch-wallow (`o`, tanky brute) and Threadlurker (`y`, binding thread ability). Mini-boss: Elder Brightcap (`F`, tanky, passive spore cloud, guard 4 to 6 spore puffs).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold`: floor type caves (`floor.caves`, 72x36), floors 1 to 3, Danger 1 to 3, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [ ] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [ ] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 1 of 7. Page label "231a". Needs caves (ETH-232), the skeleton (ETH-230) and the boss mark (ETH-254).

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 1 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder.
- 2026-12-15: Replanned to M5.5 Wave 6 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 6 with ETH-253 (lane B, branch eth-138-mycelial-warren off m55-wave-6, worktree .claude/worktrees/eth-138).
