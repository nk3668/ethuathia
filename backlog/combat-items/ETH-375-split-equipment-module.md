---
id: ETH-375
title: Split equipment.ts into smaller modules
type: chore
status: idea
priority: P3
milestone: M6.1
epic: combat-items
size: S
depends_on: [ETH-364]
created: 2026-12-22
updated: 2026-12-22
---

## Summary
`src/sim/items/equipment.ts` is 696 lines, past the 600-line split point in `docs/ARCHITECTURE.md` §10.1.

## Why
The file mixes worn gear and stat bundles, gear comparison, and the AI's upgrade verdict. The last part changes often and is hard to review in one file.

## Acceptance criteria
- [ ] Each resulting file has one purpose and is under about 400 lines.
- [ ] No behavior change: the same tests pass, and a 20-seed identity check gives equal hashes in both dungeons.

## Notes
A likely cut is `evaluateUpgrade`, the identify gate and the weapon choice in one file, and comparing and weighing gear in another. Do it on green, in its own PR.

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
