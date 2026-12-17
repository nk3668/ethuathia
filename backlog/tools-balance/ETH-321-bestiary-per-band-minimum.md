---
id: ETH-321
title: Replace the bestiary count cap with a per-Danger-band minimum
type: chore
status: in-progress
priority: P2
milestone: M5.5
epic: tools-balance
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-16
---

## Summary
`test/content/bestiary.test.ts` bounds the number of regular monsters with one hard number (50 after Wave 4). Replace it with the rule it stands for: every Danger band in each dungeon has at least N drawable monsters.

## Why
Every content item raises the cap by hand, and the two content items in a wave both edit the same line, so the second to merge always conflicts on it (ETH-252 and ETH-137 in Wave 5). The number says nothing about coverage. A per-band minimum, like the one in `test/content/deepkin.test.ts`, checks what matters and doesn't need an edit when a monster is added.

## Acceptance criteria
- [ ] The hard total cap is gone. A per-band test asserts a minimum drawable count for every Danger value each dungeon's strata can reach. The Underfold Danger runs to 25.
- [ ] Any upper bound that is still needed comes with a stated reason, for example to keep the pool small enough to read. It must not need editing for each new monster.
- [ ] The existing coverage guards (deepkin, strata pools) still pass, or are folded into the new test.
- [ ] Test-only change: no sim run needed (CLAUDE.md §9).

## Notes
- Raised by the ETH-252 spec agent (Wave 5); Nate approved it as an item on 2026-12-16.
- Wave placement is for Nate. It is small and has no chain role, so it could replace an off-chain item (ETH-319 in Wave 9 has a free lane beside it).

## Log
- 2026-12-16: Created from a Wave 5 off-story idea (Nate approved).
- 2026-12-16: Placed in M5.5 Wave 11 (Nate: done before ETH-166); takes ETH-324 lane in Wave 8 if ETH-324 is dropped.
- 2026-12-16: Started in M5.5 Wave 8 in the lane ETH-324 freed (branch `m55-wave-8`).
