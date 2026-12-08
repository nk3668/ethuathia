---
id: ETH-228
title: Monster abilities on the ability engine, with MP and cooldowns so monster healing runs out
type: feature
status: idea
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-037, ETH-199]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
Monsters cast through the same ability engine as adventurers (ETH-037): abilities with tags, targeting, use-when conditions, cooldowns and MP, plus the statuses from ETH-199. The hard-coded monster powers (`bolt`, `mend` and `bolster` in `src/content/monsters.ts`, used by `act.cast_bolt`, `act.mend_ally` and `act.bolster`) move onto it. Monster healing then has a cost: a mender that runs out of MP, or waits on a cooldown, stops healing.

## Why
- **M5's new monsters need it.** Casters and monsters with special abilities, uniques, the themed mini-bosses and elite traits (ETH-041, ETH-042, ETH-052) are all built from abilities. Hard-coded powers per monster don't scale.
- **It breaks the M4 stalemates.** ETH-146 found that almost every non-win for parties of 3–4 is a turn cap. The cause is a brute in a corridor that a Grave cantor (mend 6), Gloomchanter (4) or Moss tender (3) heals every turn, with no limit, while only the front hero can reach it. Nate (2026-12-08): if monsters run out of resources and can't heal any more, they won't have infinite health.
- One engine for both sides keeps tags, tooltips, Codex text and the trace consistent (`CLAUDE.md` §5.2: options name ability tags).

## Acceptance criteria
- [ ] Monster defs list abilities (by id) instead of the `bolt` / `mend` / `bolster` fields. Monsters have an MP pool where they need one; templates and elite traits can add abilities or MP.
- [ ] The monster AI chooses among its abilities through the engine's use-when conditions and cooldowns, within the monster's role behavior (ETH-040). The trace names the ability and why.
- [ ] **Finite healing:** monster heal abilities cost MP, have cooldowns, or both, and monster MP regenerates slowly or not at all. The Codex and the monster tooltip show the ability, its cost and its cooldown, and the log says when a monster is out of MP ("The Grave cantor's chant falters: it is spent").
- [ ] Adventurer abilities that drain MP, or Controller effects such as silence, now work on monster casters. Add them where an existing ability's text implies it; new ones belong to M5 content items.
- [ ] **Stage 1, the port:** the existing powers move onto the engine with no MP cost and no cooldown. T0 (20 seeds) matches main.
- [ ] **Stage 2, the costs:** add MP and cooldowns. Report the turn-cap count for party 3 and party 4 before and after (progressed, 100 seeds, the ETH-146 runs). The M4 baseline is 29% (fresh) and 25.5% (progressed) for party 4. Change no other difficulty numbers. ETH-166 balances.
- [ ] Fixed-seed sim tests on a hand-built map: a mender runs dry, and a cooldown stops a heal. Content validation checks ability references. Codex and §11.6 guards are extended for monster abilities.

## Notes
- Monster MP regeneration and the costs are tuning: pick a starting value, record it, and leave the rest to ETH-166.
- Out of scope: new monsters (ETH-042), uniques and mini-bosses (ETH-041), elite traits (ETH-052).

## Log
- 2026-12-08: Created in M5 planning with Nate. It is M5's foundation item (wave 1).
