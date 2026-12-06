---
id: ETH-203
title: "Lorekeeper talent trees: Mending, Hexcraft and Insight"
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
The Lorekeeper's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Mending:** the best healing in the game: direct and area heals, wards. Capstone: resurrection (ETH-173)
- **Hexcraft:** control and debuffs: blind, slow, silence
- **Insight:** a utility tree (decided by Nate, 2026-12-05): MP, item knowledge and support (Clarity, Foresight, Unravel, Moment of Clarity), not battle spells, so it stays apart from the Mistcaller

## Acceptance criteria
- [x] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [x] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [x] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [x] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [x] Codex, tooltip and log text for every node and ability
- [x] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- The Lorekeeper is the guild's best healer (Nate, 2026-12-04). Its trees are not elemental, so they don't overlap the Mistcaller's.
- Balance waits for the M4 capstone (ETH-146).
- Builds the **MP-restore** and **cooldown-cut** effect kinds and the "own MP below a share" and "has a helpful status" use-when clauses (Clarity, Moment of Clarity, Unravel). Uses ETH-218's conditional modifier (Triage, Malice) and status removal (Unravel). The Mending capstone, Call Back, is ETH-173. Its cooldown cut reads cooldowns through ETH-037's single resolver, as ETH-212 and ETH-218 leave it.
- **Run it early among the tree items:** ETH-173 (Gemini) waits on it (rest-of-M4 plan, Nate 2026-12-05).
- Smoke runs use ETH-217's `--talents random:40` flag, so land ETH-217 first or field explicit builds.

## Spec
Plain summary: three trees of 25 spendable points each (Mending has 24 until Call Back lands), ten new abilities, two new statuses, two new effect kinds (restore MP, cut cooldowns), four new use-when clauses, one new ability preference, two small additions to the `abilityMod` talent grant, and one new stat. Everything else is data on the engine as built. Numbers are the design page's first drafts (`docs/design/m4-classes.html`, `#tree-lorekeeper`); ETH-146 tunes them. Departures from the page are in the open questions, none are built silently.

### Files
- `src/content/lorekeeperAbilities.ts`: the ten abilities. `src/content/lorekeeperStatuses.ts`: Foreseen and Guided. `src/content/lorekeeperTalents.ts` (trees and Mending), `lorekeeperHexcraft.ts`, `lorekeeperInsight.ts`: the talent nodes, one tree per file so none passes ~400 lines. Each is imported from `src/content/registries.ts` and `index.ts` (one added line each, so a merge with ETH-200 and ETH-201 is a trivial conflict).
- Ids: trees `talent_tree.lorekeeper_mending|hexcraft|insight` (order 0, 1, 2); nodes `talent.lorekeeper_<name>`; abilities `ability.<name>` as on the page (`ability.renew`, `ability.sanctuary_ward`, `ability.frailty`, `ability.hush`, `ability.leaden_limbs`, `ability.unmaking`, `ability.clarity`, `ability.foresight`, `ability.unravel`, `ability.moment_of_clarity`). Pick-one groups `talent_tree.lorekeeper_<tree>.row3`.
- Starting abilities (Mend, Mending Circle) are unchanged. Nothing is granted without a talent, so a build-less Lorekeeper plays exactly as today.

### Trees, node by node
Format: row . node (ranks): engine content. `abilityMod` = the existing grant through `resolveAbility`; `bundle` = a stat modifier. Gates are the standard 0/4/8/13/20.

**Mending** (Healer; tags heal and buff)
1. Renew (ability): target `ally`, range 5, cd 8, 3 MP, tags `heal`. Effect `applyStatus status.renewing`, 8 turns, `scale: { from: 'wits', per: 1/26, into: 'potency' }` (potency 1 + Wits/26, so Renewing heals 2 a turn at Wits 13: 16 over 8 turns, Q7). Use-when `[[hpBelow 80, lacksStatus status.renewing]]`, `prefer: ['engaged', 'lowestHp']`.
1. Gentle Hands (3): `abilityMod` Mend `effectAmountAdd: 2`.
1. Hale (3): bundle `hp +2`.
2. Sanctuary Ward (ability): `ally`, range 5, cd 18, 4 MP, tags `buff`. Effect `ward` 8 turns, `scale wits 0.5` on amount (5 + half of Wits). Use-when `[[hpBelow 60, engaged, lacksStatus status.warded]]`.
2. Wide Circle (2): `abilityMod` Mending Circle `radiusAdd: 1` (3 to 5, the cap).
2. Swift Mending (3): Mend `cooldownAdd: -1`.
2. Patient Healer (2): Mending Circle `cooldownAdd: -3`.
3. Serene (3): bundle `statusResist +5`.
3. Pick one: **Circle of Renewal**: `abilityMod` Mending Circle `addEffects` (new, below): `applyStatus status.renewing` 4 turns to each member, same potency scale as Renew. **Triage**: bundle `conditional` `{ stat: 'healing', op: 'mul', value: 1.5, abilities: ['ability.mend'], when: [{ kind: 'hpBelow', pct: 25 }] }` (ETH-218).
4. Bulwark of Faith (3): Sanctuary Ward `effectAmountAdd: 2`.
4. Abiding Renewal (2): Renew `effectTurnsAdd: 3`.
5. Capstone **Call Back**: not built here (Q1).

**Hexcraft** (control and debuffs; Weakened, Exposed, Silenced, Chilled all exist from ETH-199)
1. Frailty (ability): `enemy`, range 6, cd 10, 2 MP, tags `debuff`. Effects `applyStatus weakened` 5 turns and `applyStatus exposed` 5 turns. Use-when `[[hitsAlly, lacksStatus status.weakened]]`, `prefer: ['strongest']` (Q8).
1. Steady Gaze (3): bundle `accuracy +1`.
1. Bitter Words (2): Frailty `effectTurnsAdd: 2` (both statuses, as the page says "Frailty lasts").
2. Hush (ability): `enemy`, range 6, cd 14, 3 MP, tags `control`. Effect `applyStatus silenced` 3 turns. Use-when `[[isCaster, statusWouldLand]]`.
2. Deep Silence (2): Hush `effectTurnsAdd: 1`.
2. Twisted Ink (2): Frailty `statusPotencyAdd: 0.5` limited to Weakened by the new `potencyStatuses` filter (Weakened is -2 damage at potency 1, so -3 then -4; Q5).
3. Leaden Limbs (ability): `enemy` with `radius: 1`, range 6, cd 18, 5 MP, tags `control`, `area`. Effect `applyStatus chilled` 4 turns. Use-when `[[affectedAtLeast 2, statusWouldLand atLeast 2]]` (the target plus at least one more that would take it).
3. Warded Mind (3): `statusResist +5`.
3. Pick one: **Quick Curse**: Frailty and Hush `mpAdd: -1`. **Long Curse**: Frailty and Hush `effectTurnsAdd: 2`.
4. Creeping Cold (3): Leaden Limbs `effectTurnsAdd: 1` and `radiusByRank: [0, 0, 1]`.
4. Spreading Curse (2): Frailty `cooldownAdd: -2` and `radiusByRank: [0, 1]` (a splash around the target; a rank-2 Frailty curses the foes within 1).
4. Malice (3): bundle `conditional` `{ stat: 'damage', op: 'add', value: 1, when: [{ kind: 'status', statuses: [weakened, chilled, silenced] }] }`. No `abilities`, so it boosts plain blows (the sling); the Lorekeeper has no damaging ability. If ETH-200's `abilities: 'all'` lands first, it still needs no change.
5. Capstone **Unmaking**: `enemy`, `radius: 2`, range 6, cd 45, 8 MP, tags `debuff`, `area`. Effects: `silenced` 3 turns, `weakened` 6, `exposed` 6. Use-when `[[affectedAtLeast 3, statusWouldLand atLeast 3]]`.

**Insight** (utility; tag buff)
1. Clarity (ability): `self`, cd 30, 0 MP, tags `buff`. Effect `restoreMp` 4, `scale wits 0.25` (7 at Wits 13). Use-when `[[selfMpBelow 33, foesInSight]]` (Q3).
1. Studied Mind (5): bundle `mp +2`.
1. Lore of Things (3): bundle `identify +20` (Q4).
2. Foresight (ability): `ally`, range 5, cd 15, 3 MP, tags `buff`. Effect `applyStatus status.foreseen` 5 turns (new status, +2 evasion). Use-when `[[engaged, lacksStatus status.foreseen]]`.
2. Efficient Casting (2): Mend and Mending Circle `mpAdd: -1`.
2. Measured Breath (2): bundle `mpRecovery +1` (new stat, below): the in-fight interval is 8 turns minus the stat (7, then 6).
3. Unravel (ability): `enemy`, range 6, cd 15, 3 MP, tags `debuff`. Effect `removeStatus` of the six listed helpful statuses (Q6). Use-when `[[hasStatus (the same six)]]`.
3. Scholar's Calm (3): `statusResist +5`.
3. Pick one: **Second Sight**: Foresight `addEffects` `applyStatus status.guided` 5 turns (new status, +2 accuracy). **Long Sight**: Foresight `rangeAdd: 3` and `effectTurnsAdd: 3`.
4. Recall (2): Clarity `cooldownAdd: -6`.
4. Keen Analysis (3): Unravel `addEffects` `applyStatus exposed` 2 turns, per rank (turns x rank).
5. Capstone **Moment of Clarity**: `alliesAround`, radius 4, cd 60, 0 MP, tags `buff`, `area`. Effects `cutCooldowns` 6 turns and `restoreMp` 4, both `to: 'other'` (each ally in the circle, the caster included). Use-when `[[foesInSight atLeast 3, abilitiesRecovering atLeast 2]]`.

Totals: Mending 7 + 8 + 4 + 5 = 24 (+1 with Call Back), Hexcraft 6 + 5 + 5 + 8 + 1 = 25, Insight 9 + 5 + 5 + 5 + 1 = 25; 74 spendable points in all (the page says "about 80"). Talent abilities per tree: Mending 2 (+ Call Back = 3), Hexcraft 4 (capstone included), Insight 4 (capstone included). Gates check: each row's gate is reachable from the rows above in every tree.

### New mechanics, and where
1. **Effect kinds `restoreMp` and `cutCooldowns`** (`src/content/bundles.ts`: `Effect` union, schema, `effectRefs`; not zone tick effects).
   - `{ kind: 'restoreMp', amount, to? }`: adds MP up to max. Handler in a new `src/sim/abilities/mpEffects.ts`, registered in `EFFECT_HANDLERS` the way `pushBack` is (`src/sim/combat/index.ts`). Potency scales the amount (rounded, at least 1). Event `mpRestored { actor, amount, source }`.
   - `{ kind: 'cutCooldowns', turns, to? }`: takes `turns` off every running cooldown of the target and deletes entries that reach 0, **except the ability that is the effect's `source`** (so Moment of Clarity never cuts its own cooldown). Same handler file. It reuses ETH-218's `cooldownCut` event (gets an optional `source`). A cut only shortens, so `cooldownCap` and the `combat.abilities` invariant hold; the cooldown values it reads are the stored ones, which `startCooldown` wrote from `resolveAbility` (ETH-037's single resolver).
   - Text: `describeEffect` ("Recovers 7 MP", "Takes 6 turns off every other ability's cooldown"), log lines ("Mira regains 7 MP (Clarity)", "Bram's Shield Bash is ready 6 turns sooner (Moment of Clarity)").
2. **Use-when clauses** (`src/content/abilities.ts` `Clause`, schema, `clauseText`; `src/sim/abilities/useWhen.ts` `judgeClause` and the `canEverPassUseWhen` switch):
   - `selfMpBelow { percent }`: the caster's MP is below that share of max (holds for the caster, whatever the affected set).
   - `hasStatus { statuses, atLeast? }`: affected members with any listed status (statuses checked by `ABILITY_KIND.refs`).
   - `engaged { atLeast? }`: affected members that are being hit: a living foe within 1 tile, or a foe whose last decision attacked that tile (the ally-side twin of `isHittingAlly`, one shared helper in `combat/focus.ts`).
   - `abilitiesRecovering { atLeast }`: the number of running cooldowns on the affected members, not counting the casting ability.
   - A new preference `engaged` in `ABILITY_PREFERENCES` and `PREFERRED` (0 when being hit).
3. **`abilityMod` additions** (`src/content/talents.ts`, `src/sim/abilities/state.ts`):
   - `addEffects: { effect, scale?, perRank? }[]`: effects added to the ability for the holder. `resolveAbility` returns them in `ResolvedAbility.extraEffects` (`perRank` multiplies `turns` by the rank). `runCast`, `scaledEffect` and `powerOf` iterate `[...def.effects, ...res.extraEffects]`. Schema and `talentChecks` limit them to `applyStatus` and `ward`, and the status must exist.
   - `potencyStatuses: string[]`: with `statusPotencyAdd`, only those statuses get the added potency. `talentChecks` requires the ability to apply each one.
4. **Stat `mpRecovery`** (`src/sim/stats/statIds.ts`): base 0, min 0, max 5, "Turns off the in-fight MP interval". `regenMp` uses `MP_INTERVAL_FIGHT - statValue(mpRecovery)`, never below 2. Check `PartyStats.tsx` and the stat-sweep tests so it shows with a label and a tooltip like the other stats.
5. **AI power of Renewing** (`candidates.ts` `powerOf`): an `applyStatus status.renewing` effect counts as its total heal (heal per turn x turns, capped at the missing HP), so Renew ranks sensibly against Mend. Ranking only; nothing else about the AI changes.
6. **Statuses** (`lorekeeperStatuses.ts`): `status.foreseen` (+2 evasion, helpful, tag buff, glyph) and `status.guided` (+2 accuracy, helpful), both `stacking: 'refresh'`, with name, description and hint. They go in Unravel's strip list (Q6).

### Codex, tooltip, log
- Every ability and status has `name`, `description` and `hint` in the game's voice. Talent nodes get descriptions that state the exact numbers (the existing talent renderer prints `abilityMod`, bundles and `describeConditional`; `addEffects` and `potencyStatuses` get words there). Use-when text comes from `usedWhenText`, so the four new clauses each need a `clauseText` line.
- Codex ability, status and talent entries need no new kind; they pass the existing Codex sweeps. Log lines for the two new events in `src/ui/shell/logText/`.
- Trace: each cast already names the ability and `judged.detail` ("2 allies below 70% HP"); new clauses return details such as "own MP at 18%", "being hit", "3 abilities recovering".

### Tactics fit (ETH-038)
The default Warden, Back line, Casters fits Hexcraft: Hush has tag `control` and `isCaster`, so Warden's control row and the Casters focus both aim at the same foes, and Frailty has tag `debuff`, so the *Softens targets* habit uses it. Mending fits any Healer pick. Insight's buffs are cast by the baseline pass (tag order heal, buff, control, debuff). A talent-gated role is proposed in Q2.

### Tests (fixed seed, hand-built maps)
- `test/content/lorekeeperTrees.test.ts`: three trees, orders 0 to 2; point totals above; every row reachable through the gates; one pick-one pair per tree in row 3; ability counts; every node has a hint and description; every `abilityMod` ability is granted in the same class; each tree's `fullTreeBuild` is legal; `talentBuildProblems` clean for a `rollRecruitBuild` of 40 over many seeds.
- `test/sim/lorekeeperAbilities.test.ts`: for **each ability**, one test where the use-when holds and the cast resolves (numbers at Wits 13), and one where each of its clauses fails and the AI does not cast it. Plus: Renew refreshed not stacked; Sanctuary Ward absorbs; Hush on a caster only and not on a Clear-voiced one; Frailty splash at Spreading Curse rank 2; Leaden Limbs radius at Creeping Cold rank 3; Unmaking on 3 foes; Clarity restores and respects max MP; Foresight; Unravel strips only listed statuses; Moment of Clarity cuts every other cooldown, not its own, and restores MP.
- `test/sim/lorekeeperTalents.test.ts`: each upgrade changes the resolved number as described (Gentle Hands, Wide Circle, Swift Mending, Patient Healer, Bulwark of Faith, Abiding Renewal, Deep Silence, Twisted Ink only on Weakened, Quick and Long Curse, Efficient Casting, Recall, Keen Analysis per rank, Second and Long Sight); Triage 25% edge (24 and 25); Malice on a plain sling blow against each of three statuses and none; Measured Breath's interval; Lore of Things raises the pickup identify chance and leaves ETH-142's one-roll rule alone.
- Mechanics: `test/sim/mpEffects.test.ts` (both kinds, potency, max, event), clause tests in `test/sim/abilityClauses.test.ts` for the four new kinds, `addEffects` and `potencyStatuses` in the talent test.
- Guards (§11.6): `EFFECT_POTENCY_CASES` gets `restoreMp` and `cutCooldowns` (0.5x, 1x, 1.5x); the clause and preference tables become exhaustive `Record<ClauseKind, ...>` sweeps; a talent-content sweep that every talent text names its numbers; the Codex sweeps and `reachabilityProblems` (talent-granted abilities count as reachable) stay green; the `combat.abilities` invariant after a cooldown cut; `ABILITY_PREFERENCES` sweep.
- One AI test each for: baseline Lorekeeper with the full Insight tree restores MP when low and then keeps healing; Warden uses Hush on a caster.

### T0 and smoke
- T0: 20 seeds, trees unowned (no Training Grounds), `t0-main` vs this branch with `--compare`; expect metrics and state hashes identical. `STATE_VERSION` does not change (no new run state; the stat and clauses are not stored).
- Smoke: `npm run sim -- --seeds 20 --upgrades upgrade.training_grounds --talents random:40` with a Lorekeeper-heavy party (`--classes lorekeeper,lorekeeper,vanguard,outrider`, as ETH-217's harness allows), then `random:10`. Expect no invariant errors, legal builds, and the new casts appearing in the trace.
- `npm run check` green before the PR.

### Call Back handover to ETH-173 (Q1)
The tree item leaves the row-5 Mending slot open and fixes these names so ETH-173 only adds content and engine work:
- Node `talent.lorekeeper_call_back`, kind `capstone`, row 5, column 0, tree `talent_tree.lorekeeper_mending`, granting `ability.call_back` (target `ally` extended to a fallen ally, 12 MP and a reagent, once a floor, use-when "an ally has fallen on this floor and no foe within 3"). The gate needs 20 points in rows 1 to 4; Mending holds 24, so it stays reachable.
- ETH-173 must: allow `oncePerFloor` on a cast ability (today `abilityProblems` limits it to would-fall triggers), add a `revive` effect kind with a dead-ally target in `targets.ts` (every other target filter keeps skipping the dead), the reagent item and shop entry, the invariant and `STATE_VERSION` bump, and extend `test/content/lorekeeperTrees.test.ts` (24 becomes 25 points, a capstone check).
- Until it lands, no adventurer can reach a capstone in Mending; random recruits that pick Mending just fill its rows, and `fullTreeBuild('mending')` has no capstone (the found-adventurer case, M7, is far off).

### Decisions (Nate, 2026-12-06) and how they were built
1. **Call Back** is an inert, locked placeholder: node `talent.lorekeeper_call_back` (Mending, row 5, column 0) with the generic `locked` text field on the talent def and no grants. It shows in the tree and Codex ("Arrives with ETH-173"), cannot be bought (`canSpendPoint`, `talentBuildProblems`), and is skipped by `fullTreeBuild` and `rollRecruitBuild`. Spendable points stay 74. **ETH-173 must:** remove the `locked` field and set `grants: [{ kind: 'ability', ability: 'ability.call_back' }]`, add `ability.call_back`, allow `oncePerFloor` on cast abilities, add a `revive` effect and dead-ally target, the reagent, the invariants and the `STATE_VERSION` bump, and update `test/content/lorekeeperTrees.test.ts` (24 becomes 25 points, a capstone check, the placeholder tests).
2. **Hexer** role granted by Frailty (`tactic.hexer`, Lorekeeper only). It mirrors Warden's structure (Healer heal rows first, then debuff and control disables, then hang back), so it heals before it curses; the Phase 1 text said "debuff first".
3. **Clarity** keeps the page's wording through a new `partyHpBelow { percent, atLeast? }` clause (an ally other than the caster below 60% max HP, in sight). Departure: 60% is my choice.
4. **Lore of Things** is +20 identify per rank.
5. Q5 to Q10 as recommended. Correction to Q7: `scaledEffect` rounds potency, so Renewing is potency 2 at Wits 13 and still 2 at Wits 26 (3 from Wits 39).
6. **addEffects** landed first in its own commit (96f0723) for ETH-201: an added effect on a self-targeted ability lands on the caster.

### Open questions for Nate (answered above)
1. **Call Back's slot.** Recommend **ETH-173 adds the node and ability** (above), so the game never carries a capstone that does nothing. Alternative: this item registers the node with an inert placeholder ability that can never fire, and ETH-173 fills it in. A random recruit that races to Mending would then spend its capstone point on nothing until ETH-173 lands.
2. **A themed role from a tree.** Recommend one: **Hexer**, granted by the Frailty node (`{ kind: 'tactic', tactic: 'tactic.hexer' }`, Lorekeeper only). It is Controller-flavoured: the best `debuff` on the biggest threat first, then the best `control`, then Healer's rows. The default Warden stays free and class-only. Mending and Insight grant none (Healer and Warden already cover them). It costs one `defineTactic`, a test and Codex text in this item. Alternative: none now, and revisit in ETH-146 once the trees are played.
3. **Clarity's "or an ally hurt".** The use-when on the page is "own MP below a third, with a foe in sight or an ally hurt". An ally-hurt clause needs a party-wide check the single-target sets don't give. Recommend **foes in sight only**: with no foe in sight the Lorekeeper rests and recovers MP twice as fast anyway. Alternative: one more clause, `partyHpBelow`.
4. **Lore of Things.** The page says "20% chance per rank to know an item's type when it is picked up" and flags an identify-on-pickup hook. The pickup roll already exists (`tryIdentifyOnPickup`, ETH-142's one roll per item). Recommend **+20 `identify` per rank** (a stat modifier, no new hook): the roll identifies the whole item rather than only its type, and the stat also helps other identify checks. Alternative: a dedicated type-only hook.
5. **Twisted Ink and Exposed.** Frailty applies two statuses, and `statusPotencyAdd` would strengthen both. Recommend the new **`potencyStatuses` filter** so only Weakened gets the extra (the page's text). Alternative: accept both, with Exposed taking -1.5 armor per stack.
6. **Unravel's and the clause's "helpful status".** `which: 'helpful'` would also strip Steadied (the stun-immunity a foe gets after a stun), Clear-voiced and Wary, which are not what the page lists. Recommend an **explicit list: Emboldened, Hasted, Warded, Fortified, Regenerating, Inspired** (the page's six), used by both the effect and the `hasStatus` clause. Alternative: `which: 'helpful'` with Steadied and Clear-voiced excluded.
7. **Renew's strength.** The page says "1 a turn, scaled by Wits" without a rate. Recommend potency 1 + Wits/26: 2 a turn at Wits 13 (16 over 8 turns, a third more than Mend, spread out and at 8 turns of cooldown), 3 at Wits 26. Cheap to change; ETH-146 tunes it.
8. **Frailty's trigger.** The page says "the strongest foe in sight is fighting an ally and isn't Weakened". Built as: any foe that is hitting an ally and isn't Weakened, strongest first (`prefer: ['strongest']`). This differs only when the strongest foe in sight isn't fighting yet; the Lorekeeper then curses the one that is. Recommend this.
9. **"Being hit" means "a foe is next to the ally or just attacked it".** The sim keeps no record of recent damage taken, and a damage log would be new run state. Recommend the adjacent-or-targeted reading (it is what `isHittingAlly` already uses). A ranged foe shooting an ally from afar counts only when its last decision targeted that tile.
10. **Total points.** The trees come to 74 spendable points (75 with Call Back), against "about 80" on the page, because the page's rows give 24 to 25 each. Recommend leaving it; no node is added.

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. Insight stays a utility tree. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): the conditional modifier and status removal moved to ETH-218, and this item now depends on it instead of on ETH-200 and ETH-201.
- 2026-12-06: Started. Spec written for Nate (no code yet).
- 2026-12-06: Spec approved by Nate (decisions above). Built: three trees, ten abilities, Hexer role, restoreMp and cutCooldowns effects, five new clauses, potencyStatuses, mpRecovery stat, locked Call Back placeholder. `npm run check` green. Status pending-review.
- 2026-12-06: Gemini review (PR #183) addressed: restoreMp clears a full-MP mpClock; powerOf reads heal-over-time from the status (no hard-coded id); potencyStatuses in talent text; statusWouldLand counts addEffects; lacksStatus text uses the status name; a to:self effect now lands on a living caster even when the stand-in target died; clause and preference sweeps, talent-text sweep and two full-turn AI tests added; design page updated.
- 2026-12-06: Done. Re-verified at 8668b86 (check 2412 green; T0 against a667531 identical, all 20 hashes match) and merged on Nate's go-ahead.
