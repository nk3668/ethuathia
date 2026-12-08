---
id: ETH-204
title: "Mistcaller talent trees: Wellspring, Pyre and Undertow"
type: content
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-198, ETH-209, ETH-218, ETH-219]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-07
---

## Summary
The Mistcaller's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Wellspring:** heals over time on one ally, then several. Capstone: a spring on the floor that heals allies standing in it
- **Pyre:** fire damage: bolts, burns, area fire, a fear from fire
- **Undertow:** water control and protection: chill, root, push back, a water ward

## Acceptance criteria
- [x] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [x] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [x] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [x] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [x] Codex, tooltip and log text for every node and ability
- [x] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- Names confirmed by Nate (2026-12-04).
- Balance waits for the M4 capstone (ETH-146).
- Uses ETH-218's conditional modifier (Fuel the Blaze) and status removal (Purify, Cleansing Spring). Wellspring needs ground zones (ETH-209).
- Smoke runs use ETH-217's `--talents random:40` flag, so land ETH-217 first or field explicit builds.

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): the shared mechanics moved to ETH-218, and this item now depends on it instead of on ETH-200 and ETH-201.
- 2026-12-05: Now also depends on ETH-219 (ground zone follow-ups from the ETH-209 review): Wellspring needs faster tile targeting, and any Pyre or Undertow zone that hits everyone in it needs the friendly-fire fix.
- 2026-12-07: Implemented on `eth-204-mistcaller-trees` (cut from `eth-198-mistcaller-class`): 3 talent trees (`Wellspring`, `Pyre`, `Undertow`), 39 nodes (13+13+13), 75 spendable points (25+25+25), and 12 tree abilities (`src/content/mistcallerAbilities.ts`, `mistcallerNodes.ts`, `mistcallerWellspring.ts`, `mistcallerPyre.ts`, `mistcallerUndertow.ts`), plus `turnsStatuses` and `addZoneEffects` support on `AbilityModGrant` (no `STATE_VERSION` or `SAVE_VERSION` bump). Verified `npm run check` (210 files, 2568 tests), `npm run validate:content` (0 problems; `talent tree: 18, talent: 242, ability: 80`), `npm run build`, 20-seed T0 identity check (`--compare origin/main`: 0 deltas, 20/20 matching hashes), solo `--class mistcaller --talents random:40` (13/20 wins = 65.0%, 0 stuck), and 3-party `--classes vanguard,mistcaller,outrider --talents none;random:40;none` (20/20 wins = 100.0%, 0 deaths, 1 stuck on seed 20). Moved to `pending-review`.
- 2026-12-07 (review fixes): Addressed review findings on `eth-204-mistcaller-trees` (rebased onto `eth-198-mistcaller-class` after `ACT_TEND_ALLY` + epic/test fixes): added optional `status` selector to `statusWouldLand` (`Searing Brand` checks `status.feared`, `Grasping Tide` checks `status.rooted`); unified `addZoneEffects` across `scaledEffect`, `zonePolarityOf`/`harmfulToCaster`, and `landing` AI checks; added `radius: 'sight'` (`Font of Life` hits everyone in sight and renders `'Everyone in sight'`); added `bySelf` support on `StatusModGrant` (`Shield of Ice` grants `+1` armor only while `status.warded` applied by the caster holds); added `{ kind: 'mpLeft', atLeast: 3 }` reserve to `Fireburst`, `Grasping Tide`, and `Chill Mist`; fixed `Cleansing Spring` text, Codex `+1 turn` singularization, and `docs/design/m4-classes.html`; and added coverage in `test/sim/mistcallerTrees.test.ts`, `test/sim/mistcallerAbilities.test.ts`, and `test/ui/mistcallerText.test.ts`. Verified `npm run check && npm run validate:content && npm run build` (211 test files, 2571 tests, 0 content problems, `vite build` clean), 20-seed T0 identity check (`--compare origin/main`: 0 deltas, 20/20 matching hashes), solo `--class mistcaller --talents random:40` (18/20 wins = 90.0%, 2 deaths, 0 stuck), and 3-party `--classes vanguard,mistcaller,outrider --talents none;random:40;none` (20/20 wins = 100.0%, 0 deaths, 0 stuck).
- 2026-12-07 (Claude review): Merged `eth-198-mistcaller-class` (which holds main at 54db912) into `eth-204-mistcaller-trees`; two conflicts (`abilities.ts` checker keeps both the `statusWouldLand` and `fallenAlly` checks, the Codex ability renderer keeps the singular "tile" and the "Everyone in sight" radius). Nate's rulings: Shield of Ice restored to the approved design (Water Shield also leaves the ally Fortified, +1 armor, through `addEffects`, 8 turns to match the Ward; it stays if the Ward breaks early, since a status can't follow another's lifetime), so the `bySelf` statusMod support was dropped (schema, `stats/talents.ts`, Codex text, tests, design page). The MP reserves on Fireburst, Grasping Tide and Chill Mist were approved by Nate on 2026-12-07. Added a Stoked test that checks the Burning tick damage (5 a turn at rank 3) and a schema rejection test for `turnsStatuses` without a turns grant. Verified `npm run check` (222 files, 2660 tests), `npm run validate:content` (0 problems; `talent tree: 18, talent: 242, ability: 81`), `npm run build`, 20-seed T0 identity check (`--compare 54db912`: 0 deltas, 20/20 matching hashes), solo `--class mistcaller --talents random:40` (18/20 wins = 90.0%, 2 deaths, 0 stuck) and 3-party `--classes vanguard,mistcaller,outrider --talents none;random:40;none` (20/20 wins = 100.0%, 0 deaths, 0 stuck).
- 2026-12-07: Done. Verified by Claude (check 2660); merged on Nate's word in PR #195.
