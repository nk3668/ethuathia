---
id: ETH-228
title: Monster abilities on the ability engine, with MP and cooldowns so monster healing runs out
type: feature
status: done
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
- [x] Monster defs list abilities (by id) instead of the `bolt` / `mend` / `bolster` fields. Monsters have an MP pool where they need one; templates and elite traits can add abilities or MP.
- [x] The monster AI chooses among its abilities through the engine's use-when conditions and cooldowns, within the monster's role behavior (ETH-040). The trace names the ability and why.
- [x] **Finite healing:** monster heal abilities cost MP, have cooldowns, or both, and monster MP regenerates slowly or not at all. The Codex and the monster tooltip show the ability, its cost and its cooldown, and the log says when a monster is out of MP ("The Grave cantor's chant falters: it is spent").
- [x] Adventurer abilities that drain MP, or Controller effects such as silence, now work on monster casters. Add them where an existing ability's text implies it; new ones belong to M5 content items.
- [x] **Stage 1, the port:** the existing powers move onto the engine with no MP cost and no cooldown. T0 (20 seeds) matches main.
- [x] **Stage 2, the costs:** add MP and cooldowns. Report the turn-cap count for party 3 and party 4 before and after (progressed, 100 seeds, the ETH-146 runs). The M4 baseline is 29% (fresh) and 25.5% (progressed) for party 4. Change no other difficulty numbers. ETH-166 balances.
- [x] Fixed-seed sim tests on a hand-built map: a mender runs dry, and a cooldown stops a heal. Content validation checks ability references. Codex and §11.6 guards are extended for monster abilities.

## Notes
- Monster MP regeneration and the costs are tuning: pick a starting value, record it, and leave the rest to ETH-166.
- Out of scope: new monsters (ETH-042), uniques and mini-bosses (ETH-041), elite traits (ETH-052).

## Spec
Written 2026-12-08 before any code. Stage 1 and Stage 2 are separate commits; Stage 1 must be a pure port.

### What exists today (findings)
- Monster powers are three optional def fields (`bolt`, `mend`, `bolster`), read by `rolePowers` (`src/sim/combat/roles.ts`) through `monsterPowers` (def, then template `powers` overrides). They are used by three rule actions (`act.cast_bolt`, `act.mend_ally`, `act.bolster_ally`), `act.hang_back` (reach), `cond.in_bolt_range`, `threat.ts` (`act.cast_bolt` is proactive), `statusAi.ts` (taunted bolt), `focus.ts` (caster / ranged classification), `death.ts` (bolt name in the death cause), the combat actions `bolt` and `aid` (`actions.ts`), the `aided` event and its log text, and the Codex monster and template renderers.
- The ability engine (`src/sim/abilities/`) is adventurer-only in three places: `abilitiesOf` reads `entity.adventurer.abilities`; `regenMp` returns early unless `faction === 'party'`; `act.cast_ability` returns `null` unless the actor is a party member with abilities. Everything else (`castBlocker`, `runCast`, `candidatesOf`, `useWhen`, targeting, cooldown ticking) takes any `ActorEntity`.
- Monsters spawn with `mp: 0` (`src/sim/combat/monsters.ts`). The `mp` stat has base 0 and the `combat.abilities` invariant already checks `mp <= statValue('mp')`, so a monster's MP pool can be an ordinary stat.
- Silence already works on monsters: `status.silenced` blocks `bolt` and `aid` (`silencingStatus`), and `castBlocker` checks it too. Hush and the Hexcraft capstone are live against casters today. There is **no drain-MP effect or ability anywhere** (the only MP effect kind is `restoreMp`; "Draining" is an HP-leech enchantment).
- The Basalt giant heals itself 1 HP a turn through a `trigger.turn_start` bundle. That is not a power, so this item does not touch it, but it is the other half of the stalemate ETH-146 saw (Decision 1).

### Data model
- **Monster abilities are `AbilityDef`s in the same `ABILITIES` registry**, ids `ability.m_*` (for example `ability.m_mend`, `ability.m_grave_chant`, `ability.m_bog_slime`), defined in a new `src/content/monsterAbilities.ts`. One engine, one Codex ability renderer, one tag system.
- `MonsterDef` loses `bolt`, `mend` and `bolster` and gains `abilities: readonly string[]` (ability ids, validated against `ABILITIES` through the existing ref mechanism, so a bad id fails content validation). It also gains an optional `mp` in its `stats` block (the existing `mp` stat), so the pool is read with `statValue(..., 'mp')` and template stat changes (`overlay.stats.add.mp`) raise or lower it with no new code.
- Role validation moves to tags: a caster needs an ability tagged `damage` and `ranged`; a support needs one tagged `heal` or `buff`.
- Templates: `MonsterTemplateDef.powers` is replaced by `abilities?: string[]` (added to the monster's list, deduplicated; a template gives "a new way to fight", as `Spiteful`'s sour hex does today) plus the existing stat changes for MP. Elite traits (ETH-052) use these two seams, so ETH-052 needs no engine work.
- `AbilityStrike.weapon` gains `'natural'`: a blow with the caster's own accuracy and damage and no wielded weapon, at the ability's numeric `range`. The Stage 1 bolt is `strike: { weapon: 'natural' }`, `range: N`, tags `damage` and `ranged`, `target: 'enemy'`, `prefer: ['nearest']`.
- `AbilityDef.cooldown` accepts `0` for "none" (schema min 0; `resolveAbility` keeps `max(1, ...)` only when `def.cooldown > 0`, and `runCast` skips `startCooldown` at 0). Needed so Stage 1 leaves no cooldown state behind and T0 stays exact. Adventurer content is unchanged (all have cooldown >= 1).
- The per-monster flavour text ("gob of bog-slime") becomes the ability's `name` and `description`; the death cause and log use it.

### Using the engine, within role behavior
- The role rule lists (`SUPPORT_RULES`, `CASTER_RULES`) and their order stay as they are, so ETH-040 behavior is unchanged. The three rule actions become thin tag selectors over the shared candidate machinery (`candidatesOf` / `chooseBest`, restricted to the monster's own abilities):
  - `act.cast_bolt` picks the best ready `damage` + `ranged` ability and emits a `cast` request.
  - `act.mend_ally` picks the best ready `heal` ability.
  - `act.bolster_ally` picks the best ready `buff` ability.
  - Ability `useWhen` carries the old per-action gates: bolster is `engaged` + `lacksStatus`; mend is `hpBelow 100` on the target (the rule condition `cond.ally_hurt 75%` stays the trigger).
  - Target choice reproduces the old picks (nearest enemy; most hurt ally with id tie-break; first spurrable ally) through `prefer`, so Stage 1 is identical. Where `chooseTarget` would pick differently, the action keeps its old target selection and only the casting goes through the engine. T0 decides.
- `abilitiesOf(entity)` returns the adventurer's abilities, or for a monster the def's plus its templates' (`monsterAbilityIds`). `act.cast_ability` stays adventurer-only; monsters get no free-form "best ability" rule until M5 content needs one (ETH-042 / ETH-041 can add a role rule that selects by tag, the same way).
- Hang back uses the shortest reach among the monster's `heal` / `buff` abilities. `cond.in_bolt_range`, `threat.ts`, `statusAi.ts`, `focus.ts` and `death.ts` read helpers (`rangedAbilityOf(actor)`, `monsterAbilitiesWith(actor, tag)`) in `src/sim/combat/roles.ts` or a new `src/sim/abilities/monster.ts`, not the removed fields.
- Removed once unused: the `bolt` and `aid` actions with `BoltRequest` / `AidRequest`, the `aided` event, `rolePowers`, and the three power schemas. The `aided` log text and the `runMetrics` case move to `abilityUsed`. Saves hold no monster power state, so there is no save migration. Stage 2 keeps monster MP in `actor.mp` and cooldowns in `actor.cooldowns` (both already in state and serialization), so no `STATE_VERSION` bump is expected (confirm in the build; bump once with a migration if not).
- Trace: the rule's `detail` names the ability and why, from `candidateText` ("casting Grave chant on Bram (30% HP)"). When the ability is wanted but blocked, the trace says why ("Grave chant needs 2 MP, has 0").

### Log, Codex and tooltips
- Casting logs through the existing `abilityUsed` text, plus a new `monsterSpent` event: when a monster's MP falls below the cheapest cost of an ability it uses, once per fight: "The Grave cantor's chant falters: it is spent." (the monster's name and the ability's name; generic form "[name] falters: it is spent"). It re-arms when MP regenerates to that cost.
- Monster Codex entry (full-stats tier, 10 kills): an "Abilities" section lists each ability as a link to its ability entry, with range, MP cost, cooldown and a one-line effect ("Mend: heals an ally 6 HP, range 4, 2 MP, cooldown 3 turns"), and the pool: "Magic: 10 MP, recovers slowly when no enemy is in sight". The enemy tooltip shows MP "6/10" and each ability's ready or recovering state. The template Codex renderer lists the abilities and MP change it grants.
- Ability Codex entries for `ability.m_*` are discovered by seeing the ability used (`abilityUsed` probe) and show "Used by: Grave cantor". `probesByKind` (`test/ui/codex.test.tsx`) gets the probe for monster abilities.

### Stage 1 (commit 1): pure port, T0 identity
- New: `src/content/monsterAbilities.ts`; the engine changes above (`abilitiesOf`, `'natural'` strike, cooldown 0, the monster helper module).
- Convert every monster with a power: Mire toad, Glimmer-spore, Tarn creature, Moss tender, Gloomchanter, Grave cantor, Shroudweaver, and the Spiteful template (sour hex). All with no MP cost and no cooldown, so behavior is identical.
- Gate: `npm run sim -- --seeds 20 --compare origin/main` shows 0 state-hash diffs. A diff means a targeting or tie-break difference: fix it in the action, not the numbers.
- Tests in this commit: the existing role tests (`test/sim/roles.test.ts`, `monsterTemplates.test.ts`, `tacticsRoles.test.ts`) updated to ability data; new `test/sim/monsterAbilities.test.ts` port cases (a caster bolts at its range and not one tile beyond; a support mends the most hurt ally below 75%; bolster not on a spurred ally; a silenced monster casts nothing, through `act.cast_bolt` and `act.mend_ally`).

### Stage 2 (commit 2): costs, cooldowns, regeneration
- Add MP pools, `mp` costs and cooldowns to the supports' abilities, monster MP regeneration, the "spent" event and Codex text. Nothing else changes (no HP, damage, spawn or danger numbers).
- Regeneration: generalize `regenMp` to monsters. A monster regains MP only **while no enemy is in sight**, 1 MP every `MP_INTERVAL_MONSTER` = 6 own turns (adventurers: 3). In sight of an enemy it does not recover at all, so a mender in a standing fight runs dry and stays dry. Waiting does not speed it up for monsters.
- Starting values (knobs in `monsterAbilities.ts`, recorded here; balance is ETH-166's):

| Monster | MP pool | Mend | Bolster | Bolt |
|---|---|---|---|---|
| Moss tender | 6 | 3 HP, 2 MP, cooldown 3 | emboldened 5 turns, 1 MP, cooldown 6 | none |
| Gloomchanter | 8 | 4 HP, 2 MP, cooldown 3 | emboldened 6 turns, 1 MP, cooldown 7 | none |
| Grave cantor | 10 | 6 HP, 2 MP, cooldown 3 | hasted 4 turns, 1 MP, cooldown 5 | none |
| Casters (toad, spore, tarn, Shroudweaver, sour hex) | 0 | none | none | free, no cooldown (unchanged) |

  So a Grave cantor mends at most 5 times (30 HP) before it is spent, a Gloomchanter 4 times (16 HP), a Moss tender 3 times (9 HP), fewer if it also bolsters; the cooldown caps the pace at one mend per 3 turns even with MP left. The bolts stay free because casters are not the stalemate cause and the item says to change no other difficulty numbers.
- Measurement (recorded in the Log with the commit hash): the ETH-146 runs, `--preset progressed`, 100 seeds, `--party 3` and `--party 4` (the Vanguard, Lorekeeper, Reaver, Outrider mix via `--classes`, and mono Vanguard x3 and x4 as the worst cases), reading the `hit turn cap` row and the outcome split of `npm run sim` / `tools/compare.ts`. Before is `origin/main`, after is the Stage 2 commit, through `--compare`. The M4 baseline for party 4 is 29% fresh and 25.5% progressed, so one fresh pass at party 4 is included. Report the counts; ETH-166 balances.
- T0 is expected to fail for Stage 2 (it changes behavior by design): record that and why. Plus a 20-seed smoke run: no stalls, crashes or collapse in win rate.

### Which adventurer effects are live on monsters
- **Silence** (Hush, the Hexcraft capstone): already blocks bolt and aid. After the port it blocks every monster ability through `castBlocker`, and the AI skips them (the rule falls through to the next, as now). Tested.
- **Cooldown effects** (`abilitiesRecovering`, kill-cut) are adventurer-side only: unaffected.
- **MP drain**: nothing in existing text implies one (there is no drain effect), so no new ability is added here. The engine is ready: a `drainMp` effect kind would sit next to `restoreMp`. See Decision 3.

### Files expected to touch
- Content: `src/content/monsters.ts` (fields, schema, roles), `src/content/monsterAbilities.ts` (new), `src/content/monsterTemplates.ts`, `src/content/abilities.ts` (cooldown 0, `'natural'` strike, problems), `src/content/index.ts`, `src/content/registries.ts`.
- Sim: `src/sim/abilities/{state,cast,regen,candidates,targets}.ts` and a new `monster.ts`, `src/sim/combat/{roles,actions,statusAi,threat,focus,death,monsters,overlay,index}.ts`, the event definitions (new `monsterSpent`, removed `aided`), `src/sim/snapshot.ts` (enemy MP and abilities in the view), the `combat.abilities` invariant.
- UI: `src/ui/codex/renderers/{monster,template,ability}.tsx`, `src/ui/shell/logText/combat.ts`, `src/ui/stores/runMetrics.ts`, the enemy tooltip.
- Docs: `docs/ARCHITECTURE.md` (the ability engine now serves monsters), `docs/DIFFICULTY_PHILOSOPHY.md` (a line under M4/M5 on finite monster support), this item.

### Tests (fixed seed, hand-built maps)
- A mender runs dry: a Grave cantor with 4 MP behind a brute that a hero keeps hitting, over ten turns: it mends twice, the log has the "spent" line, later turns fall through to the next rule, the brute is not healed again, and with an enemy in sight its MP never recovers.
- A cooldown stops a heal: a cantor with plenty of MP mends on turn 1, is blocked on turns 2 and 3 (the trace says "recovering: 2 turns"), mends again on turn 4. Same for the bolster cooldown.
- Regeneration: out of sight of any enemy a monster regains 1 MP per 6 turns up to its pool, and the "spent" notice re-arms.
- Silence blocks monster abilities (port and Stage 2), and a spent or silenced support still plays its fallback rules (`act.fall_back`, `act.hang_back`).
- Template abilities and MP: a template adding `ability.m_sour_hex` makes the monster cast it; a template adding MP gives the pool.
- Content validation: every `MonsterDef.abilities` id resolves; a caster must have a `damage` + `ranged` ability and a support a `heal` or `buff` one; a monster `heal` ability with `mp: 0` and `cooldown: 0` fails ("monster healing must cost MP or have a cooldown", from Stage 2, so finite healing cannot regress); `tools/validate-content.ts` and `tools/content-reachability.ts` accept the new defs.
- Guards (`docs/ARCHITECTURE.md` §11.6): extend the `combat.abilities` invariant (monster abilities known and owned, cooldowns within the cap, MP within the pool); the Codex discoverability sweep covers every `ability.m_*` through the `abilityUsed` probe; the non-spoiling log sweep covers `monsterSpent`; the serialization round trip includes a monster mid-cooldown.

## Decisions
Nate, 2026-12-08, accepting the recommendation on each question:
1. **Basalt giant's self-regeneration:** leave it alone. Stage 2 reports how many of the remaining turn caps involve it.
2. **Monster MP recovery:** 1 MP per 6 own turns, only while no enemy is in sight. A monster in a standing fight never recovers.
3. **MP drain:** no drain effect now. Silence is already live on monsters; M5 content can add a `drainMp` effect.
4. **If Stage 2 does not cut the turn caps enough:** report the counts only and retune nothing here. ETH-166 balances.

## Log
- 2026-12-08: Created in M5 planning with Nate. It is M5's foundation item (wave 1).
- 2026-12-08: Started (in-progress). Spec and four questions for Nate written; no game code yet.
- 2026-12-08: Nate answered the four questions (see Decisions). Stage 1 built: the three role powers are `ability.m_*` abilities on the ability engine; T0 against origin/main shows 0 state-hash diffs (20 and 40 seeds). Two engine additions beyond the spec: an `earliest` ability preference (lowest entity id, so equal targets are picked as before) and monster ability use is not recorded as a Codex discovery until Stage 2.
- 2026-12-08: Stage 2 built: Moss tender, Gloomchanter and Grave cantor have MP pools of 6, 8 and 10; mends cost 2 MP with a 3-turn cooldown (heal 3, 4, 6), spurs cost 1 MP with a cooldown of 6, 7 and 5; bolts stay free. Monster MP recovers 1 per 6 own turns only while no enemy is in sight. New `monsterSpent` event and log line, a skipped-rule trace note, enemy MP in the foe tooltip, Codex Magic row and "Used by" row, and content checks (a monster heal must cost MP or have a cooldown, and a cost needs a pool). T0 against origin/main fails by design (all 20 seeds end differently). Turn caps, 100 seeds, `--compare origin/main` (before, after): party 3 progressed 21 -> 0 (wins 77% -> 100%); party 4 progressed 26 -> 0 (74% -> 99%, 1 retreat); party 4 fresh 25 -> 0 (74% -> 99%, 1 retreat). Basalt giant note: no turn caps remain, so it accounts for none of them. Reported only, nothing retuned (ETH-166 balances); the win rates now sit far above the bands, which is the balance item's to review.
- 2026-12-08: Review follow-ups. The "spent" line now fires when a cast takes MP below the cost of a heal the monster could afford before, and names that heal. `STATE_VERSION` 50 with a 49 -> 50 migration (`src/sim/migrate.ts`: living monsters whose def has a pool get `stats.base.mp` and full `actor.mp`); a round-trip test covers a monster mid-cooldown with partial MP and a running MP clock. Template checks: a free heal, or an MP cost that a monster it fits cannot pay (def pool plus the template's `stats.add.mp`), is reported. Classes and talents may not hold `ability.m_*` ids. `act.bolster_ally` notes "no bolstering now: ..." in the trace like mend, and the reason names the heal the engine would have chosen. Stale `rolePowers` / `monsterPowers` names fixed. Log lines: an adventurer strike ability (Shield Bash, Aimed shot) also logs "uses X on Y" plus the hit or miss line, so monster bolts keep both lines. 20-seed smoke after the changes: 20 wins, 0 turn caps, 0 deaths.
- 2026-12-08: Done (PR open). Stage 1 T0 identity: 0 state-hash diffs vs main on 20 and 40 seeds. Stage 2 turn caps at 100 seeds, main -> now: party 3 progressed 21 -> 0 (wins 77% -> 100%), party 4 progressed 26 -> 0 (74% -> 99%), party 4 fresh 25 -> 0 (74% -> 99%). Tallies, 20 solo fresh seeds (main / Stage 1 / Stage 2): mend casts 13055 / 13055 / 433, spur casts 1796 / 1796 / 413, bolt casts 1798 / 1798 / 1207, monster heal HP 49980 / 49980 / 1839, deaths 8 / 8 / 0. Bolts were not blocked: free-bolt monsters cast at about their old rates, and the total fell only as the stalemate fights shortened. For ETH-166: win rates of 99-100% are far above the bands, the MP and cooldown values are starting values, and stuck detection still fires in 8-12 of 100 runs. STATE_VERSION 50 with the 49 -> 50 migration in `src/sim/migrate.ts`; ETH-045 (PR #199) stays on 49, so whichever merges second renumbers.
