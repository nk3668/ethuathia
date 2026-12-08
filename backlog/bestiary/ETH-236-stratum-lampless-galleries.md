---
id: ETH-236
title: "Stratum: The Lampless Galleries - theme, families and five new monsters"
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
The Old Delve's second stratum gets its theme from the M5 design page (`docs/design/m5-foes.html`):
name, flavor, Codex entry and an ecology that favors Delvers, Constructs, Tunnel beasts and Bogkin.
It replaces ETH-229's second placeholder stratum and adds the Delver sapper (area blast), Delver
pickman (hits hard), Shoring-post golem (tanky), Seam-crawler (fast, bleeding bite as a passive)
and Lamp-eater moth (shrinks an adventurer's view).

## Why
Nate approved the page's strata on 2026-12-08 and asked for one item per stratum. See `CLAUDE.md` §6.

## Acceptance criteria
- [ ] The stratum def carries the page's name, flavor line, families and edge spawns; the slate
      hound moves to this stratum as the page says.
- [ ] Five new monsters with stats from `docs/DIFFICULTY_PHILOSOPHY.md` §8.1, Codex text, glyphs and
      log lines. Only the sapper and the moth have abilities (ETH-042's blast and hex actions).
- [ ] Every monster the stratum lists can spawn there (ETH-143 reachability passes).
- [ ] T0 identity (20 seeds) with the new monsters switched off; smoke run with them on.

## Notes
- The mini-boss (Foreman Dunmarrow) is ETH-041's; the sapper and pickman are his warband.

## Log
- 2026-12-08: Created when ETH-042 was split (Nate).
