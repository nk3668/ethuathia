---
id: ETH-235
title: "Stratum: The Weeping Outworks - theme, families and three new monsters"
type: content
status: idea
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-042, ETH-229]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
The Old Delve's first stratum gets its theme from the M5 design page (`docs/design/m5-foes.html`):
name, flavor, Codex entry and an ecology that favors Vermin, Mossfolk, Fungi and Bogkin. It
replaces ETH-229's first placeholder stratum and adds the Shelf beetle (tanky), the Tuskback boar
(hits hard) and the Dustcap (slows one adventurer).

## Why
Nate approved the page's strata on 2026-12-08 and asked for one item per stratum. See `CLAUDE.md` §6.

## Acceptance criteria
- [ ] The stratum def carries the page's name, flavor line, families and edge spawns.
- [ ] Three new monsters with stats from `docs/DIFFICULTY_PHILOSOPHY.md` §8.1, Codex text, glyphs
      and log lines. Only the Dustcap has an ability (ETH-042's hex action).
- [ ] Every monster the stratum lists can spawn there (ETH-143 reachability passes).
- [ ] T0 identity (20 seeds) with the new monsters switched off; smoke run with them on.

## Notes
- The mini-boss (Gran Hollowmoss) is ETH-041's.

## Log
- 2026-12-08: Created when ETH-042 was split (Nate).
