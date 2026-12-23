---
id: ETH-379
title: Guild Hall Tier III names The Far Muster before the Underfold is open
type: bug
status: idea
priority: P3
milestone: M5.6
epic: town-meta
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-23
---

## Summary
On a new profile, the Guild Hall tree shows "Tier III - locked: Complete the contract The Far Muster and walk out of the dungeon". That contract belongs to the Underfold, which the player hasn't unlocked.

## Why
ETH-338 settled that nothing tied to a locked dungeon is named before that dungeon opens. The Codex and the Prepare screen follow the rule, but this divider (ETH-210) doesn't. It doesn't say "Underfold", only the contract's name.

## Acceptance criteria
- [ ] Until the contract's dungeon is available, the tier divider says the tier is locked without naming the contract.
- [ ] Once the dungeon opens, the divider names the contract as it does now, without a reload.
- [ ] A UI test covers a new profile and the change at the first victory.

## Notes
- Seen in the dev browser on 2026-12-22 with a new profile: Town, Guild Hall.
- `isBuildingShown` (`src/meta/prepare/buildingQuests.ts`, ETH-301) applies the same rule to whole buildings.

## Log
- 2026-12-22: Found while checking ETH-301. Not placed in a wave.
- 2026-12-23: Placed in M5.6 Wave 17 by Claude (Nate left the choice).
