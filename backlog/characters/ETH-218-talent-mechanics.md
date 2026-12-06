---
id: ETH-218
title: "Talent mechanics: conditional modifiers, self would-fall, kill hooks that cut cooldowns, and status removal"
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-212]
created: 2026-12-05
updated: 2026-12-05
---

## Summary
Builds, once, the four shared mechanics that the five talent-tree items need, each with one test-only bundle and no tree content:
- **A conditional modifier** in the talent bundles: a bonus that holds only against a foe with a given status, while the holder's own HP is below a share, or while wielding a given weapon family.
- **A self would-fall trigger:** ETH-037's ally-would-fall trigger, with the holder as the one saved.
- **A kill hook that cuts cooldowns:** each kill takes N turns off named abilities' cooldowns.
- **Status removal:** one effect kind that removes listed statuses, or all helpful or all harmful ones.

## Why
Nate (2026-12-05), in the rest-of-M4 plan. These mechanics were planned inside ETH-200 (the first three) and ETH-201 (status removal), which made ETH-201 to ETH-204 wait for ETH-200, and ETH-200 itself waits on ground zones (ETH-209). Built here first, the tree items become mostly content and can run side by side, and ETH-200 waits only on ETH-209 for Banner of the Guild.

Who uses each mechanic (design page, "New mechanics"):
- Conditional modifier: Bully and Ringing Blows (Vanguard); Sharpened Focus, Knife Work and Opportunist (Outrider); Carver, Pain Fuels, Rout and Prey on Fear (Reaver); Triage and Malice (Lorekeeper); Fuel the Blaze (Mistcaller).
- Self would-fall: Unyielding (Vanguard), Undying Rage (Reaver).
- Kill hook that cuts cooldowns: Breaker's Rhythm (Vanguard), Relentless (Reaver).
- Status removal: Escape Route (Outrider), Unravel (Lorekeeper), Purify and Cleansing Spring (Mistcaller).

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate). It covers the data shape of each mechanic, how each one reads in tooltips, the Codex and the log, and the open points below.
- [x] **Conditional modifier:** one mechanism in the talent bundles (`src/content/bundles.ts`), not one per node. It covers three conditions: the foe has a status, own HP is below a share, and the wielded weapon family. Combat reads it at the point of the hit, and the tooltip states the condition ("+1 damage against Stunned foes").
- [x] **Self would-fall:** it reuses ETH-037's `allyWouldFall` interception. Once a floor (or on a cooldown) it leaves the holder at 1 HP and can apply a status (Undying Rage: Berserk). It catches any lethal damage, damage-over-time ticks included (Nate, 2026-12-04, for Last Bastion). Its order against Ward absorb, Guard redirect and an ally's Last Bastion is set and tested.
- [x] **Kill hook that cuts cooldowns:** on a kill by the holder, it cuts named abilities' cooldowns by N per rank, never below 0. It reads cooldowns through the single resolver as ETH-212 leaves it, so the `combat.abilities` invariant still holds.
- [x] **Status removal:** one `Effect` kind that removes a list of status ids, or every helpful or every harmful status, from the target. Removal logs and shows in the trace. A "has a helpful status" use-when clause is not part of it (ETH-203 adds that).
- [x] Each mechanic has a test-only bundle or ability, and sim tests with a fixed seed and a hand-built map. No shipped content uses them yet.
- [x] §11.6 guards extended for the new `Effect` kind and any new trigger (`docs/ARCHITECTURE.md` §11.6).
- [x] T0 identity check: no content uses the mechanics yet, so 0 differences apart from any `STATE_VERSION` bump. `npm run check` green.

## Notes
- **Open for the spec:** whether the self would-fall is limited per floor or by a cooldown (the design page uses once a floor for Unyielding and cd 80 for Undying Rage, so both may be needed); whether one modifier can hold several conditions (all must hold) or exactly one; and the order of the would-fall checks (own save before an ally's Last Bastion is the proposal).
- The tree items stay the owners of their own small hooks (Long Draw, Trailwise, Lay of the Land, Measured Breath, Lore of Things, Foreseen), and ETH-203 keeps MP restore, its own cooldown cut effect and its two use-when clauses.
- Owner: Claude (a Sonnet subagent), wave 2 of the rest-of-M4 plan, after ETH-212.

## Seams
- **The Effect union in `src/content/bundles.ts` and `src/sim/stats/effects.ts`:** ETH-209 (ground zones, Gemini) adds a zone kind at the same time. Add status removal as its own member and `runEffect` case. Whichever PR lands second merges main and keeps both.
- **`src/sim/abilities/{triggers,state}.ts`:** ETH-212 changes `interceptFall` and the cooldown invariant first. Build on its version.
- ETH-200 to ETH-204 consume all four mechanics. Keep the content shape simple enough that a tree node is one line of data.

## Spec
Plain summary: four small mechanisms, each a few lines of data per talent node, each with one test-only def. No shipped def uses them.

### 1. Conditional modifier
A bundle gets one new optional list, `conditional`. It is read only at the point of a blow or an ability effect, never by `statValue`, because it needs a target.

```ts
type Condition =
  | { kind: 'status'; statuses: string[]; who?: 'target' | 'self' }   // any one of them (default who: target)
  | { kind: 'hpBelow'; pct: number; who?: 'target' | 'self' }         // HP strictly below pct% of max
  | { kind: 'weapon'; families: GearFamily[] };                       // main-hand weapon family (ETH-035)
interface ConditionalModifier {
  stat: 'damage' | 'accuracy' | 'healing';
  op: 'add' | 'mul';             // same meaning as Modifier
  value: number;
  when: Condition[];             // ALL must hold (usually one)
  abilities?: string[];          // left out: plain weapon blows. Given: those abilities' strike and effects
}
interface Bundle { /* existing */ conditional?: ConditionalModifier[] }
```

Examples (the node is one grant, ranks multiply because `SOURCE_TALENTS` visits the bundle once per rank):
- Bully, 3 ranks: `bundle: { conditional: [{ stat: 'damage', op: 'add', value: 1, when: [{ kind: 'status', statuses: ['status.stunned', 'status.hobbled'] }] }] }`
- Triage: `{ stat: 'healing', op: 'mul', value: 1.5, abilities: ['ability.mend'], when: [{ kind: 'hpBelow', pct: 25, who: 'target' }] }`
- Fits the rest the same way: Ringing Blows, Sharpened Focus, Opportunist, Carver, Rout, Malice (status, any-of); Pain Fuels (`hpBelow` self 50); Knife Work (`weapon: ['blade']`); Fuel the Blaze (`damage +3`, `abilities: [ember_bolt]`, status burning); Prey on Fear (`accuracy`, status feared or weakened).

| Where it is read | How |
|---|---|
| `strike()` in `src/sim/combat/strike.ts` | New `conditionalBonus(state, actor, target, stat, abilityId?)` in a new `src/sim/combat/conditional.ts`. Adds to the damage and accuracy used for the roll. `StrikeOptions` gets an optional `ability` id. Conditions are checked on the final target, after a Guard redirect. |
| `runCast()` in `src/sim/abilities/cast.ts` | Per affected member, a `damage` effect gets `damage` bonuses and a `heal` effect gets `healing` bonuses whose `abilities` list names the ability. Done after `rolledEffect`, so spread rolls and the RNG draw count do not change. |
| The AI's damage scoring | Not changed. It weighs the base number. (Simple and deterministic; say so in the code comment.) |

- Without `abilities`, a modifier touches only plain weapon blows (the Vanguard "+1 damage vs Stunned" case). A talent that wants both lists the ability ids too.
- **Validation:** schema is strict; statuses checked through `bundleRefs` (`status`); `hpBelow.pct` is 1 to 99; `abilities` ids checked as `ability`; `value` finite and a `mul` not negative.
- **Tooltip and Codex:** `describeConditional(m)` in `src/content/conditions.ts`, one string, e.g. "+1 damage against Stunned or Hobbled foes", "Heals 50% more on an ally below 25% HP", "+1 damage with blades". The talent tooltip and the Codex talent entry print it under the node text (so a node cannot lie about its condition).
- **Log and trace:** `attacked` gets an optional `bonuses: { source: string; amount: number }[]` (only present when non-empty, so old logs and T0 are unchanged). Log: "Brom hits the orc for 6 (Bully +2)". A healing bonus is named in the `healed` log the same way (`source` already exists).

### 2. Self would-fall
A new ability trigger `selfWouldFall`, sibling of `allyWouldFall` in `ABILITY_TRIGGERS`. Same `intercept: { leaveAt }`, no radius (the schema rejects one). It fires from the same interceptor, `interceptFall`, which today skips the victim itself.

```ts
{ id: 'ability.unyielding', trigger: 'selfWouldFall', intercept: { leaveAt: 1 }, oncePerFloor: true, cooldown: 1, effects: [], ... }
{ id: 'ability.undying_rage', trigger: 'selfWouldFall', intercept: { leaveAt: 1 }, cooldown: 80,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.berserk', turns: 4, to: 'self' } }], ... }
```

**Once a floor vs cooldown (recommendation: both, as independent fields).** A new optional `oncePerFloor: true` on `AbilityDef`. It is checked in `ready()` and recorded on use in a new optional `actor.floorUses?: Record<abilityId, floorNumber[]>`. The cooldown still applies as written. Unyielding is `oncePerFloor` with `cooldown: 1` (the schema keeps cooldown at 1 or more, so the invariant `combat.abilities` stays simple); Undying Rage is a plain cd 80. "Once a floor" means once per floor number per run: going back up to a floor you already used it on does not refresh it. A new invariant checks `floorUses` ids are owned abilities and floors are whole numbers. Only `selfWouldFall` and `allyWouldFall` may set `oncePerFloor` (checked in `abilityChecks`).

**Order inside one blow** (`strike`, then the `damage` effect, which DoT ticks use): Guard redirect, then Ward absorb, then the victim's own `selfWouldFall`, then an ally's `allyWouldFall` (Last Bastion). If the own save leaves the victim standing, Last Bastion is not fired and its cooldown is not spent. If the victim has no ready self save, Last Bastion works as today. Reason: the holder's own talent is used first, and Last Bastion stays for the next blow. The saved blow is cut to `hp - leaveAt`; it never raises HP.

**DoT ticks are included** (Nate, 2026-12-04): Burning and Bleeding run through the `damage` effect, which already calls `interceptDamage`.

**Stunned or Silenced holder:** the self save still works (it is not an action and costs no MP; a Last Bastion holder is blocked because it is a choice to step in). Needs Nate's word (Q1).

Tooltip and log: Codex ability entry reads "Once a floor, a blow that would drop the holder to 0 leaves 1 HP." Log reuses `abilityTriggered` ("Brom refuses to fall (Unyielding)"). Trace line: the rule engine has no trace for triggers, so the event is the trace.

### 3. Kill hook that cuts cooldowns
No new effect and no trigger. It is one field on the existing `abilityMod` grant, so it is read through the one resolver (ETH-212):

```ts
{ kind: 'abilityMod', abilities: ['ability.shield_bash', 'ability.sunder'], cutOnKill: 3 }   // Breaker's Rhythm, 2 ranks = 6
{ kind: 'abilityMod', abilities: ['ability.rend', 'ability.cleave'], cutOnKill: 2 }          // Relentless
```
- `ResolvedAbility.cutOnKill` = sum of `cutOnKill` x rank (like the other fields).
- New `cutCooldownsOnKill(state, killer, emit)` in `src/sim/abilities/killCut.ts`, called from `killActor` right after `fireKillTriggers`. Same guard: a living adventurer who dealt the blow. A kill by DoT or by a monster has no holder, so nothing happens. For each running cooldown with `cutOnKill > 0`: subtract, delete the entry at 0 or below (the invariant wants 1 or more), so it never goes below 0. Because `startCooldown` runs before the strike, the killing ability's own fresh cooldown is cut too (intended: "a kill resets the rhythm").
- Tooltip: the talent text and `cutOnKill` shown in the ability's resolved facts ("each kill: -3 cooldown"). Log: new event `cooldownCut { actor, ability, turns, left }`, "Shield Bash is ready 3 turns sooner (kill)". One event per ability per kill, none when nothing was running.
- `cooldownCap` is unchanged: a cut can only shorten, so `combat.abilities` holds.

### 4. Status removal
One new `Effect` kind, also a `ZoneTickEffect` (Cleansing Spring needs it inside a zone):

```ts
{ kind: 'removeStatus'; statuses?: string[]; which?: 'helpful' | 'harmful'; max?: number; to?: EffectTarget }
```
Exactly one of `statuses` or `which` (schema refine). `max` limits how many go (oldest first); default all. "Helpful" and "harmful" read `StatusDef.harmful`.
- Escape Route: `{ kind: 'removeStatus', statuses: ['status.rooted', 'status.hobbled', 'status.chilled'], to: 'other' }`. Unravel: `{ kind: 'removeStatus', which: 'helpful', to: 'other' }`. Cleansing Spring, in the zone's tick list: `{ kind: 'removeStatus', which: 'harmful', max: 1 }`.
- `runEffect` case calls the existing `removeStatus(state, entity, id, emit)` per matching status, which already emits `statusRemoved` and re-clamps vitals. Potency does not change what is removed; it is a no-scale kind in `EFFECT_POTENCY_CASES` (tested as "0.5x, 1x, 1.5x remove the same set").
- `statusRemoved` gets an optional `source` (the ability or item), so the log reads "Mira is cured of Burning (Purify)". A "has a helpful status" use-when clause is left to ETH-203.
- Codex: `describeEffect` text "Removes Rooted, Hobbled and Chilled" / "Strips every helpful status" / "Washes away one harmful status".

### Tests
- `test/sim/talentConditional.test.ts`: each condition (status any-of, `hpBelow` self and target, weapon family) holds and fails; ALL-of two conditions; ranks add; Guard redirect checks the guard; ability-scoped heal and damage; `bonuses` on the event; RNG draw count identical with and without the modifier (same seed, same rolls).
- `test/sim/selfWouldFall.test.ts`: saves at lethal melee, spell and Burning tick; once a floor (not again on the same floor, again on a new one); cooldown version; Ward absorbs first; Guard redirect saves the guard; own save before Last Bastion and Last Bastion untouched; Last Bastion still works when the self save is on cooldown; Stunned holder; `leaveAt` never raises HP.
- `test/sim/killCooldownCut.test.ts`: cut per rank, floor at 0 removes the entry, only named abilities, the killing ability's own cooldown, no cut on a DoT kill, `combat.abilities` invariant after.
- `test/sim/statusRemoval.test.ts`: by list, `helpful`, `harmful`, `max`, unknown or absent status is a no-op, inside a zone tick, Warded removal, events and log text.
- Content: schema rejects `removeStatus` with both or neither selector, bad `hpBelow`, unknown status or ability refs, `oncePerFloor` on a cast ability, a radius on `selfWouldFall`.
- All use hand-built maps and fixed seeds, with test-only defs registered in the test file (not in `src/content`).

### Section 11.6 guards
- `EFFECT_POTENCY_CASES` (`test/sim/stats.test.ts`): `removeStatus` entry.
- A `Record<Condition['kind'], ...>` exhaustive case table in the conditional test, so a new condition kind fails to compile until it is evaluated, described and tested.
- `ABILITY_TRIGGERS` sweep in `test/sim/abilityEdges.test.ts`: every trigger has a firing test (adds `selfWouldFall`).
- New invariant `combat.abilities` clause for `floorUses`.
- Codex: no new content kind; the Codex ability and talent text goes through `describeConditional` and `describeEffect` (covered by the existing talent and ability Codex sweeps).

### `STATE_VERSION`
Bump 46 to 47: `actor.floorUses` is new optional state. Metrics in the T0 check should be identical; only state hashes change. If main's version moves first, rebase to main + 1.

### Open questions for Nate
Nate approved all six recommendations on 2026-12-05.

1. **Stunned or Silenced holder and the self save.** Recommend it still fires (it is survival, not an action). Last Bastion stays blocked as today.
2. **Once a floor needs `cooldown: 1` as a placeholder.** Recommend this over allowing cooldown 0 (smaller change, invariant stays simple). Alternative: allow 0 only with `oncePerFloor`.
3. **Own save before an ally's Last Bastion** (the note's proposal). Recommend yes, and Last Bastion is not spent when the holder is saved first.
4. **The kill cut also cuts the killing ability's own fresh cooldown.** Recommend yes (that is what makes Breaker's Rhythm fun on a Shield Bash kill).
5. **The AI ignores conditional bonuses when scoring.** Recommend yes for now; ETH-200 to ETH-204 can ask for it if a build plays badly.
6. **Several conditions per modifier:** all must hold, any-of stays inside `status` (a list). Recommend this over an OR tree: no content in the design page needs more.

## Log
- 2026-12-05: Created from the rest-of-M4 plan (Nate): split out of ETH-200 and ETH-201 so the tree items can run in parallel.
- 2026-12-05: Started (wave 2); spec written for Nate.
- 2026-12-05: Spec approved by Nate (all six recommendations). Built: conditional modifiers (`Bundle.conditional`, `src/sim/combat/conditional.ts`, words in `src/content/conditions.ts`), `selfWouldFall` plus `oncePerFloor` (`actor.floorUses`, `STATE_VERSION` 47), `cutOnKill` on `abilityMod` grants (`src/sim/abilities/killCut.ts`), and the `removeStatus` effect (also a zone tick effect). Small differences from the spec: the `attacked` event's `bonuses` entries carry a `stat` ("damage" or "accuracy"); ability effects report their bonus through a new `bonusApplied` event; `ResolvedAbility.cutOnKill` is the resolver field; a talent visited once per rank counts as one bonus line.
