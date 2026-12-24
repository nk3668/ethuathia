---
id: ETH-412
title: Tell the player when a save is slow to load or isn't being written
type: bug
status: idea
priority: P2
milestone: later
epic: saves-platform
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
ETH-309 handles a save that fails to load. Storage that is slow, hangs or keeps failing is still easy to miss, because only the Save section of Options says anything.

## Why
The player can believe the game is saving when it isn't.

## Acceptance criteria
- [ ] A load that hasn't finished after a short time says so on screen, and the blank town isn't mistaken for a new game.
- [ ] Importing while the save is still loading can't replace a healthy town the player hasn't seen. Today it does, with no copy and no question. Start over is already disabled then.
- [ ] A run can't be started before the save has loaded. Today it can, and its result then lands on the real town: a run by the blank town's hero was recorded on the real `adv.1`, and a death there would mark that adventurer as fallen.
- [ ] A save that keeps failing shows a warning outside Options too.
- [ ] A read, copy or write that never finishes doesn't trap the player in the recovery or Start over window, or leave the import buttons disabled for good.

## Notes
- Disabling import while loading is the simple fix for the second point, but with a load that never finishes it would leave no way to import. Decide the two together.
- A write that never finishes also holds up every later save, and on desktop the window waits for it before closing (from the code, not tried).
- Small and related: `SaveOptions` lists sections that were missing from a save by internal name (`"lostCharts" was not in the save`). `src/ui/shell/saveSectionNames.ts` has the player's words.
- Small and related: if an unreadable save becomes readable while the "lose the old file" question is open, the window shows both the old and the new message. Nothing is lost.

## Log
- 2026-12-24: Found in the independent review of ETH-309. Raised to P2 because a run started during a slow load can harm the real roster (reproduced in a test).
