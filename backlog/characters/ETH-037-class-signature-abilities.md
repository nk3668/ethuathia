---
id: ETH-037
title: Ability engine - class abilities with targeting, cooldowns, MP and use-when conditions
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-034, ETH-057, ETH-192, ETH-182]
created: 2026-11-17
updated: 2026-12-04
---

## Summary
The engine for class abilities: active skills and spells, defined as data and used by the AI with no per-ability code. Each class's starting abilities are ETH-205, the ability bar and possessed casting are ETH-206, and the talent trees (ETH-088, ETH-200 to ETH-204) add more abilities on top of this engine.

## Why
M3 left the Healer with no heal that reaches an ally, the Back line with no ranged attack, and the Lorekeeper's supplies as the only `control` and `debuff` source. Class abilities fill those gaps and give each class its own part in a fight. Nate's decisions (2026-12-04):
- The Lorekeeper is the best healer, and its heal reaches every ally within a range.
- Every other class has a minor heal: self-only, a small ally heal, or a heal over time.
- Each talent tree holds 3–4 thematic abilities that the AI uses in the right situations.
- Every class starts with 1–2 abilities before any talents.
- Every ability has a cooldown, and stronger spells also cost MP.

See `CLAUDE.md` §4 (Class Mastery and talents) and §5.2.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate), with the ability rules from stage 1 of the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html))
- [ ] **Abilities are content** (`src/content/`), validated at load. Each declares:
  - effects, built from the existing effect and bundle system (ETH-057)
  - targeting: self, one ally, allies within a radius, one enemy, or enemies in an area. Line of fire is sight plus range, as `canSee` uses for monster bolts
  - range
  - cooldown in turns (every ability)
  - MP cost (stronger spells only)
  - ability tags (ETH-192)
  - a **use-when condition** in data, e.g. "2+ allies in range below 60% HP", "3+ enemies in the area", or "the target isn't already affected"
- [ ] `ClassDef` gains an `abilities` field (the starting abilities), and a run's adventurers carry their abilities. Nothing ships in it yet: ETH-205 fills it.
- [ ] **MP becomes a working pool.** Current MP (`ActorPart.mp`) is spent, and recovered by option B, "calm and rest" (Nate, 2026-12-04): 1 MP every 3 turns with no foe in sight, every 8 turns in a fight, and twice as fast while resting. Cooldowns and MP are run state with invariants and a `STATE_VERSION` bump.
- [ ] **Push back**, a new `Effect` kind (Nate, 2026-12-04): moves the target a set number of tiles straight away from the source, stopping at walls and other actors. The Breaker's *Overpower* and the Mistcaller's Undertow tree use it. Floor zones are a separate item (ETH-209).
- [ ] **The AI uses abilities with no per-ability code.** `TaggedSource` (`src/sim/ai/abilities.ts`) gains an `ability` kind that can target allies, so tactics still name tags only ("the best `heal` I have"). `act.tend_ally` (`src/sim/combat/tacticRoles.ts`, a stub today) heals allies through it. An ability is considered only when its use-when condition holds and it is off cooldown and affordable. With several candidates, the AI scores them. The trace and log say why ("Mira casts Mending Circle: 3 allies hurt").
- [ ] The baseline AI (no tactics) uses heals, buffs and attacks sensibly too.
- [ ] Codex, tooltip and log text for abilities as a content kind. Extend the §11.6 guards (`docs/ARCHITECTURE.md`) for any new `Effect` kinds and the new Codex kind.
- [ ] Sim tests with a fixed seed and hand-built maps, using test-only abilities, for targeting, cooldowns, MP and each use-when condition. T0 identity check: no class has abilities yet, so 0 hash diffs apart from the version bump.

## Seams with other items
- **ETH-199 (statuses, Gemini) is built in parallel.** Abilities apply its statuses through the existing `applyStatus` effect. ETH-199 ships *Silenced* with a flag that this engine honors. Whichever item merges second wires the check.
- **ETH-088 (talent engine, Gemini) starts after this item merges.** It adds talent nodes that grant an ability by id, so keep the ability lookup by id simple and public.
- **ETH-205** fills `ClassDef.abilities`. **ETH-206** adds the party-card ability row and possessed casting. Keep the cast action a normal `ActionRequest`, so possession only needs keys and a target picker.

## Spec (draft for Nate)

Read against `main` at ETH-182, ETH-199 (PR #157, statuses, `silencingStatus`, the `ward` effect) and ETH-208 (`strike.ts`, `shoot.ts`). Nothing below is built yet. "The design page" is `docs/design/m4-classes.html`.

### Spec decisions (Nate, 2026-12-04)
1. **Triggers: both forms are in this item**: `trigger: 'kill'` (Blood Tithe) and `trigger: 'allyWouldFall'` (Last Bastion). See "Triggers" below.
2. **Spells always hit and ignore armor.** The `damage` effect stays as it is; Ember Bolt uses `spread`.
3. **Approved as recommended:** abilities before potions; the MP clock in the caster's own turns (resting means `wait`, a fight means a foe in sight); heal choice by HP restored, then cost; tag order heal, buff, control, debuff, damage; `resolveAbility` as the single resolver; `ActorView.abilities` in the snapshot.

### 1. The ability content kind

New file `src/content/abilities.ts`; ids are `ability.*`; registry `ABILITIES`, kind `ABILITY_KIND` (added to `CONTENT_KINDS` and `HINT_REQUIRED_KINDS`: a hint is required). Like items, the tag field is `abilityTags` (the closed ETH-192 list), not the free-form `tags`.

| Field | Type | Meaning |
|---|---|---|
| `id`, `name`, `description`, `hint`, `tags` | `Def` | As every def. `tags` stays free-form (usually `[]`). |
| `abilityTags` | `AbilityTag[]` (1 or more) | What tactics ask for ("the best `heal` I have"). |
| `target` | `'self' \| 'ally' \| 'alliesAround' \| 'enemy' \| 'enemiesAround'` | Section 2. |
| `notSelf` | `true?` | `ally` only: the caster is not a valid target (Guardian, Battle Orders). |
| `range` | `number \| 'weapon'` | Tiles (diagonals count 1). 0 for `self`. `'weapon'` is the wielded ranged weapon's range (Aimed Shot). |
| `radius` | `number?` | `alliesAround` / `enemiesAround`: around the caster. `enemy`: a splash around the target. |
| `cooldown` | whole number, 1 or more | The caster's own turns (section 4). |
| `mp` | whole number?, default 0 | Spent on cast. |
| `strike` | `{ weapon: 'melee' \| 'ranged'; accuracy?: n; damage?: n }?` | The blow uses the wielded weapon through `strike()` (ETH-208) with these changes. `'ranged'` needs a ranged weapon in the main hand and sets the range. |
| `effects` | `AbilityEffect[]` | Below. May be empty only with a `strike`. |
| `useWhen` | `Clause[][]` | Section 5: an OR of AND-groups. Must have at least one group. |
| `prefer` | `Preference[]?` | Order among valid targets before the default (section 2). |

```ts
interface AbilityEffect {
  effect: Effect;          // the existing Effect (heal, damage, applyStatus, ward, pushBack, ...)
  scale?: { from: AttributeId | 'level' | 'maxHp'; per: number; into?: 'amount' | 'turns' | 'potency'; round?: 'floor' | 'round' };
  spread?: number;         // the amount varies by +/- spread, one combat-stream draw per effect per cast
  when?: 'always' | 'hit'; // 'hit': only if the strike hit and the target is alive
}
```

A `ClassDef` gains `abilities?: readonly string[]` (ids; checked by `CLASS_KIND.refs`, kind `ability`). A run's adventurer carries `AdventurerPart.abilities?: string[]`, filled in `createRun` from the class plus `AdventurerConfig.abilities?` (the hook ETH-088 uses to grant talent abilities). Left out when empty, so existing saves and hashes are untouched. Public lookups: `ABILITIES.get(id)`, `abilitiesOf(entity): AbilityDef[]`.

The three examples (the design page's numbers):

```ts
defineAbility({   // Lorekeeper starter: heals 6 + Wits/2 (12 at Wits 13)
  id: 'ability.mend', name: 'Mend', abilityTags: ['heal'], tags: [],
  description: 'Closes an ally’s wounds with a murmured word. Heals 6 plus half the caster’s Wits.',
  hint: 'A healer’s first word.',
  target: 'ally', range: 5, cooldown: 5, mp: 3,
  effects: [{ effect: { kind: 'heal', amount: 6, to: 'other' }, scale: { from: 'wits', per: 0.5 } }],
  useWhen: [[{ kind: 'hpBelow', percent: 50 }]],      // the target ally; lowest first by default
});

defineAbility({   // Vanguard starter
  id: 'ability.shield_bash', name: 'Shield Bash', abilityTags: ['control', 'damage'], tags: [],
  description: '…', hint: '…',
  target: 'enemy', range: 1, cooldown: 12,
  strike: { weapon: 'melee', damage: -1 },
  effects: [{ effect: { kind: 'applyStatus', status: 'status.stunned', turns: 1, to: 'other' }, when: 'hit' }],
  useWhen: [[{ kind: 'statusWouldLand' }]],           // not Steadied, not already Stunned
  prefer: ['caster', 'hitsAlly'],
});

defineAbility({   // Vanguard Breaker tree: push back, then Hobbled
  id: 'ability.overpower', name: 'Overpower', abilityTags: ['control'], tags: [],
  description: '…', hint: '…',
  target: 'enemy', range: 1, cooldown: 12,
  effects: [
    { effect: { kind: 'pushBack', tiles: 1, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.hobbled', turns: 3, to: 'other' } },
  ],
  useWhen: [[{ kind: 'isCaster' }], [{ kind: 'hitsAlly', allyBelow: 70 }]],
  prefer: ['caster', 'hitsAlly'],
});
```

Validation (zod, strict, plus a `check`): `strike` and `range: 'weapon'` only with `target: 'enemy'`; `radius` only with the area targets or `enemy`; `when: 'hit'` only with a `strike`; every `effect` passes `effectSchema` and its status ids are refs (`effectRefs`); `scale.into: 'turns'` only on `applyStatus` / `ward`, `'potency'` only on `applyStatus`; a `to: 'self'` effect on an `enemy` ability is allowed (a self-buff on use). Number caps: `range` at most 10, `radius` at most 5, `cooldown` at most 200, `mp` at most 30.

### 2. Targeting

| `target` | Valid target | Affected set |
|---|---|---|
| `self` | none (the request has no target) | the caster |
| `ally` | one living ally in sight within `range`, or the caster (unless `notSelf`) | that one |
| `alliesAround` | none | every living ally within `radius` of the caster and in its sight, the caster included |
| `enemy` | one living foe in sight within `range` | that foe, plus (with `radius`) foes within `radius` of it that the caster can see |
| `enemiesAround` | none | every living foe within `radius` of the caster and in its sight |

- **Line of fire** is sight plus range, as monster bolts and throws use it: `distance(...) <= range && canSee(state, caster, target)` (`src/sim/combat/roles.ts`). Bodies in between don't block. A tile target (the Warlord's banner) is ETH-209's.
- **Choosing a target** (AI): collect the valid targets whose use-when holds, then order them. Heals (`ally`): lowest HP share, then nearest, then id. `enemy`: the actor's **Focus** (`chooseTarget`, `src/sim/combat/focus.ts`) over the candidates, with the ability's `prefer` list applied first (`caster`, `hitsAlly`, `lowestHp`, `strongest`, `nearest`). Area targets have no choice to make.
- **No new `EffectTarget`.** The cast runs `runEffect` once per member of the affected set with `ctx = { self: caster, other: member }`; `to: 'other'` is that member and `to: 'self'` is the caster. `EffectTarget` stays `'self' | 'other'`, and an area ability is one list of effects, not a special case. Members are processed in entity id order.
- A target that dies mid-cast (the strike killed it) is skipped by later effects; `runEffect` already ignores dead targets.

### 3. Power scaling

All in data, through `scale`: the effect's own number is the base, and `from` adds `per x value`, rounded with `round` (default `floor`), never below the effect's minimum of 1. `from` is an attribute (`attributeValue`), `'level'` (`levelOf`) or `'maxHp'` (`statValue(..., 'hp')`). The table checks the design page:

| Ability | Data | Result |
|---|---|---|
| Mend | heal 6, `{ from: 'wits', per: 0.5 }` | 12 at Wits 13 |
| Mending Circle | heal 3, `{ from: 'wits', per: 1/3 }` | 7 at Wits 13 |
| Field Bandage | heal 5, `{ from: 'finesse', per: 0.25 }` | 8 at Finesse 15 |
| Second Wind | heal 1, `{ from: 'maxHp', per: 0.2, round: 'round' }` | 7 at 33 HP (1 + 6.6) |
| Hold Fast | ward 4, `{ from: 'level', per: 1 }` | 4 + level |
| Ember Bolt | damage 3, `spread: 1`, `{ from: 'wits', per: 0.25 }` | 2 to 4 + Wits/4 |

Weapon use is not scaling: a `strike` goes through `strike()`, whose damage already includes the wielded weapon and attributes. Aimed Shot is `strike: { weapon: 'ranged', accuracy: 2, damage: 2 }`. That needs two small changes to ETH-208's `strike.ts`: an `accuracyBonus` and a `damageBonus` in `StrikeOptions` (Shield Bash uses `damage: -1`; `rollDamage` still floors at 1), and `strike` returning `'hit' | 'miss'` (draws unchanged). Spell damage (`damage` effect) ignores armor and evasion, as every `damage` effect does today; see question 2.

All reads of range, radius, cooldown, MP and effect numbers go through one resolver, `resolveAbility(state, caster, def)`, which returns the def's numbers today. ETH-088's upgrade nodes ("Wide Taunt: +1 radius, -2 cooldown per rank") will adjust them there; this item does not design talent modifiers.

### 4. Cooldowns and MP

**State** (all optional, so absent means "nothing happened yet"):

| Field | Where | Meaning |
|---|---|---|
| `abilities?: string[]` | `AdventurerPart` | Ability ids, set at run start. |
| `cooldowns?: Record<string, number>` | `ActorPart` | Own turns left per ability, only entries of 1 or more. |
| `mpClock?: number` | `ActorPart` | Own turns accumulated toward the next MP. Only present while `mp < max`. |

**Cooldowns.** On cast, `cooldowns[id] = resolved cooldown`. At the **start** of the caster's turn (the `combat` domain's `turnStart` hook) every entry drops by 1 and entries reaching 0 are deleted. So cooldown 5, cast on turn T, is castable again on its own turn T+5. They count the caster's own turns (a Hasted caster recovers sooner, a Stunned one loses the turn but is still ticked, since the start hook runs first), carry across floors and are never saved between runs.

**MP.** `ActorPart.mp` is now spent by `cast` and recovered by option B. At the **end** of an adventurer's turn, when `mp < max`:

| Situation | Clock added this turn | Interval |
|---|---|---|
| No foe in sight (`visibleEnemies(...).length === 0`) | 1 | 3 |
| A foe in sight | 1 | 8 |
| Resting (the action just taken was `wait`) | 2 instead of 1 | as above |

When `mpClock >= interval`: `mp += 1` and `mpClock -= interval` (at most one MP a turn), capped at the `mp` stat. At full MP the clock is deleted. "Doubled while resting" is the clock gaining 2, so resting calm gives 1 MP about every 1.5 turns, resting in a fight about every 4. "Resting" needs the action just taken: `TurnCtx` gains `request?: ActionRequest` (the request `takeTurn` performed; absent for a stun-lost turn). That is a small read-only addition in `src/sim/domain.ts` and `src/sim/step.ts`. The `trigger.turn_end` hooks and natural HP recovery stay as they are.

Counting in own turns (not `state.turn`) is a choice: see question 4.

**Invariants** (`registerInvariant('combat.abilities', ...)`): every id in `abilities` is a known ability, only on adventurers; every key of `cooldowns` is in `abilities` and its value is a whole number from 1 to the def's cooldown; `mp` is a whole number from 0 to the `mp` stat; `mpClock` is a whole number from 0 to 7 and only while `mp` is below the maximum. They run inside `checkInvariants`, so every sim test checks them.

**Version.** `STATE_VERSION` 42 to 43 (rebased to main + 1 when it merges). No migration to write: a mid-run `RunState` is never saved (`ARCHITECTURE.md` §6.5, "the mid-run `activeRun` is not saved yet"), `deserialize` already rejects another version, and every new field is optional. The "State version" paragraph in `docs/ARCHITECTURE.md` gets the ETH-037 entry.

### 5. Use-when conditions

A closed, typed set. `useWhen` is an OR of AND-groups: the ability is a candidate when every clause of at least one group holds. "Affected" is the set from section 2 (for single targets, the one target). Clauses about the affected set take an optional `atLeast` (default 1): how many of its members must satisfy it.

| Clause | Holds when |
|---|---|
| `selfHpBelow { percent }` | the caster's HP is below that share of its maximum |
| `mpLeft { atLeast }` | MP after the cost is at least that (a reserve: Ember Bolt keeps 3 for Spring Rain) |
| `foesInSight { atLeast?, atMost? }` | foes in sight (`visibleEnemies`) |
| `foesNear { within, atLeast?, atMost? }` | foes within `within` tiles of the caster. "A foe adjacent": `within: 1, atLeast: 1`. "None adjacent": `within: 1, atMost: 0` |
| `affectedAtLeast { n }` | the affected set has at least `n` members (3 or more foes in the area) |
| `hpBelow { percent, atLeast? }` | affected members below that HP share (Mending Circle: `percent: 70, atLeast: 2`) |
| `lacksStatus { status, atLeast? }` | members without the status |
| `statusWouldLand { atLeast? }` | at least one `applyStatus` effect of the ability would take: the status is not on the member and not blocked by one it has (`canLandOn`, today in `controlRules.ts`, moves to the shared module) |
| `isCaster { atLeast? }` | members that are casters (`enemyKind(e).caster`) |
| `hitsAlly { allyBelow?, atLeast? }` | foes next to a party member, or whose last move struck one (`isHittingAlly`), optionally one below that HP share |
| `armorAtLeast { armor, atLeast? }` | foes with at least that armor (Sunder) |

Each clause has an `evaluate` returning `{ ok, detail }` (the detail feeds the trace: "3 allies below 70%") and a `describe` for the Codex ("Uses it when: ..."). One switch in `src/sim/abilities/useWhen.ts`, one zod option and one text case in content per clause; a new clause is one of each. The schema rejects `atLeast: 0`; `atMost: 0` is valid and tested at its boundary.

Examples: Second Wind `[[selfHpBelow 40, foesNear {within 2, atLeast 1}], [selfHpBelow 25]]`; Mending Circle `[[hpBelow {percent 70, atLeast 2}]]`; Earthshaker `[[affectedAtLeast 3]]`; Rallying Cry `[[affectedAtLeast 2, foesInSight {atLeast 2}]]`; Ember Bolt `[[mpLeft 3]]`.

### 6. The cast action

New action in the `combat` domain, one file `src/sim/abilities/cast.ts`:

```ts
interface CastRequest { id: 'cast'; ability: string; target?: EntityId }
```

- **parse:** `ability` is a string, `target` (when given) a positive whole number.
- **validate**, in this order, each with its own message: the caster has the ability; it is not Silenced (`silencingStatus(actor)`, ETH-199: "Silenced: cannot cast"; if ETH-199 has not merged when this is built, the check is added by whichever merges second, per the item's seam); the cooldown is 0 ("Mend is recovering: 3 turns"); MP is enough ("Needs 3 MP, has 2"); a `ranged` strike has a ranged weapon; the target matches the targeting (absent for `self` and the area kinds, present for `ally` and `enemy`; living; the right side; same floor; within range; `canSee`); the affected set is not empty. A failed cast costs no MP and starts no cooldown (`performAction` turns it into a wait, as for every action).
- **cost:** 100 energy, one normal turn.
- **execute:** (1) emit `abilityUsed` (below); (2) spend MP and start the cooldown; (3) run the `strike`, if any; (4) run each `effects` entry on every member of the affected set (scaled, `when` honored), with `source` = the ability id, so every `healed` / `damaged` / `statusApplied` event names it; (5) credit kills: a foe at 0 HP gets `killActor(..., { cause: caster.def, killer: caster, ranged })` (as `strike` does), so XP, Trophies and the kill log work, then `reapDead`; (6) foes hit by a `damage` or `applyStatus` effect run `alertMonsterOnDamage`.
- **events:** one new `CombatEvent`, `abilityUsed { actor, actorDef, ability, targets: EntityId[], floor, pos, names? }`, then the usual effect events. It discovers the ability in the Codex (mark `used`).
- **log:** "Mira casts Mend on Bram." / "Mira casts Mending Circle on 3 allies." / "Bram uses Shield Bash on the gloam rat." ("casts" when the ability costs MP, "uses" otherwise), in `src/ui/shell/logText/combat.ts` (163 lines today).
- **trace:** the AI's `ruleFired` detail, see section 7.
- **possession (ETH-206):** nothing extra; the player's key and target picker queue a `CastRequest` through `playerAction`, and the same `validate` explains a bad one.

### Triggers

A triggered ability is an ordinary `ability.*` def with `trigger` set and no `target`, `range`, `useWhen` or `prefer`; `cooldown` is required, and `mp` is allowed (default 0). The AI never chooses it; it fires on its event, starts its cooldown, and is logged and traced.

| `trigger` | Fires when | `to: 'self'` | `to: 'other'` |
|---|---|---|---|
| `'kill'` | the holder lands the blow or effect that kills a foe (the `killed` event, `killer` is the holder) | the holder | the victim |
| `'allyWouldFall'` | a hit or `damage` effect would take a living ally of the holder (not the holder) within `radius` tiles, on its floor, to 0 HP | the holder | the ally |

- `allyWouldFall` also needs `intercept: { leaveAt: 1 }`: the blow is cut down so the ally is left at 1 HP, then the effects run. (Last Bastion in the design page: "they stay at 1 HP and are Guarded for 3 turns, and the Vanguard gains Shield Wall": effects `applyStatus status.guarded 3 to 'other'` and `applyStatus status.fortified 5 to 'self'`; `radius: 3`, `cooldown: 50`.) Only that one intercept form exists. Blood Tithe: `trigger: 'kill'`, `cooldown: 4`, effect `heal 3` to `'self'`, scaled `{ from: 'level', per: 0.5 }`.
- Placement of the interception: at the two HP-drop points, `strike` and `runEffect`'s `damage` case, **after** the Ward (`absorbShield`) and after Guarded redirects the blow, so a blow the Ward absorbs fully fells nobody. One function, `interceptFall(state, victim, damage, emit)`, returns the damage to apply; it looks for a holder with an off-cooldown `allyWouldFall` ability (nearest first, then id), sets the cooldown, emits `abilityTriggered` and runs the effects.
- `kill` fires from `killActor` (after the `killed` event) through `fireKillTriggers`. Both forms need the holder alive, not Silenced for MP-costing triggers, and MP enough; otherwise they stay quiet.
- Event `abilityTriggered { actor, ability, other?, floor, pos }`; log "Bram's Last Bastion: Mira is left standing at 1 HP." / "Kerr's Blood Tithe: heals 4." The trace: no AI rule fires, so the log line is the trace; `ruleFired` is not emitted. Codex: `used`.
- Validation: `trigger` defs have no `target`, `range`, `useWhen`; `intercept` only with `allyWouldFall`, and `allyWouldFall` needs `radius` (1 to 5) and `intercept`; effects may use `to: 'self' | 'other'` only.
- Invariants and cooldown ticking are the same as for cast abilities.

### 7. AI

**Sources.** `TaggedSource` becomes a union:

```ts
type TaggedSource =
  | { kind: 'item'; index; item; def; power; reason }                        // as today
  | { kind: 'ability'; ability: AbilityDef; target?: Entity; affected: Entity[]; power: number; reason: string };
```

- `sourcesByTag(ctx, tag, target?, filter?)` gains an ability branch: every ability of the actor with the tag that is off cooldown, affordable, not Silenced, whose `target` kind and range reach `target` (or the actor itself when `target` is undefined; for `alliesAround` and `enemiesAround`, when the target is among the affected set), and whose `useWhen` holds for that target. Items stay as they are.
- A helper `requestOf(source, target?)` builds the `ActionRequest` (`use`, `throw` or `cast`). The four callers (`act.use_ability`, `act.disable_foe`, `act.soften_target`, `act.tend_ally`) call it instead of reading `source.index`, so no caller names an ability.
- `power` for `heal`: HP restored across the affected set, each capped at its missing HP. For `damage`: the damage of the effects (or of a strike, at its expected value). For other tags: the number of members affected.
- **Choosing among sources** in `bestByTag`: abilities rank before consumables (a renewable source before a limited one); among abilities, highest `power`, then lower MP cost, then shorter cooldown, then id; items keep the current rule (the weakest that covers, else the strongest). Question 3.
- `isWounded` (`threat.ts`), `habitYields` and `carriesHealingPotion`-style checks call `sourcesByTag(ctx, 'heal')`, so a heal ability that is usable now counts as "has healing". That follows the existing meaning of "can heal right now"; with no class abilities yet it changes nothing.

**`act.tend_ally`** (the stub): take the visible allies below 100%, most hurt first (by HP share, then id); for each, `bestByTag(ctx, tag, ally)`; the first with a source gives `requestOf(source, ally)` and the detail "tending Bram (30% HP) with Mend: heals 12, enough for the 9 missing". With none: the existing skipped text, "no healing that reaches allies, carrying on as normal" (rewritten to "no heal abilities that reach Bram, carrying on as normal" when the actor has abilities of the tag but none can reach). `act.use_ability` (self) and the Controller / Softens rows need no other change: abilities arrive as sources.

**Baseline** (no tactics). One new rule action, `act.cast_ability` (idle for stuck detection, as attacking is), and one baseline rule, `cond.always -> act.cast_ability`, placed **first** in `BASELINE_RULES`, before the items' urgent rules and `cond.stuck -> act.back_off` (as built; it follows Nate's "abilities before potions", so a heal is cast before a potion is quaffed), and so before `cond.fleeing -> act.flee`. It considers every ability the actor has with its use-when holding. While the actor is fleeing (`fleeingNow`), only `heal` and `escape` abilities are eligible (Second Wind "below 25% at any time" fires before the flee; an attack does not). It returns `null` at once for an adventurer with no abilities, so nothing changes for classes without them. Among candidates the tag order is fixed: `heal`, `buff`, `control`, `debuff`, `damage`, then the rest; within a tag, section 7's `power` order; `enemy` targets by Focus plus `prefer`. A tactic's own rows still come first.

**Trace and log wording.** The rule action name is "Cast"; the detail is `<ability> (<tags>): <why>`, where *why* is the first satisfied clause group's details: "Cast: Mending Circle (Healing, Area): 3 allies below 70% (Bram 30%, Sera 55%, Mira 60%)". Under a tactic it reads "Healer: Mend (Healing) on Bram: heals 12, enough for the 9 missing". With no source: "Controller: no control abilities, fighting normally", as `act.disable_foe` says today (ability sources now count in its check, so the text only appears when neither items nor abilities fit).

### 8. Push back

A new `Effect` kind in `src/content/bundles.ts` (type, zod option, `effectRefs` unchanged):

```ts
{ kind: 'pushBack'; tiles: number; to?: EffectTarget }   // tiles: 1 to 4
```

Handler `EFFECT_PUSH_BACK`, registered through the combat domain's `effectHandlers` (`src/sim/abilities/pushBack.ts`, about 70 lines). Rules:

- The mover is the effect's target. The origin is the other party of the event (`ctx.self` when the target is `other`, `ctx.other` when the target is `self`), so `to: 'other'` pushes the foe away from the caster.
- Direction: the unit step `(sign dx, sign dy)` from the origin to the mover (eight directions; the same tile as the origin is no push).
- Distance: `round(tiles x ctx.potency)`, at least 1. Each tile is tested with `stepBlocker` (wall, edge, closed door, diagonal through a doorway) and `blockerAt` (another actor or a blocking thing); at the first blocked tile it stops. The move uses `moveEntity`.
- Event: `pushedBack { actor, from, to, tiles, floor }`, with `tiles: 0` when the first tile is blocked ("the gloam rat holds its ground"). Log: "The gloam rat is knocked back 1 tile." No damage and no wall bump.
- A dead, rooted (ETH-199) or off-floor target is skipped. A pushed monster keeps its AI memory; the next decision plans from the new tile.

**Guards (§11.6):** `EFFECT_POTENCY_CASES` gets a `pushBack` case in `test/sim/stats.test.ts` (tiles 2 at potency 0.5 / 1 / 1.5 gives 1 / 2 / 3, in an open room); the `effectText` switches in `ui/codex/renderers/status.tsx`, `item.tsx` and `enchantment.tsx` get the new case ("knocks back N tiles").

### 9. Codex, tooltips, log

- Renderer `src/ui/codex/renderers/ability.tsx` (label "Abilities", grouped by first ability tag): fields Target, Range, Radius, Cooldown, MP, Tags (`abilityTagsText`, with `abilityTagsHint`), Effect (the `effectText` of each effect plus scaling: "heals 6 + half of Wits"), Uses it when (`useWhenText`). `key: true` on Cooldown, MP and Effect so `Explain` tooltips show them.
- Discovery: `abilityUsed` maps to `{ id, mark: 'used' }`.
- The class renderer lists a class's abilities (a small field; ETH-205 may extend it).
- Log text for `abilityUsed` and `pushedBack` in `logText/combat.ts`; the AI trace is the `ruleFired` detail.
- **Guards:** `probesByKind` in `test/ui/codex.test.tsx` gets `ability` (event `abilityUsed`); the ETH-143 reachability tool (`tools/content-reachability.ts`) counts an ability reachable when a class lists it (talent grants join with ETH-088); the secrecy property test (`test/sim/enchantIdentify.test.ts`) gets a case: a caster with unidentified potions and abilities chooses the same request whatever the potions really are (abilities carry no hidden state, and `sourcesByTag` still skips unidentified items); the log sweep (`test/ui/logText.test.ts`) runs the new events and finds no spoilers.

### 10. Tests and checks

Test-only abilities are registered in the test files with `ability.test_*` ids (the registry is per test file), on hand-built maps with fixed seeds, using a hand-built adventurer config with `abilities`.

- `test/sim/abilities.test.ts`: targeting for each of the five kinds (range edge, no line of sight through a wall, dead and wrong-side targets, `notSelf`, area membership and the caster included); scaling (each row of the section 3 table); cooldown (starts on cast, ticks at turn start, hasted ticks sooner, castable again exactly on turn T+N, stunned turn still ticks); MP (spent, refused when short with no cooldown started, regen clock for calm, fight and resting, cap at max, clock cleared at full); each use-when clause, true and false (including `atMost: 0`); Silenced refuses a cast; `strike` with `when: 'hit'` (a miss applies no status, a hit does); kill credit (XP and a `killed` event for an ability kill); push back (open ground, wall, closed door, another actor, diagonal, potency); invariants and a serialize round trip.
- `test/sim/abilityAi.test.ts`: `bestByTag` ordering (ability before potion, power, cost); `act.tend_ally` heals the most hurt ally in sight and says so, and carries on when nothing reaches; the baseline casts a heal at 50% and an attack in a fight, a fleeing actor casts only a heal; Focus picks the enemy; the tactic rows (Healer, Controller) use abilities with no per-ability code; the trace text.
- `test/content/abilities.test.ts`: schema accepts the three examples and rejects each invalid combination listed in section 1.

**T0 plan.** No class has abilities, so every new code path returns early: no `abilities` on any adventurer, no cooldowns, MP never spent so the regen hook does nothing, `act.cast_ability` returns `null`. The one visible change in state is the `version` field, and `stateHash` hashes the serialized state, so a compare across the bump would report a diff on every seed. So the T0 run happens on the last commit **before** the version bump (the bump is its own last commit): `npm run sim -- --seeds 20 --compare origin/main` expecting "all 20 shared seeds end the same". Then a short smoke run with a test class granting Mend and Second Wind (a seeded 300-step run through `step`, `checkInvariants` every step, a serialize round trip). `npm run check` before the PR.

### 11. Files

| File | Change | Size |
|---|---|---|
| `src/content/abilities.ts` | new: types, schema, kind, clause set, text | about 330 |
| `src/content/bundles.ts` | `pushBack` kind | +12 (156) |
| `src/content/classes.ts` | `abilities` field and ref | +10 (338) |
| `src/content/registries.ts`, `index.ts` | kind and hint list | +4 |
| `src/sim/abilities/state.ts` | `abilitiesOf`, `resolveAbility`, invariants, constants | about 110 |
| `src/sim/abilities/targets.ts` | affected sets, line of fire, candidates | about 160 |
| `src/sim/abilities/useWhen.ts` | clause evaluation and text | about 170 |
| `src/sim/abilities/cast.ts` | `CastRequest`, `CAST_ACTION`, scaling, kill credit | about 220 |
| `src/sim/abilities/regen.ts` | cooldown tick, MP clock | about 70 |
| `src/sim/abilities/ai.ts` | candidate scoring, `act.cast_ability`, `requestOf` | about 190 |
| `src/sim/abilities/pushBack.ts` | the effect handler | about 70 |
| `src/sim/abilities/index.ts` | barrel | about 20 |
| `src/sim/state.ts` | `ActorPart`, `AdventurerPart` fields; `STATE_VERSION` | +12 (266) |
| `src/sim/createRun.ts` | fill `abilities` | +4 (156) |
| `src/sim/combat/index.ts` | register action, event, effect handler, hooks | +25 (**590, already past 400**; additions only, no new logic here) |
| `src/sim/combat/strike.ts` (ETH-208) | `accuracyBonus`, `damageBonus`, return `'hit' \| 'miss'` | +8 |
| `src/sim/ai/abilities.ts` | `TaggedSource` union, ability branch | +60 (about 155) |
| `src/sim/ai/tacticActions.ts`, `combat/controlRules.ts`, `combat/tacticRoles.ts` | `requestOf`; `act.tend_ally` | +30 |
| `src/sim/ai/engine.ts` | one baseline rule | +2 (**464 already; nothing else goes here**) |
| `src/sim/domain.ts`, `src/sim/step.ts` | `TurnCtx.request` | +3 |
| `src/sim/snapshot.ts` | `ActorView.abilities` (id, cooldown) for ETH-206's party card | +15 |
| `src/ui/shell/logText/combat.ts` | two events | +25 |
| `src/ui/codex/renderers/ability.tsx`, `status.tsx`, `item.tsx`, `enchantment.tsx`, `class.tsx` | renderer, `pushBack` text | +90 |
| `tools/content-reachability.ts` | abilities | +10 |
| tests (three new files, plus `stats.test.ts`, `codex.test.tsx`, `enchantIdentify.test.ts`, `logText.test.ts`) | as section 10 | about 900 |
| `docs/ARCHITECTURE.md` | abilities section, state-version line, §11.6 notes | +60 |

No new file passes about 330 lines.

### 12. Order of building

Each step is its own commit and green on `npm run check`.

1. Content kind: `AbilityDef`, schema, `ClassDef.abilities`, registry, hint list, Codex renderer shell, content tests.
2. Run state: the three optional fields, `createRun` fill, `abilitiesOf`, `resolveAbility`, invariants, tests.
3. `pushBack` effect, handler, both guards, text cases, tests.
4. Targeting, scaling and use-when modules (pure functions) with tests.
5. `strike` options and result (on ETH-208), then the `cast` action, events, log text, Codex discovery, cooldown tick, kill credit, tests.
6. MP regen and `TurnCtx.request`, tests.
7. `TaggedSource` union, `requestOf`, the four callers, `act.tend_ally`, tests.
8. `act.cast_ability` and the baseline rule, tag order, tests.
9. Snapshot field, `ARCHITECTURE.md` section, reachability tool.
10. T0 run and smoke run; then the `STATE_VERSION` bump as the last commit.

If ETH-199 or ETH-208 has not merged when this starts, rebase onto it first (steps 5 and 7 touch their files).

### 13. Open questions for Nate

1. **Triggered abilities.** The design page's Blood Tithe (Reaver's starting ability) fires on a kill with a cooldown, and Last Bastion (capstone) fires when an ally would fall. The acceptance list has no triggers. *Recommend:* add a small `trigger: 'kill'` form here (an ability with no `target`, run on the holder's `killed` event, with a cooldown), because ETH-205 ships Blood Tithe on day one; leave "an ally would fall" to the Vanguard tree item, since it needs a damage-interception hook of its own.
2. **Spell damage and hit rolls.** A `damage` effect ignores armor and evasion and never misses. *Recommend:* keep that for spells, since Wits, MP and cooldown are their limit, and write Ember Bolt as 3 +/- 1 + Wits/4 (`spread`) to get the page's "2 to 4". Weapon abilities (`strike`) still roll to hit and are reduced by armor.
3. **Abilities before consumables.** `bestByTag` prefers an ability over a potion for the same tag, so renewable sources are spent first. *Recommend:* yes.
4. **MP regeneration clock.** Counted in the caster's own turns (Haste helps, like cooldowns) rather than game turns; "resting" means the turn's action was `wait`; "in a fight" means a foe is in sight, as the page words it (not only a threat that will come). *Recommend:* as written.
5. **Heal power ordering.** Among heal abilities the AI maximises HP actually restored (capped at missing HP), so a free small heal beats an MP-costly big one when both cover the need. *Recommend:* yes.
6. **Baseline tag order** (heal, buff, control, debuff, damage) when several abilities qualify at once. *Recommend:* yes, fixed and written in the Codex text of the rule.
7. **Where upgrades modify abilities** (ETH-088). *Recommend:* this item only routes every read through `resolveAbility`; ETH-088 designs the modifier list.
8. **`snapshot` field for ETH-206.** *Recommend:* include `ActorView.abilities` here (ids and cooldowns, a few lines) so ETH-206 only renders.

**What the design page can't express as written.** Ember Bolt's 2 to 4 damage needs `spread` (question 2). Blood Tithe and Last Bastion are triggers (question 1). The Warlord's banner is a tile target (ETH-209). Battle Orders' "an ally fighting a foe below 50%, or a healer with someone below 40%" and Crushing Blow's "a foe one normal blow won't kill" need clauses beyond the eleven above; each is one case when its tree item is built. Taunt's "foes that can see the Vanguard" is approximated by the caster seeing the foe.

## Notes
- ETH-182 comes first because ability damage and healing scale from attributes. This item can start once ETH-182's spec is approved; it doesn't have to wait for ETH-182's balance check.
- The closest existing thing is the monster role powers (`bolt`, `mend`, `bolster`, `src/sim/combat/roles.ts`). Look at them; the class engine may be able to serve monsters later, but that isn't required here.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-11-25: Linked to the M3 tactics design (ability tags, saved loadouts).
- 2026-12-04: Rewritten from M4 planning with Nate: from "a signature ability per class" to the ability engine plus each class's starting abilities. Several abilities per class arrive through talent trees. Size M → L; depends on ETH-192 and ETH-182. The file name keeps its old slug so links stay valid.
- 2026-12-04: Nate's answers on the design page: MP recovery is option B (calm and rest); push back is an effect kind in this item; zones are ETH-209.
- 2026-12-04: Size L, so split (M4 plan with Nate): this item is the engine (M).
- 2026-12-04: Started (wave 2 of M4) after ETH-182 merged, branch `eth-037-ability-engine`. A Sonnet agent writes the implementation spec first for Nate's spec gate. The starting abilities moved to ETH-205, and the ability bar and possessed casting to ETH-206. Added the seams with ETH-199 and ETH-088, which Gemini builds.
- 2026-12-04: Implementation spec drafted (section "Spec (draft for Nate)") for the spec gate; no code yet.
- 2026-12-04: Built to the approved spec (content kind, run state, pushBack, targeting, use-when and scaling, cast, MP and cooldowns, both triggers, AI rule and tag sources, snapshot, Codex, docs, tests). Weapon blows use the combat `strike` from ETH-208. Run state version 43. The Guarded and Ward ordering for `allyWouldFall` waits on ETH-199. Pending review.
- 2026-12-04: Review fixes (PR #161): merged ETH-199 and ETH-207; `allyWouldFall` now comes after the Ward and the Guarded redirect; Silenced and Stunned holders fire no trigger; push back skips a Rooted target. Changed from the spec: `act.cast_ability` is the first baseline rule, before the urgent item rules and `cond.stuck`, to follow Nate's "abilities before potions". Added the AI, content, edge-case and guard tests the spec listed.
- 2026-12-04: Reviewed by the orchestrator in two rounds (ETH-199 wiring, Silenced and Stunned triggers, the missing spec tests and §11.6 guards). Verified: `npm run check` green (2067 tests); T0 (20 seeds) has every outcome metric identical, with hashes differing only from `STATE_VERSION` 43 and the new first baseline rule (the agent reverted both and all 20 matched). Status done.
