---
id: ETH-386
title: Split encounterSurge.ts and sectionVisit.ts into smaller modules
type: chore
status: idea
priority: P3
milestone: M5.6
epic: dungeon-gen
size: S
depends_on: [ETH-306, ETH-307, ETH-308, ETH-311, ETH-312]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
`src/sim/combat/encounterSurge.ts` is 718 lines, past the 600-line split point in `docs/ARCHITECTURE.md` §10.1. `src/sim/floors/sectionVisit.ts` is 449, past the point where it says to look hard.

## Why
Both files do several jobs and are hard to review as one piece.

## Acceptance criteria
- [ ] Each resulting file has one purpose and is under about 400 lines.
- [ ] No behavior change: the same tests pass, and a 20-seed identity check gives equal hashes in both dungeons, with sections off and on.

## Notes
- Likely cuts for `encounterSurge.ts`: the surge plan and floor context, the scaling of Roused locals, and the surge itself.
- Likely cuts for `sectionVisit.ts`: keeping track of the visit, and the rules and conditions the AI uses.
- It waits for the section items, which may still change `sectionVisit.ts`. Do it on green, in its own PR.

## Log
- 2026-12-23: Idea raised in Wave 14. Filed at Nate's request, planned for M5.6 Wave 18.
