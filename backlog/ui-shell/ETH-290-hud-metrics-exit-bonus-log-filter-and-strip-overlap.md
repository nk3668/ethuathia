---
id: ETH-290
title: "Fix live HUD metrics, Exit Bonus parity, log actor filters/pill, and narrow strip overlap"
type: bug
status: idea
priority: P3
milestone: later
epic: ui-shell
size: M
depends_on: [ETH-222, ETH-223]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Fix five ETH-222/ETH-223 UI telemetry, log-panel, and narrow-viewport strip polish bugs.

## Why
Five UI polish issues from PR #190 and PR #191 remain on `main`: (1) mid-cast `abilityTriggered` (`Blood Tithe`) overwrites `lastAction`, dropping subsequent `Cleave` splash damage into `unattributedDamage`; (2) `ThisRunStats` `Exit Bonus` sums unsellable kit/reagent items while omitting equipped loot, stash, base def values, and Smithy `tradeBonus`; (3) `eventActors` omits numeric `by` (`revived`, `monsterWoke`) and `to` (`itemGiven`, `giveOrdered`) when filtering logs by adventurer; (4) `LogPanel` leaves the `↓ Latest` pill stuck visible when switching filters to a non-overflowing list; and (5) below `1000px`, expanded `FoesZonesStrip` (`z-index: 16`) renders behind `PossessedStrip` (`z-index: 20`).

## Acceptance criteria
- [ ] Keep passive `abilityTriggered` from clobbering the enclosing `abilityUsed` context in `tallyRunMetrics` (`src/ui/stores/runMetrics.ts`).
- [ ] Align `ThisRunStats` `Exit Bonus` with `itemSale` / `goldToTrophies` secrecy-safe rules (excluding kit/reagent items, including worn non-kit loot, stash, base values, and `tradeBonus`).
- [ ] Add numeric `by` and `to` for `revived`, `monsterWoke`, `itemGiven`, and `giveOrdered` in `eventActors` (`src/ui/shell/text.ts`), reset `scrolledUp` on non-overflowing filter switches in `LogPanel`, and resolve the `< 1000px` `FoesZonesStrip`/`PossessedStrip` overlap.

## Notes
Source: PR #190 (`ETH-222`, findings `S5-04`, `S5-06`, `S5-07`, `S5-08`) and PR #191 (`ETH-223`, finding `S5-05`).
- Files: `src/ui/stores/runMetrics.ts:159-181, 253-264`, `src/ui/stats/ThisRunStats.tsx:42-52, 110-128`, `src/ui/shell/text.ts:244-270`, `src/ui/shell/LogPanel.tsx:84-106, 157-172`, `src/ui/shell/FoesZonesStrip.module.css:1-6`, `src/ui/shell/PossessedStrip.module.css:1-6`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
