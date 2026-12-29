---
id: ETH-393
title: Stop the Low HP mark crowding the name on party cards
type: bug
status: done
priority: P3
milestone: M6.1
epic: ui-shell
size: S
depends_on: []
assignee: antigravity
created: 2026-12-23
updated: 2026-12-29
---

## Summary
With the Low HP mark showing, a party card runs out of room: the role prints over the name, or the HP bar shrinks to almost nothing.

## Why
It happens just when the player most needs to read the card.

## Acceptance criteria
- [x] On a full card at the normal 260px column width, the name, role, Low HP mark and level never overlap, with long names and roles too.
- [x] On a compact card, the HP bar keeps a readable width with a long name and the Low HP mark.
- [x] The slot badge (ETH-380) and floor tag (ETH-381) still fit.

## Notes
- Examples: "Maximiliana" with "Bulwark" on a full card; "Maximiliana" on a compact card.
- `src/ui/shell/PartyColumn.module.css`: `.headerMeta` doesn't shrink and `.who` has `min-width: 0`.

## Log
- 2026-12-23: Found while building and reviewing ETH-381. Older than Wave 16. Not placed in a wave yet.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Done in PR #477 (`a37d73a8`; Low peer-review priority, UI CSS layout fix). Targeted tests (`tokens`, `partyColors`, `shell`, `partyCardLayout`) 4/4 files / 201/201 passed; full `npm run check` passed `typecheck`, `lint`, and 488/490 files (6,672/6,674 tests) with 2 unrelated load-timeout files (`test/tools/forks.test.ts`, `test/sim/collapsedSurveyPlay.test.ts`) passing on immediate rerun (2/2 files, 28/28 tests) for 490/490 files (6,674/6,674 tests) verified green; `npm run build` exit 0. T0 skipped (UI CSS-only). Manual browser visual check not run in headless CLI.
