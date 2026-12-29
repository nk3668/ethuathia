---
id: ETH-375
title: Split equipment.ts into smaller modules
type: chore
status: done
priority: P3
milestone: M6.1
epic: combat-items
size: S
depends_on: [ETH-364]
created: 2026-12-22
updated: 2026-12-29
---

## Summary
`src/sim/items/equipment.ts` is 696 lines, past the 600-line split point in `docs/ARCHITECTURE.md` §10.1.

## Why
The file mixes worn gear and stat bundles, gear comparison, and the AI's upgrade verdict. The last part changes often and is hard to review in one file.

## Acceptance criteria
- [x] Each resulting file has one purpose and is under about 400 lines.
- [x] No behavior change: the same tests pass, and a 20-seed identity check gives equal hashes in both dungeons.

## Design (approved by Nate, 2026-12-29)

A pure move, with no logic changes. `src/sim/items/equipment.ts` (763 lines) becomes three files under about 400 lines:
- `equipment.ts`: worn items, slots, gear bundles, `SOURCE_EQUIPPED`.
- A comparison file: `statTotals`, `compareGear`, `gearVerdict`, `weighGear` and the stat text. `gearCompare.ts` is taken, so it needs another name.
- An upgrade file: weapon choice, identify gate, `evaluateUpgrade`, `bestUpgrade`, `bestWieldSwap`.

`items/index.ts` re-exports all three, direct imports are updated, and there are no import cycles.

## Notes
A likely cut is `evaluateUpgrade`, the identify gate and the weapon choice in one file, and comparing and weighing gear in another. Do it on green, in its own PR.

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
- 2026-12-28: Planned for M6.1 wave 2, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate. `equipment.ts` had grown to 763 lines by M6 wave 8.
- 2026-12-29: Claimed by Claude for M6.1 wave 2, wave branch `m61-wave-2`, branch `eth-375-split-equipment`, worktree `.claude/worktrees/eth-375`.
- 2026-12-29: Built in ff77483c, [PR #467](https://github.com/nk3668/ethuathia/pull/467) into `m61-wave-2`: `equipment.ts` (195 lines), `gearVerdict.ts` (171) and `gearUpgrade.ts` (425, a little over the target so the identify gate stays with the upgrade decision). Typecheck, lint and 6,631 tests pass, and 20-seed hashes are equal in both dungeons. The orchestrator read the diff: no findings. Medium, so no peer review.
