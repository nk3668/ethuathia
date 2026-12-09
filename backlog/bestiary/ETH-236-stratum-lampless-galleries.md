---
id: ETH-236
title: "Stratum: The Lampless Galleries - theme, families and five new monsters"
type: content
status: done
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-042, ETH-229]
created: 2026-12-08
updated: 2026-12-09
---

## Summary
The Old Delve's second stratum gets its theme from the M5 design page (`docs/design/m5-foes.html`):
name, flavor, Codex entry and an ecology that favors Delvers, Constructs, Tunnel beasts and Bogkin.
It replaces ETH-229's second placeholder stratum and adds the Delver sapper (area blast), Delver
pickman (hits hard), Shoring-post brace (tanky), Seam-crawler (fast, bleeding bite as a passive)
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
- 2026-12-09: Started (in-progress). Spec and questions written; waiting for the go-ahead before building.
- 2026-12-09: Built. T0 identity (20 seeds, new monsters and new ecology switched off, paired against main debc21b): all 20 state hashes identical. Smoke run with everything on (30 seeds, party 2, vs main): 30/30 victories, 0 deaths, 0 caps, stuck runs 7 vs 8 on main (no new stalls). Full 
pm run check green (the soak, workerHost, runSummary and headless tests timed out once under parallel load and pass alone).

## Spec

### Files and defs that change
- `src/content/strata.ts`: only the middle stratum's entry. Keep the id `stratum.middle_workings` (it is stored in `RunState.dungeon.strata`, so renaming it would break loaded runs and need a migration for no gain). Change its `name` to "The Lampless Galleries", its `description` (the page's flavor: "The miners' own tunnels. Their lanterns went out, and something fed on the light.") and `hint`, and its `ecology` (below). `floorType` stays unset (Hewn Halls, as the dungeon). `miniBoss` stays unset (ETH-041).
- New `src/content/galleryMonsters.ts` with the five `defineMonster` calls, imported from `src/content/index.ts` (`starterMonsters.ts` is already ~370 lines, so five more defs go in their own file). The slate hound def itself does not change.
- `src/content/monsterAbilities.ts`: two new abilities, `ability.m_satchel_charge` (a `blastAbility`) and `ability.m_snuff_light` (a `hexAbility`).
- `src/content/statuses.ts`: one new status, `status.snuffed` (see the moth).
- `families.ts` is untouched (all four families exist; ETH-235 fixes the typo there).
- Tests that count monsters, abilities or statuses (found by running the suite). `docs/design/m5-foes.html` only if a number or name here departs from it.

### The five monsters (DIFFICULTY_PHILOSOPHY §8.1 and §8.2)
Reference: a Danger 6-8 brute is HP 16-24, damage 3-4, accuracy 2, evasion 1, armor 1-2, speed 95-105, threat 5-7. Existing deep entries sit lower (Clinker automaton 15 HP, damage 3, armor 2; Fetid stalker 11 HP), so I stay near those.

| Monster | Role / family | Danger | HP | Dmg | Acc | Eva | Armor | Speed | MP | Weight | Threat | Tags |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Delver sapper | caster / Delvers | 5 / 6 / 10 | 12 | 1 | 2 | 1 | 0 | 95 | 6 | 4 | 5 | small_folk |
| Delver pickman | brute / Delvers | 5 / 6 / 10 | 10 | 4 | 2 | 0 | 0 | 100 | none | 5 | 6 | small_folk |
| Shoring-post brace | brute / Constructs | 6 / 7 / 11 | 24 | 2 | 1 | 0 | 4 | 75 | none | 3 | 7 | construct |
| Seam-crawler | skirmisher / Tunnel beasts | 5 / 7 / 11 | 12 | 2 | 2 | 2 | 0 | 115 | none | 5 | 6 | beast |
| Lamp-eater moth | caster / Tunnel beasts | 6 / 7 / 11 | 10 | 1 | 2 | 2 | 0 | 100 | 4 | 4 | 6 | beast |

- Sapper (caster, 65-80% HP): 12 HP, melee damage 1, no armor. Its only attack is the blast, so it follows the caster rules: `act.blast_area`, then `act.keep_distance` while it recovers, melee when cornered. No free bolt.
- Pickman ("hits a lot, folds fast"): 10 HP (about half a baseline brute), damage 4 (top of the band), no armor, plain brute rules, no ability. One big number in exchange for durability, like the Cavern brute.
- Golem ("armor 4, very slow, outlast it"): 24 HP, damage 2, armor 4 (above the 1-2 band, deliberately, per the page), speed 75 (§8.2 specialists: slower, 75-85), evasion 0, `statusResist +50` like the Clinker, construct tag so no corpse. Never high HP, armor, evasion and speed together. Armor 4 may make it very hard for weak parties: left for the ETH-166 / capstone balance pass, not tuned here.
- Seam-crawler (skirmisher, 75-85% HP, speed 110-125): 12 HP, speed 115, evasion 2, damage 2, standard skirmisher rules (falls back after a hit, flees below 40%).
- Moth (caster, 65-80% HP): 10 HP, speed 100, evasion 2, MP 4 (two hexes at cost 2).
- Glyphs and colors: sapper `q` #d99a5b, pickman `P` #b48ad0, golem `M` #a67c4e, Seam-crawler `x` #7fb0a0, moth `m` #e8e2b0 (none clash with an existing glyph and color pair; I will check). Each def has an original `description` (Codex lore), `hint` (undiscovered Codex line) and a sentence on its ability. Log lines come from the ability, trigger and status engines (ability description, status name, trigger text); I will check each reads cleanly in the AI and combat log.

### Abilities, the status and the passive
- Sapper blast: `blastAbility({ id: 'ability.m_satchel_charge', name: 'Satchel charge', damage: 3, range: 5, radius: 1, mp: 3, cooldown: 5, hint: 'A fizzing satchel arcs over the crew and bursts on the stone.' })`. ETH-042's blast hits the target and every foe within 1 tile of it, never allies. MP 3 of a pool of 6 gives two charges before it runs dry (MP recovers only while no foe is in sight). It costs MP and has a cooldown, as `monsterCostProblems` requires.
- Moth hex: `hexAbility({ id: 'ability.m_snuff_light', name: 'Snuff the light', effect: 'Snuffs the light around the nearest adventurer in sight within 5 tiles', status: 'status.snuffed', turns: 5, range: 5, mp: 2, cooldown: 6, tags: ['control', 'ranged'] })`. No damage.
- New status: `status.dazzled` (sight -3, stacking extend) is already the Lantern cap's blind, and the page calls the moth a different effect. So I add `status.snuffed` ("Snuffed": sight -5, `stacking: 'refresh'`, harmful, glyph `-` #6b6b73). It reuses the `sight` modifier (stat floor is 0 in `statIds.ts`), so no engine change: just the def, its tooltip and Codex text, and a log check. Fallback if you prefer no new status: reuse dazzled for longer (question 3).
- Seam-crawler bleed: an existing mechanic. `status.bleeding` exists (1 HP a turn, stacks to 5) and the Fetid stalker already uses the same trigger pattern for poison: `bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' }] }] }`. No new code. It has no `abilities`.

### Stratum ecology, the slate hound and edge spawns
Today spawn is by Danger band, and a stratum ecology can only filter or weight by tag or family key, never per monster (`monsterWeightAt`, `src/sim/combat/monsters.ts`). The stratum's ecology becomes `tagWeights`: `delvers`, `constructs`, `tunnel_beasts` and `bogkin` at 1.5 (main, the same style as today's 1.5), and `vermin`, `mossfolk`, `fungi`, `restless_dead` and `giants` at 0.3 (edge: the page's 30%, applied to the families that border it). The slate hound moves because Tunnel beasts are boosted here; ETH-235's S1 ecology owns cutting it from the Outworks (it must weight or deny `tunnel_beasts` there). Nothing falls to weight 0, so all 20 existing monsters and the five new ones stay reachable (ETH-143).
Limitation: weights are per family, so the page's per-monster table is only approximated. Family edges let Mossling, Gloam rat, Pit badger and Spore puff (all Danger max 4 or 5, which the page says are S1 only) appear on early S2 floors at 30%, and let the Crypt sentinel or Cavern brute appear because their families are in the edge list. Exact per-monster edges need a small engine change (question 1).

### Save and STATE_VERSION
None. No new `RunState` field, the stratum id is unchanged, and new monsters, abilities and the status are content ids only. A loaded run needs no migration. STATE_VERSION stays 52.

### Tests
- `test/content/galleryMonsters.test.ts` (new): all five defs are registered and valid; the sapper has a blast and the moth a hex (`isBlastAbility`, `isHexAbility`) and both cost MP and recover; the pickman, golem and Seam-crawler have no `abilities`; the Seam-crawler's bundle applies `status.bleeding`; stats sit in the ranges above.
- Spawn: `monstersForDanger(6, stratum ecology)` includes all five; Delvers, Constructs and Tunnel beasts outweigh Vermin; the stratum def has the page's name, flavor and weights.
- Sim, hand-built map and fixed seed: the sapper's blast damages two adjacent adventurers and not an ally, then waits out the cooldown; the moth snuffs the nearest adventurer (sight drops by 5, returns after 5 turns); a Seam-crawler hit leaves a bleeding stack.
- Existing guards stay green: `reachabilityProblems()`, `validateContent`, Codex tests, and the ARCHITECTURE §11.6 contract guards (new status and abilities are picked up by them).

### Harness plan
1. T0 identity (20 seeds, paired against main debc21b) with the five monsters switched off (excluded from pools) and the stratum's old ecology restored: 0 state-hash differences. The new ecology itself moves spawn rolls, so identity is checked with it temporarily off, not on the final tree.
2. Smoke run with everything on: `npm run sim -- --seeds` a few (about 10), checking no crash, stall or stuck run, and that all five monsters appear. No T1-T3 tuning; that belongs to the M5 capstone.

## Questions
1. **Edge spawns, per family or per monster?** Family weights approximate the page's table but let a few S1 monsters (Mossling, Gloam rat, Pit badger, Spore puff) leak into S2 at 30%. The exact table needs per-monster weights. Recommendation: add the monster's own id to `ecologyTagsOf`, so an ecology can weight one monster by id (a one-line sim change plus a schema check). ETH-235 needs the same, so it should land once and be shared; otherwise accept the family-level approximation and let the capstone tidy it. I recommend the one-line shared change, made by whichever item merges first.
2. **T0 identity with an ecology change.** Changing the stratum ecology necessarily changes spawns, so the final tree can never be hash-identical to main. Recommendation: run T0 as planned (new monsters and new ecology off, 20 seeds, 0 diffs) as the guard that the plumbing is neutral, then rely on the smoke run for the on state.
3. **A new `status.snuffed` for the moth, or reuse dazzled?** Dazzled is the Lantern cap's effect and is the only existing sight status. Recommendation: the new status (sight -5, 5 turns, refresh), so the two monsters stay distinct and every ability keeps a different effect, as the page promises.
4. **Golem armor 4.** The page asks for it, but §8.1 puts the band at 1-2 and early parties deal little damage. Recommendation: ship armor 4 as the page says and let ETH-166 tune it; if you want a safer first number, armor 3.

### Answers (Nate, relayed 2026-12-09) and what was built
1. Edge spawns are per monster. ETH-235's commit "monster ids as ecology keys" (cfbd2af) was cherry-picked, not rewritten. The middle stratum's ecology is now llowTags = the core family keys (delvers, constructs, tunnel_beasts, bogkin) plus the edge monster keys, tagWeights core families 1.5 and edge monsters 0.3 (moss_tender, ashmite_swarm, bone_gnawer, lantern_cap, tuskback_boar, crypt_sentinel, cavern_brute, sablewing_swarm); everything else is cut. ETH-235's own S1 entry had not landed when this was written, so the S2 entry uses the pattern the coordinator described; compare on merge. tuskback_boar is ETH-235's monster; its key is harmless until it exists.
2. stratum.middle_workings kept; STATE_VERSION unchanged (52).
3. New status.snuffed (sight -5, refresh).
4. Brace armor 4 as specced.
- Rename: "Shoring-post golem" became "Shoring-post brace" (monster.shoring_post_brace) because golem is on the clean-room banned-name list in test/content/bestiary.test.ts. The design page is updated to match.
- Test bounds changed: bestiary count bound 22 to 25 (expect a one-line conflict with ETH-235), the on-hit status set now includes status.bleeding, the no-corpse list gains the brace and the corpse count is 16.
- 2026-12-09: Done. Orchestrator verified: npm run check green (2827 tests), 10-seed smoke 10/10 victories, no turn caps. Review fixes: moth text agrees with its stats; allowTags is the shared cut rule for both strata.
