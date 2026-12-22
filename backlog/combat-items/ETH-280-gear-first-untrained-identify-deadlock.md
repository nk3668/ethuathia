---
id: ETH-280
title: "Resolve Gear first vs canIdentifyFirst deadlock on unidentified untrained upgrade gear"
type: bug
status: done
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-155]
created: 2026-12-13
updated: 2026-12-22
---

## Summary
Align identifyCandidates({ gearOnly: true }) with evaluateUpgrade so Gear first does not refuse to identify untrained gear held behind canIdentifyFirst.

## Why
When an adventurer carries a Scroll of Identify and an unidentified untrained (`-1`) item whose halved stats still beat an open slot, `evaluateUpgrade` (`src/sim/items/equipment.ts:435-469`) holds it behind `canIdentifyFirst`, while `identifyCandidates(..., { gearOnly: true })` (`src/sim/items/identifyTargets.ts:59-76`) classifies any item with `trainingShortfall !== null` as `unwearable`. With `tactic.gear_first`, `ACT_USE_IDENTIFY` refuses to read the scroll and neither equipping nor identifying ever happens.

## Acceptance criteria
- [x] Align `identifyTargets.ts` and `evaluateUpgrade` so unidentified gear that `evaluateUpgrade` would equip is eligible under `Gear first` (or `canIdentifyFirst` does not hold gear that `Gear first` skips).
- [x] Add a regression test (e.g., Outrider with `tactic.gear_first`, Scroll of Identify, and unidentified `item.riveted_mail`).

## Spec (Nate, 2026-12-22)
With Gear first, a Scroll of Identify may also be read on untrained gear that would be worn if it were identified (known stats only), after the gear the wearer is trained with. This covers the pack and the party stash. The reading order without the habit doesn't change.

## Notes
Source: PR #205 (`ETH-155`, finding `S6-02`).
- Files: `src/sim/items/equipment.ts:435-469`, `src/sim/items/identifyTargets.ts:59-76`, `src/sim/items/training.ts:58-64`, `src/sim/items/rules.ts:443-448`, `src/content/classes.ts:356-362`, `src/content/starterItems.ts:249-267`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-22: Moved from `later` to M5.6 Wave 9 (Nate), built in the ETH-364 PR.
- 2026-12-22: Built with ETH-364: Gear first also offers untrained gear that would be worn once named (`knownStatsSlot`), after the trained gear. With the Outrider's own role, half of Riveted mail is no longer worth wearing, so the regression test gives the Outrider the Tank role.
- 2026-12-22: Done in PR [#337](https://github.com/nk3668/ethuathia/pull/337) into `m56-wave-9`.
