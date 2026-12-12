---
id: ETH-263
title: Preserve talent edits when saving party loadouts
type: bug
status: idea
priority: P2
milestone: M5.4.1
epic: behavior-rules
size: M
depends_on: [ETH-164, ETH-088]
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Save the talents currently shown in Prepare even after editing a linked adventurer build.

## Why
Save a nine-point Vanguard build, reset it and spend one point. Save a party loadout and apply it. The slot returns to nine points because the loadout still references the old build.

## Acceptance criteria
- [ ] Reapply a party loadout saved after the nine-to-one-point edit and restore exactly one point.
- [ ] Cover resetting to zero and distinguish an intentional blank build from a legacy loadout without talent data.
- [ ] Keep unchanged links working and preserve the original named build when saving edited party settings.

## Notes
The review covered PRs #151, #165, #173 and reproduced this on `m54` at `ddc6f08`. Start with [src/ui/prepare/components/TacticsPanel.tsx](../../src/ui/prepare/components/TacticsPanel.tsx).

Should editing talents unlink the build immediately or should saving compare the current slot with the linked build?

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 2 (ETH-263 and ETH-264).
