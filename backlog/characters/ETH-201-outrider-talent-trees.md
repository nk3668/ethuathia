---
id: ETH-201
title: "Outrider talent trees: Marksman, Pathfinder and Skirmisher"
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
The Outrider's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Marksman:** ranged attacks: volley, a pinning shot that roots
- **Pathfinder:** scouting and evasion; should make the Scout role worth taking
- **Skirmisher:** mobility: an escape roll, a hamstring that slows

## Acceptance criteria
- [x] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [x] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [x] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [x] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [x] Codex, tooltip and log text for every node and ability
- [x] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- Balance waits for the M4 capstone (ETH-146).
- Uses ETH-218's **status removal** (Escape Route) and **conditional modifier** (Sharpened Focus, Knife Work, Opportunist). Status removal was first planned here and moved to ETH-218 (Nate, 2026-12-05).
- Still builds its own small stat hooks: Long Draw (weapon range), Trailwise (speed outside a fight) and Lay of the Land (stairs known on arrival).
- Smoke runs use ETH-217's `--talents random:40` flag, so land ETH-217 first or field explicit builds.

## Spec
Plain summary: about 42 nodes (78 spendable points) in three tree files plus ten new abilities, all plain data for the engine as it stands (ETH-037, 088, 199, 218). Four small additions to the engine are needed: three stat hooks the item always planned (Long Draw, Trailwise, Lay of the Land) and two tiny `abilityMod` fields the design page did not list (`cooldownByRank`, `addEffects`). Every departure from the design page is under "Open questions", with a recommendation.

### Points
| Tree | Row 1 | Row 2 | Row 3 | Row 4 | Capstone | Total |
|---|---|---|---|---|---|---|
| Marksman | 7 | 7 | 5 (one of the pair) | 5 | 1 | 25 |
| Pathfinder | 6 | 10 | 5 | 5 | 1 | 27 |
| Skirmisher | 6 | 5 | 7 | 7 | 1 | 26 |

78 in all (the design says "about 80"). Every row gate (0/4/8/13/20) can be met inside each tree, and the pick-one rows are row 3 with `maxRank` 1, as `talentChecks` requires. Ids are `talent.outrider_*` and `ability.outrider_*` (the starting Field Bandage and Aimed Shot keep their ids and are upgraded through `abilityMod`).

### Files
- `src/content/outriderAbilities.ts`: the ten new abilities (about 170 lines).
- `src/content/outriderMarksman.ts`, `outriderPathfinder.ts`, `outriderSkirmisher.ts`: one tree and its nodes each (about 250 lines), under the 400-line guide. Registered from `src/content/index.ts` and `registries.ts` with one import line each (the same places ETH-200 and ETH-203 touch, so keep it additive).
- Shared constants in `outriderAbilities.ts`: `OUTRIDER_DAMAGE_ABILITIES` (every Outrider ability that deals damage, listed on each conditional bonus, because a bonus with no `abilities` hits plain blows only), and named timer constants where a number repeats.

### New abilities (all martial, 0 MP)
| Ability | Tags | Target, range | cd | Effects | Use-when (OR of groups) | Prefer |
|---|---|---|---|---|---|---|
| Pinning Shot | control, ranged | enemy, `weapon` | 10 | ranged strike; Rooted 3 turns on a hit | no foe within 1; `statusWouldLand` | strongest |
| Mark Prey | debuff, ranged | enemy, 8 | 15 | Exposed, potency 2 (−2 armor), 8 turns | the foe is `hitsAlly` and `lacksStatus` Exposed | strongest, hitsAlly |
| Rain of Arrows | damage, area | enemy, 8, radius 1 | 40 | `damage` 4 + a third of Finesse on each foe in the radius | `affectedAtLeast` 3 | strongest |
| Fleet Foot | escape, buff | self | 20 | Hasted 4 turns | `selfHpBelow` 40 and a foe within 2 and `lacksStatus` Hasted | none |
| Flare | control, area | enemy, 8, radius 1 | 18 | Dazzled 4 turns | `affectedAtLeast` 2 and `statusWouldLand` (2 or more) | strongest |
| Escape Route | escape, area | alliesAround, radius 3 | 60 | Hasted 3 turns; `removeStatus` Rooted, Hobbled, Chilled (both to `other`) | `hpBelow` 40 (2 or more) and `foesInSight` 3 or more | none |
| Hamstring | control, debuff | enemy, 1 | 10 | melee strike; Chilled 4 turns on a hit | a foe within 1; `statusWouldLand` | strongest |
| Disengage | escape | enemy, 1 | 15 | `pushBack` 2 tiles, `to: 'self'` (the Outrider leaves the foe) | a foe within 1 and `selfHpBelow` 60 | nearest |
| Low Blow | debuff | enemy, 1 | 12 | melee strike; Weakened 5 turns on a hit | `hitsAlly` and `statusWouldLand` | hitsAlly |
| Whirling Blades | damage, area | enemiesAround, radius 1 | 40 | `damage` 3 + half of Finesse; Chilled 2 turns | `foesNear` within 1, 2 or more | none |

Numbers come straight from the design page. Both capstone-style damage effects use the `damage` effect, so they ignore armor and have no hit roll (see Q5).

### Nodes (kind, ranks, what it becomes)
**Marksman (25)**
- Row 1: Pinning Shot (ability, 1). Steady Hands (passive, 3): bundle accuracy +1. Hunter's Stamina (passive, 3): bundle hp +3.
- Row 2: Dead Aim (upgrade, 3): `abilityMod` Aimed Shot `strikeDamageAdd` 1, plus `cooldownByRank [0, 0, -2]` (new, Q2). Barbed Pins (upgrade, 2): Pinning Shot `effectTurnsAdd` 1. Long Draw (passive, 2): bundle `range` +1 (new stat, below).
- Row 3: Mark Prey (ability, 1). Sharpened Focus (passive, 3): conditional damage +1 against Rooted or Exposed, once for plain blows and once listing every `OUTRIDER_DAMAGE_ABILITIES` id. Pick one: Overdraw (Aimed Shot damage +3, cooldown +3) or Quick Release (Aimed Shot cooldown −3).
- Row 4: Pinning Volley (upgrade, 2): Pinning Shot `cooldownAdd` −3 and `radiusByRank [0, 1]` (the foe's neighbors are Rooted too at rank 2). Marked for Death (upgrade, 3): Mark Prey `cooldownAdd` −3, `effectTurnsAdd` 1.
- Row 5: Rain of Arrows (capstone).

**Pathfinder (27)**
- Row 1: Fleet Foot (ability). Light Step (passive, 3): evasion +1. Far Sight (passive, 2): sight +1.
- Row 2: Trailwise (passive, 3): +10% speed per rank while no foe is in sight (below). Fleet Recovery (upgrade, 2): Fleet Foot `cooldownAdd` −4. Hardy Traveler (passive, 5): hp +2.
- Row 3: Flare (ability). Trail Hardened (passive, 3): statusResist +5. Pick one: Quick Hands (Field Bandage `cooldownAdd` −8) or Thick Bandage (Field Bandage `effectAmountAdd` 4).
- Row 4: Blinding Powder (upgrade, 2): Flare `effectTurnsAdd` 1 and `radiusByRank [0, 1]`. Lay of the Land (passive, 1): below. Ghost Step (upgrade, 2): Fleet Foot `effectTurnsAdd` 1.
- Row 5: Escape Route (capstone). Uses ETH-218's `removeStatus` for Rooted, Hobbled and Chilled.

**Skirmisher (26)**
- Row 1: Hamstring (ability). Knife Work (passive, 3): conditional damage +1 with a blade (`weapon` condition), for plain blows and for Hamstring, Low Blow and Whirling Blades. Field Medic (upgrade, 2): Field Bandage `effectAmountAdd` 2.
- Row 2: Disengage (ability). Deep Cuts (upgrade, 2): Hamstring `effectTurnsAdd` 2. Long Reach (upgrade, 2): Field Bandage `rangeAdd` 1.
- Row 3: Low Blow (ability). Wiry (passive, 5): hp +2. Pick one: Opportunist (conditional damage +2 against Chilled, Hobbled or Rooted; plain blows and all damage abilities) or Slippery (Disengage `cooldownAdd` −5, plus a Hasted 2-turn effect through the new `addEffects`, Q3).
- Row 4: Blade Dancer (passive, 3): accuracy +1. Steady Nerves (passive, 2): statusResist +5. Quick Cuts (upgrade, 2): Hamstring and Low Blow `cooldownAdd` −2.
- Row 5: Whirling Blades (capstone).

### Engine changes (all small, each with tests)
1. **`cooldownByRank` on `AbilityModGrant`** (`src/content/talents.ts` type, schema and `ABILITY_MOD_VALUE_KEYS`; `resolveAbility` in `src/sim/abilities/state.ts`). Same shape and reading as `radiusByRank`. Dead Aim needs it because "−2 cooldown at rank 3" is not a per-rank number. Added next to ETH-200's fields, so a merge is additive.
2. **`addEffects` on `AbilityModGrant`**: a list of `AbilityEffect` appended to the ability's effects while the talent is held (`ResolvedAbility.extraEffects`, read in `runCast` as `[...def.effects, ...res.extraEffects]`, once per rank held at most, so max rank 1). Only Slippery uses it (Hasted 2 turns on the Outrider after Disengage, `to: 'self'`). Validated like ability effects (status refs through `talentRefs`); shown in the node text and the ability's Codex facts.
3. **Long Draw: a new stat `range`** ("Shot range", base 0, min 0, in `statIds.ts`; the Codex and stat sheet name it). `shotRange()` in `src/sim/combat/shoot.ts` becomes the weapon's range plus `statValue(range)`, but only when a ranged weapon is wielded, so a melee wielder is unaffected. `resolveAbility` already reads `shotRange`, so Aimed Shot and Pinning Shot gain it and the plain shot and `shotTargets` too. Long Draw is then an ordinary bundle (`range` +1 per rank): no talent-id check in the sim. (The stat sheet shows it only when non-zero; checked at build.)
4. **Trailwise: a speed provider** `stats.trailwise` in `src/sim/stats/talents.ts`. For an adventurer holding the node it contributes a `speed` multiplier of 1 + 0.1 x rank while `visibleEnemies` is empty (the same "calm" test as MP recovery), labelled "Trailwise". Holders only, so no cost to anyone else; the smoke run measures it. Ranks add (1.1, 1.2, 1.3), they do not compound.
5. **Lay of the Land: a trigger and an effect, so it is one line of data.** A new trigger kind `trigger.floor_entered` (registered in the floors domain, fired for the arriving actor in the `stairs` action's `execute`, `src/sim/floors/index.ts`) and a new `Effect` kind `revealStairs` (`{ kind: 'revealStairs' }`, `src/content/bundles.ts` and one `runEffect` case). The case writes the stairs-down tile into the party's memory for that floor (terrain code plus the stairs feature, exactly as `perceive` does for a seen tile), only when the floor has stairs down and the tile is not already remembered, and emits `stairsRevealed`. It reveals no other tile, item, trap or monster, so it respects identification and map-knowledge secrecy. The Cartographer's "starting map knowledge" nodes can reuse it.
6. **Exploring toward known but unreachable stairs** (small AI change, `ACT_EXPLORE` in `src/sim/ai/ruleActions.ts`): a lone remembered tile is not connected through remembered ground, so `act.descend` and the Delve stance could not path to it. When stairs down are known on this floor and no known path reaches them, the frontier goals are narrowed to those nearest the stairs (straight-line), then the usual goal map applies. With the stairs reachable, or unknown, the rule is unchanged, so no existing run changes (T0 proves it). Q4 asks Nate whether to do this or reveal a whole route.
7. **Tactic grants** (Q7): optionally one new role `tactic.trailblazer`, granted by Lay of the Land through `{ kind: 'tactic' }`. Not built unless Nate says yes.

### Tooltips, Codex and log
- Every node carries `description` (the exact numbers), `hint` ("A Marksman talent...") and `tags`; the talent tooltip and the Codex talent entry already print `describeConditional` under the text (ETH-218). Each new ability has a Codex entry through the existing ability renderer (target, range, cooldown, tags, "Used when ...").
- New Codex text: `describeEffect` for `revealStairs` ("Shows where the stairs down are"), the `range` stat label and description, and the `trigger.floor_entered` kind line. Trailwise and Long Draw tooltips show their parts in the stat breakdown ("Trailwise ×3").
- New log lines (Discovery filter): "Mira marks the way down (Lay of the Land)" from `stairsRevealed`. Everything else reuses `abilityUsed`, `statusApplied`, `bonusApplied` ("Mira hits the orc for 6 (Sharpened Focus +2)"), `pushedBack` and `statusRemoved` ("Bram is freed of Rooted (Escape Route)").
- AI trace: every ability goes through `act.cast_ability`, so the trace already reads "Pinning Shot: 1 foe not yet affected, on the orc".

### Tests (fixed seed, hand-built maps, test-only fixtures where a mechanic needs one)
- `test/sim/outriderTrees.test.ts`, one block per ability's use-when: fires when its group holds, and not when each clause fails (Pinning Shot with a foe adjacent, with the foe already Rooted or Sure-footed; Mark Prey with an Exposed foe or a foe not hitting anyone; Rain of Arrows with 2 and 3 foes in the radius; Fleet Foot at 40% and 50% HP; Flare with 1 and 2 foes; Escape Route frees Rooted, Hobbled and Chilled and leaves other statuses, one ally at 30% only fails; Hamstring on a Chilled foe; Disengage moves the Outrider 2 tiles and stops at a wall; Low Blow on a Weakened foe; Whirling Blades with 1 and 2 adjacent). Each also checks cooldown, status turns and RNG draw count against the ability text.
- Node effects: ranks multiply (Steady Hands x3, Wiry x5); Dead Aim rank 3 gives −2 cooldown and ranks 1 and 2 do not; Overdraw and Quick Release exclude each other; Pinning Volley rank 2 roots the neighbors and rank 1 does not; Sharpened Focus, Knife Work and Opportunist apply to plain blows and to named abilities, and do not apply to the wrong status or weapon family; Slippery's Hasted; Long Draw changes the range of the shot, Aimed Shot and Pinning Shot with a bow, and not with a knife; Trailwise changes speed only with no foe in sight, and is gone the turn one appears.
- Lay of the Land: reveals exactly the stairs-down tile on arrival, not on the bottom floor, not twice, and leaves every other memory cell unchanged (a secrecy sweep over a floor with a hidden trap, an unidentified item and a monster: nothing else appears in memory or the events); the explore rule heads for the stairs when they are known and unreachable, and is unchanged when they are reachable or unknown.
- Content and contract guards (§11.6): `EFFECT_POTENCY_CASES` gets a `revealStairs` entry (potency does not change it); the trigger-kind registry test covers `trigger.floor_entered`; the stat-sheet and Codex sweeps cover the `range` stat; the `STATUSES` and `ABILITIES` sweeps cover the new abilities; schema tests reject `addEffects` on a node with `maxRank` above 1, a `cooldownByRank` of the wrong length, and an Outrider talent that names a Vanguard ability. A tree test checks the point totals, the gates, that each tree has exactly one capstone, one pick-one row 3 and 3 or 4 abilities, and that `fullTreeBuild` and `rollRecruitBuild` (ETH-217) give legal builds for all three trees.
- A random-recruit run and a manual 40-point Marksman and Pathfinder build, through `runCast`, to catch invariant failures (`combat.abilities`, `stats.talents`).

### T0 and smoke
- **T0:** `npm run sim -- --seeds 20 --compare origin/main` with Training Grounds unowned (the trees cannot be taken). Expected 0 hash diffs: no state field is added, the `range` stat and the new abilities are only read by holders, the speed provider and the explore bias only act on holders, or on stairs known but unreachable (never true without the talent). Any diff is reported with its cause. `STATE_VERSION` is not bumped unless a diff shows a need.
- **Smoke:** `--upgrades upgrade.training_grounds --talents random:40` with an all-Outrider party, then `random:10` mixed, at the usual smoke size, and one run per tree with an explicit full build. Watch for: abilities that never fire (Hamstring on a Back line bow user, see Q6), runs that stall after Lay of the Land, per-turn cost of Trailwise, and balance notes for ETH-146 only (for instance Dead Aim 3 plus Quick Release takes Aimed Shot's cooldown from 6 to 1).

### Decisions (Nate, 2026-12-06) and what was built
All nine questions were approved as recommended. Specifics: Q3 Slippery uses the shared `addEffects` shape from ETH-203 (`{ effect, scale?, perRank? }`, cherry-picked from `origin/eth-203-lorekeeper-trees`), a Hasted 2-turn `applyStatus` to self, so no rank-1 limit. Q4 Lay of the Land reveals the stairs tile only (a `revealStairs` effect on `trigger.floor_entered`) plus the explore bias in `src/sim/ai/stairsHint.ts`. Q7 Trailblazer is built (`tactic.trailblazer`, factor 4 on `act.scout_ahead`, gated by Lay of the Land); Marksman has no role. Q5 both capstones are direct `damage` (always hit, ignore armor); Rain of Arrows has range 8 and needs no bow. Q2 `cooldownByRank` is built. Q6 default kept, with the "pairs with Close support or Front line" hint on the tree. Q1, Q8, Q9 as written.

### Open questions for Nate
1. **Damage bonuses reach ability blows.** Per Nate's review of ETH-200, Sharpened Focus, Knife Work and Opportunist list every Outrider damage ability explicitly, so they also hit Aimed Shot, Pinning Shot, Hamstring, Low Blow, Rain of Arrows and Whirling Blades, not only plain blows. If ETH-200 lands `abilities: 'all'` first, I use that. Recommend as written.
2. **Dead Aim's "−2 cooldown at rank 3"** needs a `cooldownByRank` field (a per-rank list, like `radiusByRank`). Alternative: make it −2 per rank (cooldown 6 to 0, so 1), which changes the design. Recommend the new field.
3. **Slippery's "and Hasted for 2 turns after"** is not expressible today: an ability's effects are fixed and a talent can only change numbers. Recommend `addEffects` on `abilityMod` (an upgrade can add effects; rank 1 only). Alternative: drop the Hasted rider and give Slippery a larger cooldown cut. Not on the design page's mechanics list, so it is your call.
4. **Lay of the Land and unreachable stairs.** The design says "knows where the stairs down are". A single remembered tile is not joined to the ground the party has seen, so Delve and the descend rule could not walk to it. Recommend revealing only the stairs tile and having the party explore toward it (item 6 above). It keeps the node honest ("a hunch for the way down") and keeps exploring part of the game. Alternatives: reveal a whole walkable route (strong: Delve skips exploring, and it shows corridors), or only the stairs with no AI help (the node does almost nothing).
5. **Capstone damage is direct.** Rain of Arrows says "ignoring armor" and uses a `damage` effect with no hit roll. Whirling Blades (a `damage` effect too, since an area blow has no strike) therefore also ignores armor and cannot miss. Recommend accepting that for both; a Whirling Blades that used a weapon blow on each foe would need a new area-strike target kind. Also, Rain of Arrows has a fixed range of 8 and needs no bow in hand (the design says "a foe in sight"). Recommend that; the alternative is a bow requirement, which would leave a knife-wielding Outrider with a dead capstone.
6. **The default tactics suit Marksman and Pathfinder, not Skirmisher.** The Outrider defaults to Skirmisher, Back line, Weakest, so it wields the bow: Marksman, Pathfinder (and Aimed Shot) fit. The Skirmisher tree is melee (Knife Work needs a blade, Hamstring and Low Blow need an adjacent foe), so a random recruit that rolls it, or a player who forgets, plays it with a bow in hand and Hamstring and Disengage will seldom fire. Recommend leaving the default and making the pairing visible: the tree's hint reads "pairs with Close support or Front line", and the smoke run reports how often its abilities fire for a rolled Skirmisher. If it is poor, ETH-146 can add a `favors` bonus or ETH-217 can weight recruit tactics.
7. **Themed roles.** Per ETH-038, a talent can grant a role through `{ kind: 'tactic' }` (the gate must be a `maxRank` 1 node). Recommend one: **Trailblazer**, gated by Lay of the Land, which plays as Scout but ranges up to 4 times the formation's leash instead of 2 (a `factor` parameter on `act.scout_ahead`, defaulting to today's 2). Together with Far Sight, Trailwise and the stairs hint, that gives the Scout role a reason to be taken. Marksman gets no role now: the Outrider's own Skirmisher role already shoots first, and a Sniper would not behave differently yet. Alternative: no role in this item (smaller), or Trailblazer gated by Fleet Foot (row 1, cheaper to reach). Needs your word before I add the parameter and the option.
8. **Mark Prey's target.** "The strongest foe in sight is fighting an ally and isn't Exposed" is read as "a foe fighting an ally that isn't Exposed, strongest first" (the engine's use-when is judged per candidate, then preferred). Recommend this. It also marks a weaker foe if the strongest is not fighting anyone.
9. **Exposed is potency 2, not two stacks.** One application at potency 2 gives −2 armor and uses one of Exposed's two stack slots, so another source can still add −1. Recommend; the other reading (two stacks) fills both slots.
10. **Known gaps, not fixed here:** `act.cast_ability` already casts `escape` abilities while fleeing, so Fleet Foot needs no new AI; guard_front and charge not yielding to a ready heal stays with ETH-146.

Ideas noticed along the way (not in scope, not filed): (a) a `favors` bonus for the Outrider on Close support if the Skirmisher smoke is poor; (b) a content check that every `escape`-tagged ability can fire for a fleeing adventurer; (c) `abilities: 'all'` on conditional bonuses (ETH-200 may add it).

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): status removal moved to ETH-218, and this item now depends on it instead of on ETH-200.
- 2026-12-06: Started. Implementation spec written for Nate's review (spec gate); no code yet.
- 2026-12-06: Built to the approved spec (Q1-Q9 as recommended; Slippery uses the shared addEffects from ETH-203). Check green, T0 20 seeds identical against main a667531, smoke clean. PR opened, pending review.
- 2026-12-06: Done. Gemini review addressed and main 2355858 merged in (4cf4ea3); re-verified (check 2450 green; T0 against 2355858 identical, all 20 hashes match) and merged on Nate's go-ahead.
