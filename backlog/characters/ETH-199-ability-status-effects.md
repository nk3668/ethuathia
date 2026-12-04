---
id: ETH-199
title: Status effects for class abilities - over-time effects, shields, taunt, buffs, debuffs and control
type: feature
status: idea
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
- [ ] Spec reviewed by Nate before building (spec gate): the final list, numbers and stacking rules
- [ ] Draft list:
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
- [ ] Each status has a stacking rule (refresh, stack with a cap, or the stronger wins), like the existing ones
- [ ] Control statuses keep fights from locking up for good: a short immunity after they end, as Stunned has Steadied
- [ ] Each one has Codex, tooltip and log text, and an icon that doesn't rely on color alone
- [ ] Extend the cross-domain contract and property guards (`docs/ARCHITECTURE.md` §11.6) for any new `Effect` kinds
- [ ] Sim tests with a fixed seed for each status, and for the monster AI under Taunted and Feared. T0 identity check (nothing applies them yet), so 0 hash diffs.
- [ ] Monster statuses are visible: `ActorView` (`src/sim/snapshot.ts`) carries them, and the map's hover inspect lists them, so a player can see what a Taunted or Chilled foe is under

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
