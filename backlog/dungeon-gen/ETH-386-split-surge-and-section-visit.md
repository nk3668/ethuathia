---
id: ETH-386
title: Split encounterSurge.ts and sectionVisit.ts into smaller modules
type: chore
status: done
priority: P3
milestone: M5.6
epic: dungeon-gen
size: S
depends_on: [ETH-306, ETH-307, ETH-308, ETH-311, ETH-312]
created: 2026-12-23
updated: 2026-12-24
---

## Summary
`src/sim/combat/encounterSurge.ts` is 718 lines, past the 600-line split point in `docs/ARCHITECTURE.md` §10.1. `src/sim/floors/sectionVisit.ts` is 449, past the point where it says to look hard.

## Why
Both files do several jobs and are hard to review as one piece.

## Acceptance criteria
- [x] Each resulting file has one purpose and is under about 400 lines.
- [x] No behavior change: the same tests pass, and a 20-seed identity check gives equal hashes in both dungeons, with sections off and on.

## Spec (approved by Nate, 2026-12-24)
- **`src/sim/combat/encounterSurge.ts` (694 lines):** split into the wave plan (danger, pool, template chance, party scaling), the floor context (room detection, safe tiles, route bias), the Roused local scaling, and the surge itself.
- **`src/sim/floors/sectionVisit.ts` (476 lines):** split into the visit's record (who is in, giving up, ending it) and the rules and conditions the AI uses.
- **A pure move.** No logic, order of random draws, rule registration order or event changes. Comments move with their code.
- **Imports:** callers import from the new files directly, or through the existing folder index. No file is left as a pass-through of re-exports, except where the folder index already works that way.
- No import cycles are added. `docs/ARCHITECTURE.md` is updated where it names a moved file.
- **Save impact:** none.
- **Checks:** 20-seed identity in both dungeons, with sections off and with `--open-sections`: 0 hash differences.
- **Peer review:** High (surge and AI code), though nothing should change.

## Notes
- Likely cuts for `encounterSurge.ts`: the surge plan and floor context, the scaling of Roused locals, and the surge itself.
- Likely cuts for `sectionVisit.ts`: keeping track of the visit, and the rules and conditions the AI uses.
- It waits for the section items, which may still change `sectionVisit.ts`. Do it on green, in its own PR.

## Log
- 2026-12-23: Idea raised in Wave 14. Filed at Nate's request, planned for M5.6 Wave 18.
- 2026-12-24: Spec approved by Nate. Wave 18, on `m56-wave-18`. Nate lets item PRs merge into the wave branch after Claude's checks and a fresh-context Claude review, which waives outside peer review for them. `main` still waits for Nate.
- 2026-12-24: Done in [#392](https://github.com/nk3668/ethuathia/pull/392). `encounterSurge.ts` went from 694 lines to 301, with `surgePlan.ts` (160) and `surgeContext.ts` (243) beside it and the Roused scaling in `dangerScaling.ts`. `sectionVisit.ts` went from 476 to about 300, with the AI rules in `sectionVisitRules.ts` (196). 20-seed identity matches in both dungeons with sections off and visited. No Underfold run got as far as the return surge, so `surgeFloor` was also called directly there, and all 60 states matched. A fresh-context Claude review confirmed a pure move and the same registration order; its documentation nits were fixed in 80f52f94.
