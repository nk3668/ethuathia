---
id: ETH-232
title: New floor types for strata themes - caves, flooded halls and more
type: feature
status: idea
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-006, ETH-229]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
Add floor types beyond `floor.halls`, built from the GenStep pipeline (ETH-006), so a stratum looks and plays differently from its neighbors. Start with the ones the second dungeon's themes need, for example caves (cellular automata), flooded halls (deep water that slows) and a fortress of tight rooms.

## Why
`CLAUDE.md` §6 (Floor variety): caves, mines, flooded floors, fortresses and others. Today every floor is `floor.halls`, so a theme only changes the monsters. Strata (ETH-229) give each floor type a place to live.

## Acceptance criteria
- [ ] Each new floor type is data in `src/content/floors.ts` with its GenStep list, validated at load time, and always connected (the existing connectivity guarantee).
- [ ] Any new terrain (deep water and so on) has movement rules, a glyph and color in `docs/VISUAL-DESIGN.md`, a tooltip, Codex text and a log message. The AI paths around it or through it sensibly.
- [ ] Exploration and stuck detection work on each type: a smoke run per type shows no new stuck or turn-cap runs.
- [ ] Sim tests on fixed seeds; the Old Delve is unchanged unless a stratum opts in.

## Log
- 2026-12-08: Created in M5 planning with Nate (M5.5).
