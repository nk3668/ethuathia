---
id: ETH-304
title: Add the guarded Treasure Vault
type: content
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376, ETH-294]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Add the guarded Treasure Vault.

## Why
Reward a dangerous detour with the strongest equipment offer of the three sections.

## Acceptance criteria
- [ ] Build a guarded approach and a strongroom with a route back. Reserve traps for ETH-046.
- [ ] Guarantee a magical equipment reward appropriate to drop depth and a currency award once per vault. It can roll the dungeon's exclusive uniques (ETH-294), and never the other dungeon's.
- [ ] Test guards, gear eligibility, reward collection and repeat visits. Explain discovery and rewards in the log and Codex.
- [ ] Its own themed gate (ETH-303): a riveted strongroom door with a heavy lock plate.
- [ ] Add a loot-table roll at the floor's depth to ETH-116's encounter outcomes, and use it for the chest (used from an adjacent tile).
- [ ] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Moved to M5.6 (M5.5 split).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-17: ETH-294 (dungeon-exclusive gear) note: the vault can offer an exclusive only on that item's seeded drop floor (`exclusiveDropFloor`) and must share its once-per-run claim (the `claimed` check in `rollExclusive`), so a boss, an elite and a vault never give the same item. Pass the vault floor's depth and the run's dungeon id.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 14. Also depends on ETH-376, split from ETH-303.
