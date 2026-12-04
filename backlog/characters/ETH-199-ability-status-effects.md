---
id: ETH-199
title: Status effects for class abilities - over-time effects, shields, taunt, buffs, debuffs and control
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: L
depends_on: [ETH-057, ETH-195]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-04
---

## Summary
The statuses that class abilities and talent trees need, beyond the ones that exist today (Hasted, Regenerating, Poisoned, Keen-eyed, Queasy, Dazzled, Emboldened, Stunned/Steadied, Hobbled).

## Why
Nate (2026-12-04): more buffs, debuffs and control. The five classes' trees (ETH-200 to ETH-204) are built from these.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): the final list, numbers and stacking rules
- [x] Draft list:
  - **Heal over time** with a set strength per source, beyond Regenerating's 1 HP a turn.
  - **Damage over time:** Burning and Bleeding.
  - **Shield / Ward:** absorbs a set amount of damage.
  - **Taunted:** a monster attacks the taunter. This needs monster AI support.
  - **Guarded:** blows aimed at the holder land on its adjacent guard instead (the Vanguard's *Guardian* and *Last Bastion*). Added by Nate on 2026-12-04. This needs sim code where a blow picks its target.
  - **Feared:** a monster flees from the source. This needs monster AI support.
  - **Rooted:** can't move, can still act.
  - **Chilled:** slowed. It may reuse the Hobbled speed rule.
  - **Attack and defense buffs and debuffs:** Weakened, Exposed (armor broken), Fortified, Inspired.
  - **Silenced:** can't use abilities. Monsters with abilities only; settle in the spec.
- [x] Each status has a stacking rule (refresh, stack with a cap, or the stronger wins), like the existing ones
- [x] Control statuses keep fights from locking up for good: a short immunity after they end, as Stunned has Steadied
- [x] Each one has Codex, tooltip and log text, and an icon that doesn't rely on color alone
- [x] Extend the cross-domain contract and property guards (`docs/ARCHITECTURE.md` §11.6) for any new `Effect` kinds
- [x] Sim tests with a fixed seed for each status, and for the monster AI under Taunted and Feared. T0 identity check (nothing applies them yet), so 0 hash diffs.
- [x] Monster statuses are visible: `ActorView` (`src/sim/snapshot.ts`) carries them, and the map's hover inspect lists them, so a player can see what a Taunted or Chilled foe is under

## Approved spec (Nate, 2026-12-04)
- **Per-status resistance mode (`StatusDef.resist`, folded from ETH-182):**
  - `'shorten'` (default): Grit's `statusResist` trims turns via `resistedTurns`, leaving at least 1 turn.
  - `'avoid'`: rolls once on `state.rng.combat` against `statusResist`% (`resist > 0`) to shrug the status off whole (catches 1-turn control statuses; emits `statusResisted` without `by`, leaving no `then` immunity). Used on **Stunned**, **Rooted**, **Feared**, **Taunted**, and **Silenced**; disallowed on helpful statuses.
- **14 new statuses + 4 post-control immunities** (`src/content/statuses.ts`):
  - `status.renewing` (Renewing, `refresh`): `trigger.turn_start` heal 1 scaled by potency.
  - `status.burning` (Burning, `refresh`): `trigger.turn_start` damage 2 scaled by potency.
  - `status.bleeding` (Bleeding, `stack` max 5): `trigger.turn_start` damage 1 scaled by potency.
  - `status.warded` (Warded, `refresh`, `shield: true`): `{ kind: 'ward', amount, turns }` effect; absorbs damage in `strike` and `runEffect` (`damage`) via optional `ActiveStatus.shield` (no `STATE_VERSION` bump), keeps max remaining & max shield on refresh, emits `shieldAbsorbed`.
  - `status.guarded` (Guarded, `refresh`, `guards: true`): redirects blows in `strike` before hit roll to living, same-floor, adjacent (`distance <= 1`), non-stunned `ActiveStatus.by` (no chaining; emits `guarded`).
  - `status.taunted` (Taunted, `refresh`, `behavior: 'taunt'`, `resist: 'avoid'`): monster AI rule (`set: 'status'`) attacks/bolts/pursues `ActiveStatus.by`, waits if Rooted/unreachable; expires into `status.wary` (Wary, 4 turns).
  - `status.feared` (Feared, `refresh`, `behavior: 'fear'`, `resist: 'avoid'`): monster AI rule (`set: 'status'`, checked before Taunted) flees `ActiveStatus.by` via `buildFleeMap` + `escapeStep`, cowers (`wait`) if cornered or Rooted; expires into `status.resolved` (Resolved, 6 turns).
  - `status.rooted` (Rooted, `refresh`, `immobilizes: true`, `resist: 'avoid'`): blocks `move`, `swap` (either actor), `flee`, `stairs` while allowing attacks/actions; expires into `status.sure_footed` (Sure-footed, 6 turns).
  - `status.chilled` (Chilled, `refresh`): `speed ×0.7`.
  - `status.weakened` (Weakened, `refresh`): `damage −2` (existing `min: 0` clamp kept for T0 identity).
  - `status.exposed` (Exposed, `stack` max 2): `armor −1` per stack (max −2 total; calibrated per ETH-182's +1 armor finding, flagged for ETH-146 measurement; existing `min: 0` clamp kept for T0 identity).
  - `status.fortified` (Fortified, `refresh`): `armor +1` scaled by potency (calibrated small/short per ETH-182's +1 armor finding, flagged for ETH-146 measurement; sources should keep stronger doses short at 2–3 turns).
  - `status.inspired` (Inspired, `refresh`): `accuracy +1`, `damage +1` scaled by potency (kept separate from monster `status.emboldened`).
  - `status.silenced` (Silenced, `refresh`, `disables: 'abilities'`, `resist: 'avoid'`): blocks monster `bolt`/`aid` and excludes silenced casters from `castersInRange` (ETH-037 wires class abilities); expires into `status.clear_voiced` (Clear-voiced, 6 turns).

## Seams with other items
Gemini (Antigravity) builds this item and writes its spec for Nate to approve. The ability engine (ETH-037, Claude) is built at the same time, so keep to these lines:
- **Owns:**
  - the new defs in `src/content/statuses.ts` and their logic in `src/sim/stats/statuses.ts`
  - shield absorption at the two places HP drops today: `strike` (`src/sim/combat/index.ts`, around line 383) and the `damage` case of `runEffect` (`src/sim/stats/effects.ts`)
  - Taunted and Feared as status-driven monster rules put in front of the others in `rulesOf()` (`src/sim/ai/engine.ts`). Saved `ai.rules` don't change, so old runs load as they are.
  - Feared reuses `act.flee` and `buildFleeMap`, with the status source (`ActiveStatus.by`) as the danger
  - Rooted (no moves, can still act), and the monster status display above
- **Silenced:** ship the def and a flag on `StatusDef` (e.g. `disables: 'abilities'`). ETH-037 makes the engine honor it. Whichever item merges second wires the check.
- **Must not touch:** `src/sim/ai/abilities.ts` and the ability content kind; they are ETH-037's.
- **Input:** stage 1 of the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html), section "Statuses the classes need") names the statuses the classes need and what each class uses them for. This item's spec sets their mechanics, numbers and stacking rules.
- **Checks:** nothing in shipped content applies the new statuses, so the T0 identity check shows 0 hash diffs. New `Effect` kinds (e.g. a shield) need cases in `EFFECT_POTENCY_CASES` (`test/sim/stats.test.ts`), the Codex probes (`test/ui/codex.test.tsx`) and the exhaustive `effectText` switches in the Codex renderers (`status.tsx`, `item.tsx`, `enchantment.tsx`).

## Notes
- Size L: if the spec runs long, split the monster-AI statuses (Taunted, Feared) into their own item.
- The Outrider's minor heal stays a direct heal, so heals over time remain the Mistcaller's specialty.
- Heals and damage over time, Chilled and the stat buffs and debuffs can likely be data only (a bundle with modifiers or a turn trigger, scaled by potency). Shields, Taunted, Feared, Rooted and Silenced need sim code.

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-04: Assigned to Gemini (Antigravity), the first of its three M4 items (Nate). Added the seams with ETH-037 and the monster status display.
- 2026-12-04: Nate added *Guarded* to the list (design page question 8).
- 2026-12-04: Spec written and approved by Nate (all defaults accepted).
- 2026-12-04: Implemented on branch `eth-199-ability-status-effects`; status `pending-review`.
- 2026-12-04: Folded ETH-182 findings (Claude): reduced Fortified (+1 armor) and Exposed (−1 armor/stack, max 2) for ETH-146 measurement, and added per-status resist mode ('shorten' | 'avoid') with 'avoid' on the five control statuses + §11.6 guards.
- 2026-12-04: Merged `origin/main` (ETH-182, PR #158) and addressed PR #157 review comments (Claude & Nate): skipped `trigger.hit`/`trigger.struck` on fully Ward-absorbed blows (with a test), dropped unused `_state` from `absorbShield`, marked Taunted/Feared descriptions and Codex rows `(creatures only)`, and documented the ETH-199 additions and §11.6 guards in `docs/ARCHITECTURE.md`.
- 2026-12-04: Merged `origin/main` (ETH-208, PR #159), carried Guarded redirect, `absorbShield`, and the `dealt > 0` trigger guard into `src/sim/combat/strike.ts`, and added a ranged-shot Ward/Guarded seam test.
- 2026-12-04: Merged as PR #157 after the review round (Guarded and Ward carried into `strike.ts`, no triggers on a fully absorbed blow, "(creatures only)", ARCHITECTURE.md). Verified by the orchestrator: `npm run check` green (1999 tests), T0 20 of 20 hashes equal. Status done (set in the ETH-207 PR).
