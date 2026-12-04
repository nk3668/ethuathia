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

## Notes
- Size L: if the spec runs long, split the monster-AI statuses (Taunted, Feared) into their own item.
- The Outrider's minor heal stays a direct heal, so heals over time remain the Mistcaller's specialty.

## Log
- 2026-12-04: Created from M4 planning with Nate.
