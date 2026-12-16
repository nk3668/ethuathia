---
id: ETH-253
title: "Stratum 7: The Hollow Court (vast fortress, Danger 19 to 25, the relic floor)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-250, ETH-252, ETH-254]
created: 2026-12-10
updated: 2026-12-16
---

## Summary
Stratum 7 of The Underfold, **The Hollow Court**: `floor.fortress_vast` (112x56), floors 19 to 25, the dungeon's bottom with the relic; new families Sworn and Umbral. Monsters: Oathshield (`Π`), Oathblade (`Δ`), Vow-keeper (`Λ`, Rite of absolution cleanse), Dusk-stalker (`i`). Mini-boss: The Unsworn Castellan (`Π`, tanky, hits very hard; guard 2 oathshields, 2 vow-keepers, 1 oathblade). Deep encounter profile: budget 2.2.

## Why
Part of the second dungeon (ETH-230); see [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawn (harpooner above) and encounter profile from the page.
- [x] Four new monsters with hint, description and Codex text; the mini-boss with tier 3 loot and the boss mark; its placement on the last floor (no stairs down) checked, as for the Vigil-Keeper.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Page label "231g". Size L: split or confirm size M before starting, then set `ready`.

- ETH-315 review (2026-12-15): the Deepkin Wickhound (omega, a fast skirmisher at Danger 18 to 26) nearly duplicates the planned Dusk-stalker, so differentiate them at spec time.
- Deepkin (ETH-315, Nate 2026-12-15): ETH-315 added six shared Deepkin wanderers (family.deepkin) to this stratum's ecology at weight 1 and removed its dangerCap. When you replace the ecology, keep deepkin as a 0.3 edge family (or your own monsters must cover every Danger 19 to 25 with at least 4 drawable); test/content/deepkin.test.ts enforces the coverage.
- From ETH-252 (2026-12-16): the page gives the Black Fathoms (stratum 6) an Oathshield edge spawn from this stratum. ETH-252 left it out because the Oathshield didn't exist yet. Add `oathshield: 0.3` to the Fathoms ecology `tagWeights` (`src/content/underfoldStrata.ts`) when you build the Oathshield.
- From ETH-252 and ETH-320 (2026-12-16): adventurers now react to `status.feared` (they flee for its duration, then are Resolved), and fleeing gives up on a faster foe that keeps them in range (`AiMemory.futile`). Keep both in mind for any fast or fear-casting Court monsters.
## Spec
Drafted 2026-12-16 (phase 1, before any build). Items marked Q# wait on the Questions below.

### Size
**Confirm M, no split.** The work is one stratum def, one family pair, four monsters, one unique and one small new ability kind (the cleanse), the same shape as ETH-252 (M, five monsters plus a fear rule). A split would not give independent parts: the boss's guard needs the Vow-keeper, the Vow-keeper needs the cleanse kind, and the stratum def needs all of them to pass the guard tests. The only separable piece (the cleanse kind plus `act.absolve_ally`) cannot merge alone with a user of it, and a second lane in this wave would just collide on `monsters.ts`, `index.ts` and the stratum def. One builder, one PR. The riskiest part (cleanse kind and its AI action) is built and tested first inside the item.

### Player-visible behavior
- The Underfold's last stratum, **The Hollow Court**, becomes a sealed citadel: `floor.fortress_vast` (112x56, 40 small rooms, doors on nearly every mouth), floors 19 to 25 (Danger 19 to 25), 3 to 4 floors. Two new families: **Sworn** (living zealots: Oathshield, Oathblade, Vow-keeper) and **Umbral** (the Dusk-stalker).
- The relic lies on the last floor, the dungeon's bottom. That floor has **no stairs down**; the **Unsworn Castellan** stands at the relic with its guard (2 oathshields, 2 vow-keepers, 1 oathblade). Taking the relic completes the Recover-the-relic contract and starts the walk out through all 21 to 25 floors.
- Vow-keepers undo the party's control: **Rite of absolution** strips every harmful status from one ally (stun, slow, snuff, fear, hobble and so on). A party built on stuns must kill the keepers first. Codex text and the AI trace say so ("absolving Oathblade of Stunned").
- The Black Fathoms (stratum 6) gains the Oathshield as a 0.3 edge spawn from below (it was left out by ETH-252).
- Codex: four monsters, the Castellan, two families, the cleanse ability, all with hint, description and the default tiers (1 / 3 / 10; the unique uses `UNIQUE_KILL_TIERS`). Log lines: the cleanse reads "Vow-keeper absolves Oathblade (Stunned, Hobbled)" through the standard cast log.

### Stratum def (`src/content/underfoldStrata.ts`, STRATUM_HOLLOW_COURT, plus one line in the Fathoms)
- `floorType: 'floor.fortress_vast'` (already defined by ETH-250).
- `ecology.allowTags: ['sworn', 'umbral', 'harpooner', 'deepkin']` (family keys through `familyKey`, harpooner by monster key as the Salt stratum does), `tagWeights: { sworn: 1.5, umbral: 1.5, harpooner: 0.3, deepkin: 0.3 }`. Drops the placeholder families (delvers, restless_dead, constructs, giants) and the `deepkin: 1` weight. `test/content/deepkin.test.ts` line 85-89 currently asserts Court weight 1: update it to 0.3 for both.
- **Coverage (ETH-315 rule): at least 4 drawable at every Danger 19 to 25.** Sworn and Umbral alone give 3 to 4 (Oathshield 19+, Oathblade 20+, Vow-keeper and Dusk-stalker 21+), so Danger 19 and 20 depend on the Harpooner (17 to 24) and the six Deepkin (rust-tusk to 23, vault-shell to 25, cinder-gnats to 23, wickhound 18 to 26, unraveller 19 to 27, plinth-colossus). Counted by test at each Danger. If a Danger falls under 4, the fix is the Danger minimums of the new monsters, not a heavier edge weight.
- `miniBoss`: `monster.unsworn_castellan`, guards oathshield x2, vow_keeper x2, oathblade x1 (fixed counts).
- `encounters` stays `deepEncounters(2.2, 0.6, 0.15, 0.08)`.
- Fathoms def: add `oathshield: 0.3` to `allowTags` and `tagWeights`, and fix its header comment. `fathoms.test.ts` has an exact-ecology assertion to update. The Oathshield Danger min 19 keeps it out of the Fathoms' floors 16 to 18 on the shortest layout, but it can draw on the Fathoms' later floors (Danger 19 to 22), where it fights on dry patches; it has no swimmer tag, so it never starts in water and the existing walker-in-water guards stay green. Note the cross-stratum change on the Fathoms test.
- Two families in `src/content/families.ts`: `family.sworn` (plural Sworn, glyph Pi) and `family.umbral` (plural Umbral, glyph i, see Q2).

### Monsters (`src/content/courtMonsters.ts`, new, exported from `src/content/index.ts`)
Stats are the page's numbers checked against DIFFICULTY_PHILOSOPHY section 8.1/8.2; threat is a first guess for ETH-166.

| Monster | Glyph | Role | Danger min / peak / max | HP / dmg / acc / ev / arm / spd | Notes |
|---|---|---|---|---|---|
| Oathshield | Pi | brute | 19 / 20 / 27 | 66 / 8 / 3 / 0 / 7 / 75 | stuns 1 turn on hit (Q2 B). weight 3, threat 24 |
| Oathblade | Delta | brute | 20 / 22 / 28 | 50 / 12 / 4 / 1 / 3 / 95 | no tricks, hits hard. weight 3, threat 24 |
| Vow-keeper | Lambda | support | 21 / 22 / 28 | 48 / 5 / 3 / 1 / 2 / 90, mp 10 | `ability.m_rite_of_absolution`, cooldown 5, mp 2. weight 2, threat 20 |
| Dusk-stalker | i | skirmisher | 21 / 22 / 29 | 46 / 10 / 4 / 5 / 0 / 125 | see Q2. weight 3, threat 20 |

- All four are `sworn` or `umbral`, no `swimmer`. Vow-keeper `mp: 10` pays five casts (the validator requires `mp >= ability mp`, and monster MP never regenerates, so the keeper runs dry on a long fight: a feature, and the Codex says so).
- Section 8 checks: the Oathshield stays under the "no high HP + high armor + high evasion + high speed" rule (evasion 0, speed 75); the Dusk-stalker has HP 46 against the skirmisher guideline of 75 to 85% of a brute at its band, so it sits at the top of that range, not above.
- Differentiation from the Deepkin (ETH-315 note): see Q2 (Dusk-stalker vs Wickhound) and Q3 (Oathshield vs Vault-shell, which is nearly the same stat line: 62 / 6 / arm 6 / spd 70 and Danger 16 to 25).

### The cleanse kind (new, small engine addition)
No monster can cleanse today (`removeStatus` exists as an effect and `hasStatus` as a `useWhen` condition, both used by Mistcaller and Lorekeeper abilities, but the monster AI has no action for it). Mirrors ETH-042's ward/spur pattern:
- `src/content/monsterAbilityKinds.ts`: `isCleanseAbility` (target ally, a `removeStatus` effect with `which: 'harmful'` to `other`). It carries the existing `buff` tag so `roleAbilityProblems` in `monsters.ts` accepts a support with it, and `isSpurAbility` is narrowed to exclude cleanse (as it already excludes ward), so each ability belongs to exactly one kind.
- `src/content/monsterAbilities.ts`: `cleanseAbility(spec)` builder next to `wardAbility`; `ABILITY_M_RITE_OF_ABSOLUTION`: target ally in sight within 4 tiles, `removeStatus { which: 'harmful' }` (all, no `max`), `useWhen: [[{ kind: 'hasStatus', statuses: HARMFUL_PARTY_CONTROLS }]]` with the list built from the harmful statuses the party can put on a monster (stunned, hobbled, rooted, chilled, snuffed, dazzled, faltering, feared, drowsy, queasy, taunted, poisoned, burning, bleeding); `prefer: ['lowestHp']`; costs MP and has a cooldown (validation: "cleanses for free" problem line added to `monsterCostProblems`).
- `src/sim/combat/roleSpells.ts`: `ACT_ABSOLVE_ALLY` (`act.absolve_ally`), the same shape as `ACT_WARD_ALLY` (`readyAbility(ctx, 'buff', isCleanseAbility)`), registered with the other role actions; `src/ui/codex/behaviorText.ts`: "frees kin of curses and holds" (the line, exact wording at build).
- Rules: **the Vow-keeper lists its own `rules`** (support rules with `act.absolve_ally` first, ahead of mend), not `SUPPORT_RULES`. That keeps every existing support monster's saved `ai.rules`, and so the Old Delve state hash, untouched. A template that changes a keeper's role falls back to the role rules, which is fine.
- It does not cleanse the keeper itself (`notSelf`) and does not remove Resolved or any beneficial status (`which: 'harmful'`; Resolved is `harmful: false`).

### Mini-boss: The Unsworn Castellan (`src/content/uniqueMonsters.ts`, appended)
`monster.unsworn_castellan`, family sworn, glyph Pi with the boss mark, tags `small_folk`, brute, `handPlaced`, `unique`, `boss`, `codexTiers: UNIQUE_KILL_TIERS`, no ability. Stats 150 / 15 / 4 / 0 / 7 / 85 (about 2.3x an Oathshield's HP, 1.9x the Oathblade's damage: "tanky, hits very hard"; Tidemarshal is 100 / 13), danger 23 / 24 / 25, weight 1, threat 45. Tier 3 loot comes from `MINI_BOSS_LOOT_TIER` through the hook.
- **Placement on the last floor (no stairs down).** `postAnchor()` in `src/sim/combat/miniBoss.ts` already falls back from `stairsDown` to `goal` (the relic) to the far end; the Vigil-Keeper's last Old Delve floor uses the same path and is tested in `buriedVigil`/`uniques`. So no code change is planned, only a measurement. The real risk is geometry: the relic lands in a 3x3 to 6x5 cell (9 to 30 tiles), and the boss plus 5 guards need 6 free dry tiles inside `POST_RADIUS` 6 (a 13x13 tether box); doors on `Terrain.Floor` are walkable for the step count, so the group can spill into adjacent cells but must be inside the box. A 3x3 relic cell with 8 free tiles is just enough; a bare corridor end is not.
- Test (below) places the boss and guards on 40 seeds on the last floor. If any seed comes up short, the fix is in `miniBoss.ts` (widen the box on a fortress or let the fallback pull from the keep), which changes shared placement code: that moves this item to High with a T0 recheck and I will ask before building it.
- Also check where gen puts the relic when the keep, which normally holds the stairs down (`gen.stairs keep: 1`), has no stairs: if the relic lands in the keep (a big hall of 18x10) the boss stands in the open and the guards have room; if it lands in a cell they are packed in doorways. Either is acceptable if all 6 are placed; the test reports which.

### Edge cases
- **Relic floor and the walk out.** The Court's last floor has no stairs down, and the party reaches the relic through the same fortress doors, then walks back up 20 to 24 floors. Nothing about up-travel changes. The return trip already scales (`encounterSurge`: Danger window `bottomDanger - 2 .. bottomDanger`, here 23 to 25, drawn from every non-handPlaced def, not the stratum ecology, so Court monsters and Deepkin appear in the surge but the Castellan never does: `handPlaced`). Underfold uses `OLD_DELVE_ENCOUNTERS` surge (window 2, countMul 1.1, templateBonus 0.1); leaving that alone, tuning is ETH-166.
- **Recover the relic on the Underfold.** The contract already targets the bottom floor of whichever dungeon; the Court being last is already how the placeholder worked. The test asserts the relic exists on the last Court floor in 20 seeds and that the Castellan stands within `POST_RADIUS` of it.
- **Adventurer fear and futile flight (ETH-252, ETH-320).** No Court monster casts fear, so the fear rule is not exercised. The Dusk-stalker (spd 125) and Dusk-stalker-like fast pursuers do trigger the futile-flee path (`AiMemory.futile`: flight gives up on a foe that keeps them in range). One sim test: an adventurer at low HP in a corridor with a Dusk-stalker gives up fleeing and fights, with no turn-cap loop. Smoke watches stuck events and turn caps for the known ETH-319 and ETH-320 seeds (3, 8, 10, 17) and any new one.
- **Cleanse and Resolved.** Cleansing a feared monster does not give Resolved (Resolved only follows the status's own `then`); not a loop risk. A keeper with no harmful ally in sight does nothing (the `hasStatus` condition fails; the trace says why).
- A keeper cleansing "all debuffs" also removes a boss-fight Taunt: Taunt is a `harmful` status, so the party's taunts are undone. Intended ("answers a party built on controllers") and in the Codex text.
- Bonus sections (M5.6) later attach to selected floors including this stratum; nothing here touches them. The Oathshield being a 0.3 edge in the Fathoms is the page's design.

### Affected systems
Content only plus the cleanse kind: `src/content/{courtMonsters.ts (new), families.ts, uniqueMonsters.ts, monsterAbilities.ts, monsterAbilityKinds.ts, monsters.ts (cost problem line), index.ts, underfoldStrata.ts}`, `src/sim/combat/roleSpells.ts` and wherever role actions register, `src/ui/codex/behaviorText.ts`, `docs/design/m55-deep.html` (glyph/stat notes, Oathshield and Dusk-stalker identity, Castellan numbers), `docs/VISUAL-DESIGN.md` section 4.6 if the glyph table lists the new letters (as ETH-252 updated it), `backlog/INDEX.md`, this file.
- **Save impact: none expected, no `STATE_VERSION` bump (currently 58).** New defs are content keyed by id; the keeper's rules ride on its def; no new state fields. I will stop and ask if a bump turns up.
- Section 11.6 guards: the `Effect`-kind guard is untouched (no new effect kind); the Codex probes and `tools/content-reachability.ts` (ETH-143) cover new monsters by kind; the cleanse kind needs `monsterAbilityKinds` and behaviorText coverage in the tests that already iterate the kind predicates (check `test/content/monsters*.test.ts`); unique-once covers the Castellan.

### Tests
- `test/content/hollowCourt.test.ts` (new): the four monsters in `family.sworn` / `family.umbral`; roles; no swimmer; Danger bands; stat ordering (Oathshield highest armor and HP of the four, Oathblade highest damage, Dusk-stalker fastest) and differentiation from the Vault-shell and Wickhound per Q2/Q3; only the keeper has an ability and it is a cleanse that costs MP and has a cooldown; glyph uniqueness and Greek font coverage (both weights), `i` unique among Latin glyphs; the Castellan is handPlaced, unique, boss, tier 3; the stratum: floor type, ecology exact, weights (harpooner and deepkin 0.3, no placeholders), guards 2/2/1, at least 4 drawable at every Danger 19 to 25.
- `test/sim/hollowCourt.test.ts` (new, fixed seed, hand-built map, `withoutClassAbilities()` and `monsters: false`): (a) a keeper next to a stunned and hobbled Oathblade casts Rite of absolution and both are gone, then not again until the cooldown, and never when no ally is afflicted; (b) the keeper's trace line names `act.absolve_ally`; (c) the Dusk-stalker passive (Q2) applies on hit; (d) low-HP adventurer vs a Dusk-stalker gives up the flight (futile) and fights; (e) the last Court floor places relic, Castellan and all 5 guards on 40 seeds (reporting where the relic fell: keep or cell); (f) Oathshields draw on the Fathoms only from Danger 19.
- `test/content/deepkin.test.ts` (Court weight 1 -> 0.3), `test/content/fathoms.test.ts` (exact ecology), `test/content/bestiary.test.ts` (regular monster cap 55 -> 59; the Castellan is `handPlaced`), `test/sim/monsterActions.test.ts` (an `act.absolve_ally` block next to `act.ward_ally`).

### T0 plan (Old Delve must stay identical)
- `npm run sim -- --seeds 20` on the Old Delve against the base branch: 0 hash diffs. None of the new defs is in the Old Delve ecology, the keeper's rules are on its own def, the shared `SUPPORT_RULES` is untouched, and role actions only register. Any diff means a shared list changed by mistake.
- Do not add `family.sworn`/`family.umbral` to any non-Court `allowTags` other than the Fathoms oathshield edge.

### Underfold smoke plan
- 20 seeds on the Underfold against the base branch, with the spawn report: every Court monster spawns (the keeper casts at least once, via the cast log or trace), the Castellan appears on every run that reaches the last floor, the relic is taken on some. Report victories, wipes, turn caps and stuck events next to the base: turn caps must not rise beyond the known seeds. No balance claim; ETH-166 tunes. Run on a clean tree and with scratch files prefixed `e253-` (the shared output file bit ETH-252).

### Peer-review priority: High
It meets the High list on three counts: (1) a new monster AI rule action and ability kind (`act.absolve_ally`, `isCleanseAbility`) on the shared monster AI/ability engine; (2) the boss placement on the dungeon's final floor and the relic goal, with a possible change to shared `miniBoss.ts`; (3) it changes the Fathoms ecology and the expected values of existing tests (deepkin, fathoms, bestiary). The Vow-keeper rules and the last floor are the parts a second harness should read first.

## Questions for Nate
1. **Dusk-stalker vs the Wickhound.** The page's stalker (HP 48, dmg 10, ev 5, spd 125, Danger 21 to 29) is almost the Wickhound (HP 42, dmg 9, ev 4, spd 125, Danger 18 to 26), a fast skirmisher with no tricks.
   - A. Give the stalker a passive on-hit: `status.snuffed` for 3 turns (view shrinks by 5 tiles; from the lamp-eater moth), using the same trigger bundle as the Anvil crab and Needlefin school. The "lampless dark" flavor becomes mechanical: the party fights half-blind, spotters and ranged builds suffer. Stats trimmed to HP 46 so it is not strictly tougher.
   - B. Stats only: evasion 7, HP 40, damage 11, speed 125 (a glass cannon you cannot hit), no passive.
   - C. Drop it and give Umbral a different second shape later (the family then has no monster here).
   - Recommendation: A. It is the cheapest real difference (existing status, existing trigger pattern, Codex text writes itself) and it ties the Umbral family to light, which is its theme. B only moves numbers, C leaves the Umbral family with no member.
2. **Oathshield vs the Vault-shell.** The page's Oathshield (HP 66, dmg 8, arm 6, spd 75, Danger 19 to 27) is the Vault-shell (HP 62, dmg 6, arm 6, spd 70, Danger 16 to 25) plus 4 HP and 2 damage.
   - A. Armor 7, a slightly higher speed, and no other change, with the Codex text making it the Court's shield wall: the numbers separate them a little, the role comes from the Castellan's guard and being Sworn (fights beside Vow-keepers, which cleanse what the party puts on it).
   - B. A passive on-hit **Shield-bash**: `status.hobbled` is the crab's, so use `status.stunned` for 1 turn (a "hold the door" knock), at lower damage (6) and a Danger-sensitive threat. A real difference, but a stun from a brute every few hits is a lot of lockdown for the party and stun is also what the keeper cleanses; needs a smoke check.
   - C. Give it a `guarded`-style ability on allies (Hold the line: `status.guarded` on an adjacent ally). The guard mechanic exists, but `guards: true` may only redirect blows aimed by adventurers at other adventurers (I did not verify monster use), so it could need engine work.
   - Recommendation: A, with the numbers 66 / 8 / arm 7 / spd 75 and the Codex framing. The Sworn identity is the combination (shield wall plus cleansers plus a hard hitter), which is the page's intent ("will hold the door until it is the only thing left standing"); a stun or guard mechanic is an engine risk in the final stratum, better as a later pitch.
3. **How big should the cleanse be?** The page's Rite of absolution cleanses all debuffs from one ally.
   - A. New ability kind `isCleanseAbility`, one role action `act.absolve_ally`, on the Vow-keeper's own rules (no role rules change). Page-faithful, about 80 lines plus tests.
   - B. Reuse the spur kind (a `buff` on an ally) with a removeStatus effect and no new action: it would fire on the wrong condition (the spur's `engaged` and lacks-status trigger), so the keeper would cleanse a healthy ally.
   - C. Drop the cleanse for a plain mend or ward (page deviation, answers no controllers).
   - Recommendation: A. B gives the wrong behavior, C throws away the stratum's lesson ("break the vow-keepers before any control effect is spent"). A on the keeper's own rules keeps T0 safe.
4. **Castellan numbers.** The page says only "tanky, hits very hard". Proposal: 150 / 15 / arm 7 / spd 85, Danger 23 to 25.
   - A. As proposed (about 2.3x an Oathshield's HP).
   - B. Lighter (120 / 14 / arm 6 / spd 90), expecting ETH-166 to raise it.
   - C. Heavier (190 / 17 / arm 8 / spd 80).
   - Recommendation: A, in line with how the Tidemarshal (100 / 13) and Old Ironbole (110 / 8) scale. It is a first guess; ETH-166 owns the tuning.

## Answers (Nate, 2026-12-16)
- Q1 A: Dusk-stalker snuffs on hit (`status.snuffed`, 3 turns, view -5), HP 46.
- Q2 B (against my recommendation): the Oathshield stuns on a hit, `status.stunned` for **1 turn** (armor stays 7, HP 66, damage 8, speed 75). It cannot become lockdown: a stun ends into `status.steadied` for 6 turns, which blocks another stun, so at most 1 turn in 7 per target; Status resistance can also shrug it off whole. The Vow-keeper cleanses its own allies (monsters), never adventurers, so there is no conflict with it. An adventurer cleanse can remove it: the Runeward self-cleanse (`removeStatus` which harmful) works, but the stun is 1 turn long, so it is mostly moot. Codex text states "stuns for 1 turn, then Steadied for 6".
- Q3 A: new cleanse ability kind (`isCleanseAbility`) and `act.absolve_ally`, on the Vow-keeper's own rules.
- Q4 A: Castellan 150 / 15 / armor 7 / speed 85, Danger 23 to 25.
- Pitches not taken now.

### Pitches (optional, not in scope)
- **Umbral second member** (a Court-only shade that is drawn to light sources, "Candle-thief": takes a lantern or torch and the party fights in the dark). The Umbral family has one monster here.
- **Castellan's last oath**: when the Castellan falls, its guard's remaining Vow-keepers lose their MP (the order "unsworn" as well). A theme beat, tiny code on the boss rally hook.
- **Look-alike glyphs**: `i` (Dusk-stalker) and `iota` (Needlefin school, Fathoms) are close in the Fathoms' later floors if Danger overlap ever lets an Umbral edge in; and Pi / Delta / Lambda read alike to Latin `n`/`A`/`V` at small sizes. Cue-free for now; a non-colour cue is a later UI idea.

### Off-story notes (not filed or fixed)
- `underfoldStrata.ts` header comment still says the theme items "replace each stratum's ecology"; the Warren, Cisterns and Kilns still use `underfoldPlaceholderFloorId` or are partial. ETH-138 (Wave 6, lane B) and ETH-139 handle them; I did not touch that file's other strata.
- Section 8.2 says a skirmisher's HP is 75 to 85% of a brute's; the page's Dusk-stalker and the Wickhound both sit near 100%. Left as the page has it; ETH-166.
- `deepkin.test.ts` encodes "Fathoms 0.3, Court 1" as one exact expectation; it will have to move with this item (listed above).

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-15: Replanned to M5.5 Wave 6 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 6 with ETH-138 (lane A, branch eth-253-hollow-court off m55-wave-6, worktree .claude/worktrees/eth-253). The spec confirms size M or splits it; split parts stay in Wave 6.
- 2026-12-16: Spec written (phase 1, no code): size confirmed M, no split; four questions for Nate (Dusk-stalker, Oathshield, cleanse scope, Castellan numbers); peer-review priority High.
- 2026-12-16: Nate answered Q1 A, Q2 B (1-turn stun on hit, Steadied window), Q3 A, Q4 A; phase 2 build started (local commits only).
- 2026-12-16: Built (9e45110). npm run check green (headless.test.ts timed out under load, passes alone). T0 on the Old Delve vs m55-wave-6 (20 seeds): all hashes identical, no spawn change. Underfold smoke (20 seeds) vs merge-base 1722412: victories 14 -> 14, wipes 5 -> 5, turn caps 1 -> 1 (seed 8, known), stuck events 493 -> 498 (+1.0%), no new death causes; new spawns: dusk_stalker 340, oathshield 339, vow_keeper 314, oathblade 269, unsworn_castellan 14 (one per run that reached the bottom). The relic and the Castellan with all 5 guards were placed on the last floor on 40 seeds (test/sim/hollowCourt.test.ts), so miniBoss.ts is unchanged. No STATE_VERSION bump.
- 2026-12-16: Review minors fixed: the Rite's status list now holds every harmful status (weakened, exposed, silenced, salted, frail, shaken added; a content test fails on any harmful status left out), isCleanseAbility requires which harmful, stalker and stun tests tightened, Rite tests for the lower-HP clean ally, notSelf and the recovering trace line. npm run check green (3586 tests); T0 vs m55-wave-6 (20 seeds): all hashes identical.
- 2026-12-16: Done, pending merge. Verified at 0f13fb8 (merged with m55-wave-6 aad7a74 and 86a642d): npm run check green (3586 tests; headless and soak pass alone after load timeouts in the orchestrator's run); T0 on the Old Delve vs m55-wave-6, 20 seeds: all hashes identical, no spawn change (builder and orchestrator); Underfold smoke 20 seeds vs merge-base: victories 14 -> 14, wipes 5 -> 5, turn caps 1 -> 1, stuck events +1.0%. Fresh review: no important findings, 5 minors fixed in 0f13fb8. PR into m55-wave-6; peer-review High, awaiting Nate.
- 2026-12-16: Merged into m55-wave-6 as #276 (5d5ff81). Nate waived the outside peer review (High) and gave the go-ahead.
- 2026-12-16: Wave 6 closed (ETH-253 #276, ETH-138 #277). Next: M5.5 Wave 7 = ETH-319 + ETH-323.
