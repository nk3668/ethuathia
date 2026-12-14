---
id: ETH-309
title: Keep town progress when a run's save can't be loaded
type: spike
status: idea
priority: P2
milestone: later
epic: saves-platform
size: S
depends_on: []
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Find out what happens today when the in-progress run can't be loaded (a corrupt or too-old run state, a failed migration, a crash mid-write), and make sure town progress (currencies, trees, roster, Mastery, Codex) still loads even when the run is lost.

## Why
Nate (2026-12-14): resuming a run is low priority, but progression must carry over. Bonus sections and expanded floors (M5.6) make run state bigger, so a run save that fails to load gets more likely, and it must never cost the player their town.

## Acceptance criteria
- [ ] Experiment: break a saved run in a few ways (corrupt floor data, an unknown content id, a failed migration) and record what the game does now.
- [ ] If a failure can lose town progress, propose the fix: for example save the profile and the run separately, or load the profile first and drop only the run.
- [ ] Decide what happens to the lost run's at-risk currency (lost, or banked as on a retreat or a wipe) and tell the player in a message.

## Notes
Tabled until after M5.5 and M5.6 (Nate, 2026-12-14).

## Log
- 2026-12-14: Created from the M5.5 review with Nate.
