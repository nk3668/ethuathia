---
id: ETH-202
title: "Reaver talent trees: Carnage, Bloodrage and Dread"
type: content
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-218]
created: 2026-12-04
updated: 2026-12-06
---

## Summary
The Reaver's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Carnage:** area damage: cleave, bleeds
- **Bloodrage:** self-sustain and a berserk buff
- **Dread:** a fear shout and intimidation debuffs

## Acceptance criteria
- [x] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [x] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [x] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [x] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [x] Codex, tooltip and log text for every node and ability
- [x] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- Balance waits for the M4 capstone (ETH-146).
- Uses ETH-218's conditional modifier (Carver, Pain Fuels, Rout, Prey on Fear), self would-fall trigger (Undying Rage) and kill hook that cuts cooldowns (Relentless). No new mechanics of its own.
- Smoke runs use ETH-217's `--talents random:40` flag, so land ETH-217 first or field explicit builds.

## Spec
Plain summary: three trees of 25 to 26 spendable points (76 in all), eleven new abilities (ten cast and one trigger, three of them capstones), one new status (Shaken, only for Hollowed), one new role (Dreadbringer), and two tiny engine additions the design page did not list: `splashOnly` on an ability effect (Cleave must not hit its own target twice) and `hpBelowAdd` on `abilityMod` (Headsman raises Execute's threshold). Everything else is data on the engine as built (ETH-037, 088, 199, 203, 218): conditional modifiers, `cutOnKill`, the self would-fall trigger, `addEffects`, `potencyStatuses`, `cooldownByRank`, `radiusByRank`. Numbers are the page's first drafts (`docs/design/m4-classes.html`, `#tree-reaver`); ETH-146 tunes them. Departures from the page are all under "Open questions".

### Files
- `src/content/reaverAbilities.ts`: the eleven abilities, plus `REAVER_DAMAGE_ABILITIES` (every Reaver ability that strikes or deals damage, listed on each conditional bonus so it reaches ability blows, Nate's rule), `REAVER_STRIKE_ABILITIES` (the ones with a hit roll, for accuracy bonuses) and a `damageBonus(value, when, abilities)` helper like the Outrider's. Named constants for repeated turns (`BELLOW_FEAR_TURNS`, `BERSERK_TURNS`, and so on).
- `src/content/reaverNodes.ts` (the `reaverNode` helper, as `lorekeeperNodes.ts`), `reaverCarnage.ts`, `reaverBloodrage.ts`, `reaverDread.ts`: one tree each, under 300 lines. `reaverStatuses.ts`: Shaken. One import line each in `registries.ts` and `index.ts`.
- Ids: trees `talent_tree.reaver_carnage|bloodrage|dread` (order 0, 1, 2); nodes `talent.reaver_<name>`; abilities `ability.reaver_<name>`; pick-one groups `talent_tree.reaver_<tree>.row3`. Blood Tithe keeps `ability.blood_tithe` and is upgraded through `abilityMod`. A build-less Reaver plays exactly as today.

### Abilities (all martial, 0 MP; numbers from the page)
| Ability | Tags | Target, range | cd | Effects | Use-when | Prefer |
|---|---|---|---|---|---|---|
| Rend | damage, debuff | enemy, 1 | 8 | melee strike; Bleeding 5 turns on a hit | `lacksStatus` Bleeding | strongest |
| Cleave | damage, area | enemy, 1, radius 1 | 10 | melee strike on the target; `damage` 2 + a quarter of Brawn to every other foe in the radius (`splashOnly`, Q1) | `affectedAtLeast` 2 (the target and one neighbor; Q8) | strongest |
| Execute | damage | enemy, 1 | 12 | melee strike with +5 damage | `hpBelow` 30 | nearest |
| Butcher's Sweep (capstone) | damage, area | enemiesAround, radius 1 | 35 | `damage` 5 + a third of Brawn, Bleeding 4 turns, each foe | `foesNear` within 1, 2 or more | none |
| Reckless Swing | damage | enemy, 1 | 6 | melee strike, accuracy −2, damage +4 | `foesNear` within 1, 1 or more | nearest |
| Berserk | buff | self | 25 | Hasted and Emboldened 4 turns (`BERSERK_TURNS`) | (2 or more foes within 1) or (`selfHpBelow` 50 and a foe within 1), both with `lacksStatus` Emboldened | none |
| Undying Rage (capstone) | buff | trigger `selfWouldFall`, `intercept.leaveAt` 1, `oncePerFloor` | 1 | Hasted and Emboldened 4 turns on the holder | automatic | none |
| Menace | debuff | enemy, 4 | 10 | Weakened 5 turns | `lacksStatus` Weakened and `statusWouldLand` (Q7) | strongest |
| Bellow | control, area | enemiesAround, radius 2 | 20 | Feared 3 turns, each foe | `foesNear` within 2, 2 or more, and `statusWouldLand` (2 or more) | none |
| Cowing Blow | damage, control | enemy, 1 | 12 | melee strike; Feared 2 turns on a hit | `hitsAlly` and `statusWouldLand` | hitsAlly |
| Harbinger (capstone) | control, area | enemiesAround, radius 3 | 50 | Feared 4 turns and Weakened 6 turns, each foe | `foesNear` within 3, 3 or more, and `statusWouldLand` (3 or more) | none |

Undying Rage is once a floor with cooldown 1 (Nate's answer to Q3, not the page's cooldown 80). The two area capstones and Cleave's splash use the `damage` effect, so they ignore armor and cannot miss, exactly as the Outrider's Rain of Arrows and Whirling Blades were accepted (Q6).

### Nodes (kind, ranks, what it becomes; gates 0/4/8/13/20)
**Carnage (25)**
- Row 1 (6): Rend (ability). Brute Force (passive, 3): bundle `damage` +1. Serrated Edge (upgrade, 2): Rend `effectTurnsAdd` 2, which lengthens only its one status.
- Row 2 (6): Cleave (ability). Deep Wounds (upgrade, 3): Rend `statusPotencyAdd` 1 per rank (Bleeding's 1 a turn becomes 2, 3, 4 per stack). Bloodied Grip (passive, 2): accuracy +1.
- Row 3 (5): Execute (ability). Hardened (passive, 3): hp +3. Pick one: Wide Arc (Cleave `radiusAdd` 1) or Bite Deep (Cleave `addEffects` Bleeding 3 turns, `splashOnly`).
- Row 4 (7): Headsman (upgrade, 3): Execute `cooldownAdd` −2 and `hpBelowAdd` 5 per rank (35, 40, 45%; Q2). Relentless (passive, 2): `cutOnKill` 2 per rank on Rend and Cleave. Carver (passive, 2): conditional damage +1 per rank against Bleeding (plain blows and every `REAVER_DAMAGE_ABILITIES` id).
- Row 5 (1): Butcher's Sweep (capstone).

**Bloodrage (26)**
- Row 1 (8): Reckless Swing (ability). Thick Blood (passive, 5): hp +3. Thirst (upgrade, 2): Blood Tithe `effectAmountAdd` 1.
- Row 2 (6): Berserk (ability). Pain Fuels (passive, 3): conditional damage +1 per rank while the holder is below 50% HP (`who: 'self'`), plain blows and all damage abilities. Feast (upgrade, 2): Blood Tithe `cooldownAdd` −1 (4 becomes 2).
- Row 3 (4): Iron Gut (passive, 3): statusResist +5. Pick one: Wild Abandon (Berserk `effectTurnsAdd` 2) or Cold Fury (Berserk `addEffects` Steadied for 4 turns, on the Reaver).
- Row 4 (7): Blood for Blood (upgrade, 3): Reckless Swing `cooldownAdd` −1 and `strikeDamageAdd` 1 per rank (cooldown 6 down to 3). Scarred Hide (passive, 1): armor +1. Savagery (passive, 3): accuracy +1.
- Row 5 (1): Undying Rage (capstone).

**Dread (25)**
- Row 1 (7): Menace (ability; also grants the Dreadbringer role, Q5). Heavy Arm (passive, 3): damage +1. Hard Eyes (passive, 3): statusResist +5.
- Row 2 (5): Bellow (ability). Withering Glare (upgrade, 2): Menace `statusPotencyAdd` 0.5 per rank, `potencyStatuses` Weakened (damage −3, then −4, as Twisted Ink). Carrying Voice (upgrade, 2): Bellow `cooldownAdd` −3 per rank and `radiusByRank` [0, 1].
- Row 3 (7): Cowing Blow (ability). Thick Neck (passive, 5): hp +3. Pick one: Rout (conditional damage +2 against Feared, plain blows and all damage abilities) or Hollowed (Menace `addEffects` Shaken, Q4).
- Row 4 (5): Lingering Dread (upgrade, 3): Bellow and Cowing Blow `effectTurnsAdd` 1 per rank (only their Feared). Prey on Fear (passive, 2): conditional accuracy +1 per rank against Feared or Weakened (plain blows and every `REAVER_STRIKE_ABILITIES` id).
- Row 5 (1): Harbinger (capstone).

Point check: every row gate is met from the rows above in each tree, pick-one rows are row 3 with `maxRank` 1, and each tree holds one capstone and 3 or 4 abilities counting it (Carnage 4, Bloodrage 3, Dread 4; the starting Blood Tithe is not counted).

### New mechanics, and where
1. **`splashOnly` (Q1)**: an optional flag on `AbilityEffect` and `AbilityModEffect` (`src/content/abilities.ts`, `talents.ts`, schemas). `runCast` skips the primary target for that effect (`affected` minus `primary`). Needs a strike-bearing `enemy` ability with a radius; `abilityProblems` rejects it elsewhere. Shown as "every other foe" in `describeEffect`.
2. **`hpBelowAdd` (Q2)**: a new `abilityMod` field (percent points per rank). `resolveAbility` sums it into `ResolvedAbility.hpBelowAdd`, and `judgeClause` reads `percent + hpBelowAdd` for `hpBelow` clauses of that ability, capped at 100. Only Execute is granted it. Talent text says "Execute works on foes below 35%". A schema check limits it to abilities that have an `hpBelow` clause (`talentChecks`).
3. **Status Shaken** (`reaverStatuses.ts`): harmful, `accuracy` −1, `stacking: 'refresh'`, glyph and text. Used only by Hollowed (Q4).
4. **Role Dreadbringer** (`tacticsClassRoles.ts`): see Q5.
5. Everything else is reuse: `abilityMod` (`effectTurnsAdd`, `cooldownAdd`, `radiusAdd`, `radiusByRank`, `statusPotencyAdd` with `potencyStatuses`, `strikeDamageAdd`, `cutOnKill`, `addEffects`), bundle `conditional` (Carver, Pain Fuels, Rout, Prey on Fear, with `who: 'self'` and the `status` and `hpBelow` conditions), the `selfWouldFall` trigger, and `removeStatus` is not needed.

### Codex, tooltip and log
- Every ability, status and node has `name`, `description` and `hint` in the game's voice; node text states the exact numbers (the talent renderer prints `abilityMod`, bundles and `describeConditional`). New text: `abilityModText` for `hpBelowAdd` and for `splashOnly` effects; `describeEffect` wording for `splashOnly`; the Codex ability facts show a splash as "every other foe within 1 of the target". Use-when text comes from `usedWhenText`; all clauses used already have `clauseText`.
- Logs reuse `abilityUsed`, `statusApplied`, `abilityTriggered` ("Bram will not fall (Undying Rage)"), `bonusApplied` ("Bram hits the orc for 7 (Carver +1)") and the kill-cut line. No new events.
- Trace: every cast goes through `act.cast_ability` ("Rend: 1 foe without Bleeding, on the orc").

### Tactics fit (ETH-038)
The Reaver defaults to Berserker, Front line, Weakest, and every tree is melee, so all three fit: Berserker charges the nearest foe, Weakest focus feeds Execute, Rend and Reckless Swing are cast by the baseline pass, and Menace and Bellow are `debuff` and `control` abilities the baseline casts in its usual tag order. Dread also gets its own role (Q5).

### Tests (fixed seed, hand-built maps)
- `test/content/reaverTrees.test.ts`: three trees, orders 0 to 2; totals 25, 26, 25; gates reachable; one capstone and one pick-one pair (row 3, maxRank 1) per tree; ability counts; every node has `hint` and `description`; every `abilityMod` names a Reaver ability; `fullTreeBuild` legal and `rollRecruitBuild(40)` clean over many seeds; the role grant is on a `maxRank` 1 node.
- `test/sim/reaverAbilities.test.ts`: per ability, one test where its use-when holds and the cast resolves (numbers at Brawn 14: Cleave splash, Sweep, Execute's +5, Reckless Swing's −2 and +4) and one per clause that fails and the AI does not cast: Rend on a Bleeding foe; Cleave with a lone foe; Execute at 30% (not), 29% (yes); Berserk with 1 foe at 60% HP (not), at 49% (yes), 2 foes (yes), while already Emboldened (not); Menace on a Weakened foe or a Resolved/immune one; Bellow with 1 foe, 2 foes, out of radius, all Resolved; Cowing Blow on a foe not hitting an ally; Harbinger with 2 and 3 foes; Undying Rage keeps the Reaver at 1 HP once on a floor, then not again on that floor, and fires while Stunned; Butcher's Sweep with 1 and 2 adjacent. Each checks cooldown, status turns and RNG draw count against the text.
- `test/sim/reaverTalents.test.ts`: ranks multiply (Brute Force, Thick Blood); Serrated Edge, Deep Wounds (potency per stack), Wide Arc, Bite Deep (splash only, not the target), Headsman 35/40/45% edge cases (thresholds 34 and 35) and cooldown, Relentless cuts Rend and Cleave only, Thirst and Feast on Blood Tithe, Pain Fuels at 49% and 50% HP, Carver, Rout and Prey on Fear apply to plain blows and to named abilities and not to the wrong status, Wild Abandon and Cold Fury exclude each other and Cold Fury blocks a stun, Withering Glare gives −3 then −4 Weakened, Carrying Voice radius at rank 2, Lingering Dread touches only Feared, Hollowed adds Shaken.
- Role: Dreadbringer is refused to other classes and to a Reaver without Menace, menaces then bellows then charges, and says so in the log when it has nothing to cast.
- Guards (§11.6): sweeps for the new `abilityMod` fields and the `splashOnly` flag (schema rejects it on an ability without a strike or a radius, and a bad `hpBelowAdd` target); the Codex and talent-text sweeps cover every new node; the statuses sweep covers Shaken; `combat.abilities` and `stats.talents` invariants after a full 40-point random build and a manual Carnage build.
- One AI test: a baseline Reaver with the full Bloodrage tree plays a fight and Berserk and Reckless Swing fire; a baseline Reaver with Carnage uses Rend before plain blows.

### T0 and smoke
- **T0:** `npm run sim -- --seeds 20 --compare origin/main` with Training Grounds unowned, a solo Reaver and a Vanguard/Lorekeeper/Reaver party. Expect identical metrics and state hashes: no state field is added, and the new fields are read only for holders. `STATE_VERSION` is unchanged.
- **Smoke:** `--upgrades upgrade.training_grounds --talents random:40` with an all-Reaver party and a mixed one, then `random:10`, plus one explicit full build per tree. Report how often each tree's abilities fire, and watch for stalls (Bellow's Feared foes fleeing out of reach; the known ETH-146 gaps are not fixed here). Balance notes go to ETH-146 only (for instance Deep Wounds 3 with five Bleeding stacks is 20 a turn).

### Decisions (Nate, 2026-12-06) and what was built
- **Q1 `splashOnly`** built as recommended: a flag on `AbilityEffect` and on `AbilityModEffect` (`addEffects`), read in `runCast`. Schema and `abilityProblems` need an enemy ability with a strike and a radius; `talentChecks` repeats that for `addEffects`. Codex ability text says "to every other foe around the target, not the target itself"; the talent text says "on every other foe around the target only".
- **Q2 `hpBelowAdd`** built as recommended: an `abilityMod` field (1 to 100, per rank), summed in `resolveAbility` and added to every `hpBelow` clause of that ability in `judgeClause` (capped at 100). `talentChecks` rejects it on an ability with no `hpBelow` clause. Talent text: "its below x% HP use-when threshold +5%".
- **Q3 Undying Rage is once a floor** (`oncePerFloor: true`, cooldown 1), not cooldown 80 and not as recommended. Text and the design page say so.
- **Q4 Shaken** (`status.shaken`, harmful, accuracy −1, refresh) added through Hollowed's `addEffects`. It has Codex text and sits in the status sweeps (`checkGame`, `reaverText.test.ts`).
- **Q5 Dreadbringer** (`tactic.dreadbringer`) granted by Menace (a `maxRank` 1 node), Reaver only. Rows: `cond.control_ready` with `act.disable_foe` for `debuff`, then for `control`, then the Berserker charge. `libraryTree.test.ts` lists it among the talent-gated roles; the starter-tactic count there is now 22 (this item adds the 22nd, on top of `main`'s Runeward role).
- **Q6 to Q9** as recommended: direct damage for Butcher's Sweep and Cleave's splash; Menace and Bellow judged per candidate, strongest first; Cleave fires with the target and one neighbor; 76 spendable points (25, 26, 25).
- **Notes from building.** Brute Force, Heavy Arm and the other flat `damage` bonuses are stat modifiers: they reach weapon blows and strike abilities (Rend, Cleave's blow, Execute, Reckless Swing, Cowing Blow) but not the `damage` effects of Butcher's Sweep and Cleave's splash, which only the conditional bonuses (Carver, Pain Fuels, Rout, which list those abilities) reach. The same holds for the Outrider's Rain of Arrows. Withering Glare gives Weakened −3 then −4 damage, as Twisted Ink does.
- **Smoke** (`--upgrades upgrade.training_grounds`, a fixed-seed tally of `abilityUsed` and `abilityTriggered`, 20 seeds, party of 4 Reavers, `random:40`, all 20 runs victories with 0 deaths): Rend 2175, Reckless Swing 415, Menace 1011, Bellow 465, Cowing Blow 143, Berserk 166, Cleave 87, Harbinger 65, Execute 52, Butcher's Sweep 12, Undying Rage 0 (Blood Tithe 2505). Solo, 80 seeds: all fire except Cowing Blow (it needs an ally to be hit, so 0 solo) and Undying Rage (no Reaver with the node ever fell: 0 deaths in 80 solo runs). With `random:10` Butcher's Sweep, Harbinger and Undying Rage were held by nobody. An explicit Dread build with `--role tactic.dreadbringer` ran the role 1134 hits a run with 20 victories. Undying Rage and Cowing Blow are therefore proven by the unit tests, not the smoke.
- **T0** (20 seeds, trees unowned, against `origin/main` 138af50): solo Reaver and a Vanguard, Lorekeeper, Reaver party: metrics and all 20 state hashes identical. `STATE_VERSION` unchanged.

### Open questions for Nate (answered above)
1. **Cleave's splash must skip its target.** The page says "every other foe within 1 of it". An ability effect on an `enemy` target with a radius also hits the target, so the splash would double-hit it. Recommend a tiny `splashOnly` flag (above); Bite Deep uses it too. Alternative: let the target take the splash too (no engine change, a stronger Cleave, and Bite Deep would also make the target Bleed).
2. **Headsman moves Execute's threshold.** "Works 5% higher per rank" needs a way for a talent to shift a use-when number. Recommend `hpBelowAdd` on `abilityMod`. Alternative: drop the threshold part and make Headsman only −3 cooldown per rank.
3. **Undying Rage cooldown.** The page says "trigger, cd 80", so I build cooldown 80 and not `oncePerFloor`. The Vanguard-style alternative is once a floor with cooldown 1, which is more generous on long floors and stricter on short ones. Recommend the page's 80.
4. **Hollowed adds a second status.** "Menace's Weakened also takes 1 accuracy": Weakened is a shared status with a fixed bundle, so a rider would change every Weakened source. Recommend a new status Shaken (accuracy −1) added through `addEffects`; the foe shows two icons. Alternative: make Hollowed a larger Weakened (potency) and drop the accuracy.
5. **Themed role from a tree (Nate's ask).** Recommend one: **Dreadbringer**, granted by Menace (row 1, a `maxRank` 1 node, `{ kind: 'tactic' }`), Reaver only. Rows: the best `debuff` on the most dangerous foe (Menace), then the best `control` (Bellow, Cowing Blow), then the Berserker charge. So a Reaver with Dread frightens first and then charges, a Controller-flavoured Berserker that still runs at the fight. It costs one `defineTactic`, a test and Codex text. Carnage and Bloodrage grant none (Berserker already covers them). Alternatives: gate on Bellow (row 2, costs more), or no role now.
6. **Capstone and splash damage is direct** (ignores armor, cannot miss), as accepted for the Outrider's two capstones. Recommend. The alternative needs an area-strike target kind.
7. **Menace and Bellow's reading.** "The strongest foe in sight isn't Weakened" is built as "a foe in sight within 4 that isn't Weakened and can take it, strongest first" (the Frailty precedent). Recommend.
8. **Cleave's "2+ foes within 1 of an adjacent foe"** is built as the target plus at least one neighbor (`affectedAtLeast` 2), so it fires whenever the splash would hit something. The stricter reading (2 neighbors) makes it rarer. Recommend the looser one.
9. **Totals.** 76 spendable points against "about 80". Recommend leaving it; no node is added.
10. **Balance flags for ETH-146** (not changed): Deep Wounds at rank 3 gives up to 20 a turn on a fully stacked foe; Pain Fuels, Berserk and Undying Rage stack on one frontliner; Headsman 3 plus Execute makes a 6-turn cooldown.

Ideas noticed along the way (not in scope, not filed): (a) Bleeding could be a stack-by-potency status so Deep Wounds reads better in the UI; (b) a `favors` bonus for Dreadbringer; (c) the known AI gaps in ETH-146 (guard_front and charge not yielding to a ready heal) matter more for a Reaver that charges.

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): the shared mechanics moved to ETH-218, and this item now depends on it instead of on ETH-200.
- 2026-12-06: Started. Spec written for Nate's review (spec gate); no code yet.
- 2026-12-06: Spec approved by Nate (Q3 changed: Undying Rage once a floor). Built: three trees, eleven abilities, Shaken, the Dreadbringer role, `splashOnly` and `hpBelowAdd`. Check green, T0 identical, smoke clean. Status pending-review.
- 2026-12-06: Done. Gemini's review (approve with nits) addressed in bcc34a0 after merging main 93289ca (ETH-200); re-verified (check 2545 green; T0 against 93289ca identical, all 20 hashes match) and merged on Nate's go-ahead.
