---
id: ETH-237
title: "Stratum: The Buried Vigil - theme, families and five new monsters"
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
- 2026-12-09: Started (in-progress). Spec and questions written; waiting for the go-ahead before building.

## Spec

### Files and defs that change
- `src/content/strata.ts`: only the third stratum's entry. Keep the id `stratum.lower_workings` (stored in `RunState.dungeon.strata`). New `name` "The Buried Vigil", `description` (page flavor: "A sealed hall under the mine, where something was kept and the keepers never left." plus a sentence on its feel), `hint`, and the ecology below. `floorType` stays unset (Hewn Halls), `miniBoss` stays unset (ETH-041). Also tidy the placeholder comment above the strata.
- New `src/content/vigilMonsters.ts` with five `defineMonster` calls, imported from `src/content/index.ts` (same pattern as `galleryMonsters.ts`).
- `src/content/monsterAbilities.ts`: two abilities, `ability.m_regret_chill` (a `hexAbility`) and `ability.m_warding_rite` (a `wardAbility`).
- `src/content/statuses.ts`: one new status, `status.faltering` (accuracy -2, `stacking: 'refresh'`, harmful, tag `debuff`). No existing status touches accuracy (weakened is damage, exposed is armor), so the page's "saps one adventurer's aim" needs one. `status.warded` already exists for the lector.
- `families.ts` untouched (`family.restless_dead` exists). The crypt sentinel def is untouched: it already leaves the early floors because ETH-235's S1 ecology cuts `restless_dead` and ETH-236's S2 lists it as a 0.3 edge. The "move" is finished by giving S3 the family at 1.5.
- `docs/design/m5-foes.html` only if a number or name departs from it (a banned-name check: "wight", "wraith", "lich" are banned; none of my names use them).

### The five monsters (DIFFICULTY_PHILOSOPHY section 8.1, 8.2)
Reference: Danger 8-10 brute is HP 16-24, damage 3-4, accuracy 2, evasion 1, armor 1-2, speed 95-105, threat 5-7. Existing S3 entries sit lower (Basalt giant 23 HP / dmg 3 / armor 2, Cavern brute 16 HP), so I stay near them. All are family `family.restless_dead`.

| Monster | Role | Danger | HP | Dmg | Acc | Eva | Armor | Speed | MP | Weight | Threat | Tags | Glyph |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Vigil warden | brute | 8 / 9 / 14 | 26 | 3 | 2 | 0 | 4 | 75 | none | 3 | 9 | undead | `A` #7f93ad |
| Cairn-axeman | brute | 8 / 10 / 15 | 14 | 5 | 3 | 0 | 0 | 95 | none | 3 | 10 | undead | `X` #c9824a |
| Weeping shade | caster | 8 / 10 / 16 | 13 | 1 | 2 | 3 | 0 | 100 | 6 | 3 | 9 | undead | `s` #9fb8d6 |
| Vigil lector | support | 9 / 10 / 16 | 15 | 1 | 1 | 1 | 1 | 95 | 8 | 3 | 9 | undead | `L` #d6c98a |
| Rattling choir | swarm | 7 / 9 / 14 | 6 | 2 | 2 | 2 | 0 | 105 | none | 5 | 6 | undead, swarm | `c` #cfd4d9 |

- Warden (tanky, "armor 4, high HP, plain halberd"): HP 26, armor 4 (above the 1-2 band, per the page, same call as the Shoring-post brace), speed 75 (section 8.2 specialist), evasion 0, `statusResist +40` like the other deep dead. Never high HP, armor, evasion and speed together. No ability.
- Cairn-axeman (hits hard, "the hardest single blow in the Old Delve"): damage 5 (pickman is 4, Basalt giant 3), HP 14, armor 0, evasion 0, plain brute rules. No ability.
- Shade (caster): HP 13, damage 1, evasion 3, MP 6 (three hexes at cost 2, then dry). Its only action is the hex, with melee when cornered; no free bolt. `statusResist +40`.
- Lector (support): HP 15, damage 1, MP 8, the ward costs 3 so it casts twice. Role `support`, so the ETH-042 ward action (`act.ward_ally`, or whatever the factory wires) applies. It never heals or buffs, so it is a different support from the Grave cantor.
- Choir (swarm): HP 6, damage 2, speed 105, `sharesTile: true` like the other swarms; tags `undead` and `swarm`. No ability.
- Corpses: `undead` and `swarm` are in `NO_CORPSE_TAGS`, so none of the five leaves a corpse.
- Each def gets an original `description`, `hint` and ability sentence. Log lines come from the ability, status and trigger engines; I will check each reads cleanly.

### Abilities and the status
- Shade: `hexAbility({ id: 'ability.m_regret_chill', name: 'Chill of regret', effect: "Casts a chill of regret on the nearest adventurer in sight within 5 tiles, throwing off their aim", status: 'status.faltering', turns: 5, range: 5, mp: 2, cooldown: 4, tags: ['debuff', 'ranged'], hint: ... })`. No damage.
- Lector: `wardAbility({ id: 'ability.m_warding_rite', name: 'Warding rite', amount: 6, turns: 8, mp: 3, cooldown: 5, hint: ... })`. The factory targets an ally in sight within 4 tiles who is fighting and has no ward, which is what the Vigil-Keeper's lectors will do in ETH-041.
- `status.faltering` ("Faltering": accuracy -2, refresh, glyph `o` #a89bd0). Description: "Aim thrown off by a grieving chill: -2 accuracy. Reapplying refreshes the duration."

### Stratum ecology and edge spawns
Same rule as ETH-235/236 (`allowTags` closed list plus `tagWeights`, a monster key replaces its family's weight):
- `allowTags`: `restless_dead` (family key), `giants` (family key), `sablewing_swarm` (monster key, the page's "Vermin (bats)", so no other Vermin leaks in), `clinker_automaton` and `shoring_post_brace` (edge monster keys, the page's "Constructs (deep)").
- `tagWeights`: `restless_dead` 1.5, `giants` 1.5, `sablewing_swarm` 1.5, `clinker_automaton` 0.3, `shoring_post_brace` 0.3.
- This replaces today's placeholder (`giant` 1.5, `undead` 1.5 by tag, nothing cut). Everything else is cut here, so the crypt sentinel is S3 main (and S2 edge via ETH-236), and the new dead are S3 main. S2's edge list already carries crypt_sentinel, cavern_brute and sablewing_swarm; no new S2 edges for the new monsters (the page lists none).
- ETH-143 reachability: every existing and new monster spawns somewhere (Cavern brute and Basalt giant: giants; sablewing; sentinel; Grave cantor; Shroudweaver: restless_dead).

### Save and STATE_VERSION
None: no new `RunState` field, stratum id unchanged, new defs and the status are content ids only. STATE_VERSION stays 52.

### Tests
- `test/content/buriedVigil.test.ts` (new, modeled on `galleryMonsters.test.ts` and `weepingOutworks.test.ts`): stratum name, flavor, ecology shape (closed allowTags, 1.5 and 0.3 weights, no zero weights); the five defs are registered and valid; only shade and lector have `abilities` (`isHexAbility`, `isWardAbility`, both cost MP and recover); warden, axeman, choir have none; stats in the ranges above; `monstersForDanger(d, stratum.ecology)` for d 7 to 12 includes the new monsters from their Danger minimums and excludes Vermin other than the sablewing and every Delver, Fungi, Bogkin and Tunnel beast.
- `test/sim/buriedVigil.test.ts` (new, hand-built map, fixed seed): the shade's hex puts `status.faltering` on the nearest adventurer (accuracy drops by 2, ends after 5 turns) and not on one that has it; the lector wards a fighting ally once, then waits out the cooldown, and does not ward a lone idle ally.
- Changed tests: `test/content/bestiary.test.ts` count bound `18-28` becomes `18-33` (title too); `test/sim/corpses.test.ts` no-corpse list gains the five new ids and the corpse count stays 19 (all five new monsters leave none); any test pinning `lower_workings` ecology tag weights (found by running the suite).
- Existing guards stay green: `reachabilityProblems()`, `validateContent`, Codex tests, ARCHITECTURE section 11.6 contract guards (the new status and abilities are picked up).

### Harness plan
1. T0 identity (20 seeds, paired against the base commit) with the five monsters and the new S3 ecology switched off (old ecology restored): 0 state-hash differences.
2. Smoke run with everything on (about 10 seeds, party 2): no crash, stall or stuck run, and all five monsters appear. No T1-T3 tuning (M5 capstone, ETH-166).

## Questions
1. **Accuracy debuff as a new status.** No status lowers accuracy. Recommendation: add `status.faltering` (accuracy -2, 5 turns, refresh) as above, rather than reuse weakened (damage) or exposed (armor), so the shade keeps its own effect as the page promises. Adventurer accuracy values are small, so -2 may be harsh: I will check against the hit formula and report before building.
2. **Axeman damage 5.** The page says "hardest single blow in the Old Delve" and section 8.1 puts the Danger 8-10 band at 3-4. Recommendation: damage 5 with HP 14 and no armor, and leave tuning to ETH-166. A safer first number is 4 (ties the pickman).
3. **Constructs (deep) in S3.** The page lists the family but its table gives S3 only Clinker automaton and the brace as edges. Recommendation: edges only at 0.3 by monster key, as above, not the whole family at 1.5, so S3 stays "few, heavy foes". Say if you want the family boosted.
4. **Glyphs.** `A`, `X`, `s`, `L`, `c` are free among monsters. The status glyph `o` is only a map badge. OK, or do you want different letters?

### Answers (Nate, relayed 2026-12-09) and what was built
1. New status.faltering, accuracy -2. Checked the hit formula (hitChance: 70% plus 5% per point of accuracy over evasion, 5% to 95%): -2 is 10 points of hit chance, and Danger 8-10 monsters sit at evasion 0-3, so it is a real but not crippling debuff and I kept -2 (not -1).
2. Cairn-axeman damage 5.
3. Deep Constructs as two edges only: clinker_automaton and shoring_post_brace at 0.3 by monster key.
4. Glyphs A, X, s, L, c and status badge o as specced.
- Built as specced. Placeholder comment in strata.ts updated. m5-foes.html needed no change (all names, bands and families match).
- Tests: bestiary bound 18-28 became 18-33; the no-corpse list gained the five ids and the corpse count stays 19.
- Harness: T0 identity (20 seeds, new monsters at weight 0 and the old S3 ecology restored, paired against c544f8c): all 20 state hashes identical. Smoke (10 seeds, party 1, new content on): 10/10 victories, 0 deaths, 0 turn caps, stuck runs 2 vs 3 on base. npm run check green (241 files, 2849 tests).
- 2026-12-09: Done. Review nits fixed (faltering text says 10 points, trailing newlines). Off-story notes: the sim report has no per-monster spawn counts, so the smoke run cannot confirm all five monsters appear (a spawn-count section would help); S3 has a small pool at Danger 7 (choir, sentinel, sablewing, Cavern brute), a pacing note for ETH-166.
