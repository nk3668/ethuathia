---
id: ETH-409
title: Keep the targeting banner off the target near the top of a map
type: bug
status: idea
priority: P3
milestone: later
epic: ui-shell
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
While aiming, the banner sits over the top of the map. Near the top edge of a floor the camera can't scroll further, so the banner covers the shooter, the cursor and the target.

## Why
The player can't see what they are aiming at.

## Acceptance criteria
- [ ] With the shooter and target on the top rows of a floor, both and the cursor stay visible while aiming.
- [ ] It works in Follow and Whole floor, and in the smallest window the app allows (768x600).

## Notes
- Seen at about 1400x850 on the Hollow Court: shooter at y 3, target at y 1.
- The banner is `src/ui/shell/TargetingHud.tsx`. Options for the spec: move the banner to the bottom when the target is near the top, or let the camera leave room above the floor while aiming.

## Log
- 2026-12-24: Found in the ETH-296 browser check (Wave 18), filed at Nate's request. Not placed in a wave.
