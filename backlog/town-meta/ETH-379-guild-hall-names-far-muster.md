---
id: ETH-379
title: Guild Hall Tier III names The Far Muster before the Underfold is open
type: bug
status: done
priority: P3
milestone: M5.6
epic: town-meta
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-24
---

## Summary
On a new profile, the Guild Hall tree shows "Tier III - locked: Complete the contract The Far Muster and walk out of the dungeon". That contract belongs to the Underfold, which the player hasn't unlocked.

## Why
ETH-338 settled that nothing tied to a locked dungeon is named before that dungeon opens. The Codex and the Prepare screen follow the rule, but this divider (ETH-210) doesn't. It doesn't say "Underfold", only the contract's name.

## Acceptance criteria
- [x] Until the contract's dungeon is available, the tier divider says the tier is locked without naming the contract.
- [x] Once the dungeon opens, the divider names the contract as it does now, without a reload.
- [x] A UI test covers a new profile and the change at the first victory.

## Spec (approved by Nate, 2026-12-24)
- While the tier quest's dungeon is locked, the divider reads "Tier III - locked: its quest has not been found yet", and the tooltip names neither the contract nor the dungeon. Today the tooltip also says "Open <dungeon> first".
- The same words replace the reason on every node under that divider, which repeats the contract's name.
- One helper in `src/meta` decides it, from the quest's dungeon as `isBuildingShown` does, so any other tier tied to a dungeon follows the rule.
- UI and text only. No save change and no sim run.

## Notes
- Seen in the dev browser on 2026-12-22 with a new profile: Town, Guild Hall.
- `isBuildingShown` (`src/meta/prepare/buildingQuests.ts`, ETH-301) applies the same rule to whole buildings.

## Log
- 2026-12-22: Found while checking ETH-301. Not placed in a wave.
- 2026-12-23: Placed in M5.6 Wave 17 by Claude (Nate left the choice).
- 2026-12-24: Nate allowed merging this wave's item PRs into `m56-wave-17` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-24: Spec drafted.
- 2026-12-24: Spec approved by Nate. Started on `eth-379-guild-hall-gate-name`, from `m56-wave-17`; worktree `.claude/worktrees/eth-379`. Sonnet builder, Opus review. Peer review: Low (text only).
- 2026-12-24: Done in PR [#387](https://github.com/nk3668/ethuathia/pull/387) into `m56-wave-17`. Claude read the diff, and a fresh-context Claude review of 4200876c found no defects beyond a stale test title, fixed in 3415d6cd along with a UI test that now opens the Underfold by a real victory. `npm run check` passes on 3415d6cd. On a new profile, Tier III nodes now give the hidden-quest reason in place of Tier II's Long Muster one, as the spec's "every node under that divider" asks. Not yet looked at in the browser: planned on the merged wave.
- 2026-12-24: Checked in the browser on the merged wave (7fa93142): on a new profile neither the divider, its tooltip nor the rest of the Town page names the quest or the Underfold. No console errors.
