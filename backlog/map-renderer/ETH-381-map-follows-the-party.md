---
id: ETH-381
title: Keep the map with the party when it changes floors
type: bug
status: done
priority: P2
milestone: M5.6
epic: map-renderer
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-23
---

## Summary
The map sometimes stays on a floor after adventurers take the stairs, so the player can't see what they are doing. Make it stay with the party, and make it obvious who it is following.

## Why
Nate reported it (2026-12-22): the floor doesn't always change when an adventurer descends, he couldn't tell what triggers it, and he asked for a button that jumps to them and locks the camera on them.

## What happens today
From reading the code; not yet reproduced in the app. The map shows the floor of the selected adventurer, or of the first living party member when nobody is selected (`snapshot` and `shownFloor` in `src/sim/snapshot.ts`, `follow` in `src/ui/App.tsx`).

- **The selected adventurer dies:** the map stays on the floor where they fell while the others move on. `ViewOptions.follow` doesn't check that they are alive, and nothing changes the selection.
- **Someone else takes the stairs first:** the map stays with the selected adventurer, or with the first living one. This is intended, but nothing on screen says so.
- **The Follow button doesn't help:** it only switches the camera between following and showing the whole floor. It doesn't jump to anyone or say who is followed.

Selecting an adventurer (their card, or `Q`/`E`, `[`/`]`) already jumps to them and keeps following. Clicking the selected card again clears the selection.

## Acceptance criteria
- [x] Reproduce Nate's case in the app and note which cause it was
- [x] When the followed adventurer dies, the map moves on to a living party member instead of staying on that floor for the rest of the run
- [x] The player can always see who the map is following
- [x] One obvious control jumps to an adventurer and keeps following them, and its tooltip says so
- [x] When party members are on different floors, the player can tell which floor each is on
- [x] Tests cover the followed adventurer dying, and another member taking the stairs first

## Spec (approved by Nate, 2026-12-23)
- **Who is followed:** a pure function in a new `src/ui/map/follow.ts`, driven from `App.tsx` through the existing `host.setView({ follow })`. The camera uses the same answer.
  - Someone selected and alive: always them.
  - The followed member dies: hold about 2 seconds of unpaused time, then clear the selection and follow the first living member.
  - Nobody selected: stay with the current member, but go with the first one to leave the shown floor by stairs.
  - A dead member's card can still be selected to look at where they fell. The map stays there until the player picks someone else or clears it.
- **On screen:** a chip on the map, "Following 2 Mira · Floor 4". Clicking it goes to the next living adventurer and keeps following them, and its tooltip says so. It also returns from Whole floor to Follow.
- **Split party:** each card shows its member's floor whenever the party is on more than one.
- **First step:** reproduce Nate's case in the app and log which cause it was.

## Notes
- UI and snapshot view only: the run itself doesn't change, so no balance run.
- Open for the spec: how long the map stays on a death before moving on, and whether it should ever switch by itself to whoever took the stairs.
- Goes well with ETH-380 (adventurer colors), which touches the same cards and map marks.

## Log
- 2026-12-22: Created from Nate's report during Wave 13. Not placed in a wave yet.
- 2026-12-23: Placed in M5.6 Wave 16 with ETH-380 by Claude (Nate left the choice).
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-16` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-23: Nate decided: after a death the map waits about 2 seconds, then moves on; it switches to whoever takes the stairs only when nobody is selected.
- 2026-12-23: Spec approved by Nate. Started on `eth-381-map-follows`, from `m56-wave-16`; worktree `.claude/worktrees/eth-381`. Sonnet builder, Opus review. Peer review: Low.
- 2026-12-23: Built. Reproduced at the app, store and host level (`test/ui/mapFollowApp.test.tsx`, on real sim snapshots) before the change: a selected adventurer who dies keeps the map on their floor for good, and another member taking the stairs first leaves the map behind with nothing saying whose floor it shows. Not yet tried by hand in the running app.
- 2026-12-23: Done in [#367](https://github.com/nk3668/ethuathia/pull/367). 4,673 tests pass. A fresh-context Claude review found no blockers; its fixes: the floor tag moved off the crowded name line, `P` possesses the followed adventurer, and one death no longer leaves tags on every card. Nate's case confirmed in the running app: the followed adventurer died on floor 6 while the others went to floor 7, and the map moved on to them after the hold; with nobody selected it also went with the first to take the stairs. The cause was the death of the followed adventurer, or another member taking the stairs first. The Follow button tooltip is left to ETH-392.
