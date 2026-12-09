---
id: ETH-237
title: "Stratum: The Buried Vigil - theme, families and five new monsters"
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
The Old Delve's third stratum gets its theme from the M5 design page (`docs/design/m5-foes.html`):
name, flavor, Codex entry and an ecology that favors the Restless dead, Giants, deep Constructs and
bats. It replaces ETH-229's third placeholder stratum and adds the Vigil warden (tanky),
Cairn-axeman (hits hard), Weeping shade (accuracy debuff), Vigil lector (wards an ally) and
Rattling choir (swarm).

## Why
Nate approved the page's strata on 2026-12-08 and asked for one item per stratum. See `CLAUDE.md` §6.

## Acceptance criteria
- [ ] The stratum def carries the page's name, flavor line, families and edge spawns; the crypt
      sentinel moves here as the page says.
- [ ] Five new monsters with stats from `docs/DIFFICULTY_PHILOSOPHY.md` §8.1, Codex text, glyphs and
      log lines. Only the shade and the lector have abilities (ETH-042's hex and ward actions).
- [ ] Every monster the stratum lists can spawn there (ETH-143 reachability passes).
- [ ] T0 identity (20 seeds) with the new monsters switched off; smoke run with them on.

## Notes
- The mini-boss (the Vigil-Keeper, kept warded by lectors) is ETH-041's, so ETH-041 follows this item.

## Log
- 2026-12-08: Created when ETH-042 was split (Nate).
