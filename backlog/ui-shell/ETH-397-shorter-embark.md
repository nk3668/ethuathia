---
id: ETH-397
title: Shorten Embark and show the stats heroes really start with
type: feature
status: done
priority: P2
milestone: M5.6
epic: ui-shell
size: M
depends_on: [ETH-384]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
Embark gets one expandable row per hero and one line per Omen, and shows starting stats with gear and upgrades counted.

## Why
With four heroes Embark is about 2.4 screens tall. Its stat preview is labelled "before race" and leaves out gear and upgrades: a Mistcaller shows 3 HP but starts with 6. See `CLAUDE.md` §1 and §8.

## Acceptance criteria
- [x] With four heroes at 1600x950, the collapsed rows and the dungeon choices fit on one screen.
- [x] Each row expands to the full setup, and says when something needs attention, such as unspent talent points.
- [x] Starting stats include race, gear and Town upgrades, and match what the run starts with. A random race shows a range.
- [x] Each Omen takes one line with its name, rank and reward, and keeps its tooltip.
- [x] Space and the speed keys do nothing on the Prepare screen, so a run never starts paused or at an unexpected speed because of a key pressed in camp.
- [x] Tests cover the stats against a real run start, and the keys. `docs/VISUAL-DESIGN.md` matches.

## Notes
- Take the stats from the same code that builds the run’s adventurers, not a second formula.
- The key fix is the other half of the `.` fix in ETH-384 (PR #368): `togglePause` and `setSpeed` still change the speed with no run going.
- Decided (Nate, 2026-12-23): every run starts at 1x, auto-restart and Rematch included. The last speed does not carry over.

## Log
- 2026-12-23: Filed from Nate’s approved UI ideas 4 and 5, with the Space key fix. Planned for Wave UI-2.
- 2026-12-23: Started in Wave UI-2 (branch m56-ui-wave-2) after Nate settled the open choices.
- 2026-12-23: Built on `eth-397-shorter-embark`: expandable hero rows (a lone hero starts open), one line per Omen, starting stats read from a real run start (`previewParty`), pace keys off outside a run, every run at 1×. Checked at 1600x950 with four heroes. Awaiting review.
- 2026-12-23: Merged into `m56-ui-wave-2` in #376 on Nate's go-ahead. Gemini reviews the whole wave before it goes to `main`.
