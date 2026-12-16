---
id: ETH-253
title: "Stratum 7: The Hollow Court (vast fortress, Danger 19 to 25, the relic floor)"
type: content
status: in-progress
priority: P2
milestone: M5.5
epic: dungeon-gen
size: L
depends_on: [ETH-230, ETH-250, ETH-252, ETH-254]
created: 2026-12-10
updated: 2026-12-16
---

## Summary
Stratum 7 of The Underfold, **The Hollow Court**: `floor.fortress_vast` (112x56), floors 19 to 25, the dungeon's bottom with the relic; new families Sworn and Umbral. Monsters: Oathshield (`Π`), Oathblade (`Δ`), Vow-keeper (`Λ`, Rite of absolution cleanse), Dusk-stalker (`i`). Mini-boss: The Unsworn Castellan (`Π`, tanky, hits very hard; guard 2 oathshields, 2 vow-keepers, 1 oathblade). Deep encounter profile: budget 2.2.

## Why
Part of the second dungeon (ETH-230); see [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawn (harpooner above) and encounter profile from the page.
- [ ] Four new monsters with hint, description and Codex text; the mini-boss with tier 3 loot and the boss mark; its placement on the last floor (no stairs down) checked, as for the Vigil-Keeper.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Page label "231g". Size L: split or confirm size M before starting, then set `ready`.

- ETH-315 review (2026-12-15): the Deepkin Wickhound (omega, a fast skirmisher at Danger 18 to 26) nearly duplicates the planned Dusk-stalker, so differentiate them at spec time.
- Deepkin (ETH-315, Nate 2026-12-15): ETH-315 added six shared Deepkin wanderers (family.deepkin) to this stratum's ecology at weight 1 and removed its dangerCap. When you replace the ecology, keep deepkin as a 0.3 edge family (or your own monsters must cover every Danger 19 to 25 with at least 4 drawable); test/content/deepkin.test.ts enforces the coverage.
- From ETH-252 (2026-12-16): the page gives the Black Fathoms (stratum 6) an Oathshield edge spawn from this stratum. ETH-252 left it out because the Oathshield didn't exist yet. Add `oathshield: 0.3` to the Fathoms ecology `tagWeights` (`src/content/underfoldStrata.ts`) when you build the Oathshield.
- From ETH-252 and ETH-320 (2026-12-16): adventurers now react to `status.feared` (they flee for its duration, then are Resolved), and fleeing gives up on a faster foe that keeps them in range (`AiMemory.futile`). Keep both in mind for any fast or fear-casting Court monsters.
## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-15: Replanned to M5.5 Wave 6 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 6 with ETH-138 (lane A, branch eth-253-hollow-court off m55-wave-6, worktree .claude/worktrees/eth-253). The spec confirms size M or splits it; split parts stay in Wave 6.
