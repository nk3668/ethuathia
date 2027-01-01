---
id: ETH-467
title: Stop a hurt Tank going back and forth to a zone when the foe ahead is a support
type: bug
status: done
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-445]
created: 2026-12-29
updated: 2027-01-01
---

## Summary
A hurt Tank stuck behind an ally can still step back to a zone that helps but doesn't heal, then forward again, when the nearest foe is a support such as a thurifer.

## Why
`act.hold_front` doesn't hold against a support (ETH-421), so ETH-445's rule that holding wins over such a zone doesn't apply. `act.seek_helpful_zone` takes the Tank back and `act.guard_front` brings it forward.

To reproduce, on a hand-built one-tile corridor: a Tank at x = 7 on 50% HP, a Tank ally at 8, a thurifer kept at 9, and a party zone at 5 that only grants `status.emboldened`. Over 14 turns the Tank goes 6, 7, 6, 5, waits, 6, 5.

## Acceptance criteria
- [x] The Tank in that corridor settles on one place.
- [x] A fixed-seed, hand-built map test covers it and fails without the fix.
- [x] Holding against a support, and healing zones, work as before.

## Notes
The code is `frontFirst.ts` and `staysBack` in `tacticRoles.ts`.

## Log
- 2026-12-29: Found by the ETH-445 builder (M6.1 wave 2) and filed.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, wave 1, Claude's lane, in one PR with ETH-466 and ETH-468 (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claude claimed it on `eth-466` in `.claude/worktrees/eth-466`, M6.2 wave 1 (`m62-wave-1`), one PR for ETH-466, ETH-467 and ETH-468.
- 2026-12-30: Nate chose that a blocked Tank waits behind an ally who is fighting a support, rather than exploring, as a narrow exception to ETH-421. Without it the Tank flips between Explore and Guard the front even with no zone.
- 2026-12-31: Built in 170d22ba. The wait behind a fighting ally is rare: over 20 seeds it came up 10 times in the Underfold with four Tanks and 20 times with a mixed party (longest streak 6), and never in the Old Delve. Only the walk to a zone that doesn’t heal is left alone; a wait already inside one goes on.
- 2026-12-31: The building agent ran typecheck, lint and all 6,824 tests on 62365e87: all pass. Claude checked scope and logs, with no findings. No browser check.
- 2026-12-31: Done, [PR #509](https://github.com/nk3668/ethuathia/pull/509) into `m62-wave-1`. Peer-review priority High; the review comes with the wave PR.
- 2027-01-01: Codex's [wave review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8284194583) approved this at 07d2f9fa with no blockers.
