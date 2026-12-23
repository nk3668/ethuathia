---
id: ETH-387
title: Scale a section's own monsters to the floor's Danger
type: feature
status: in-progress
priority: P2
milestone: M5.6
epic: dungeon-gen
size: S
depends_on: [ETH-383]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
The groundwork ETH-306 and ETH-307 share: a monster that belongs to one bonus section and is as strong as the floor it stands on.

## Why
The bell sentinels and the rubble burrowers are new monsters (Nate, 2026-12-23) that can appear at any depth in either dungeon. Building the scaling once keeps the two section items independent, as ETH-383 did in Wave 14. ETH-308's champion can use it too.

## Acceptance criteria
- [ ] One helper scales a monster def from its own Danger to a given one, through the ordinary overlay, so tooltips, the log, HP and threat stay correct.
- [ ] Such a monster never appears in a floor's own pool, a surge or a respawn.
- [ ] The `spawn` encounter outcome can scale what it brings out.
- [ ] The Codex says the monster is found only in its section and grows with the floor.
- [ ] Runs without an open section replay exactly as before (T0).

## Spec (approved by Nate, 2026-12-23)
- **Helper:** taken out of `buildScaledLocalSurgeOverlay`, which keeps its results and its "the Roused" title. Section monsters use the same per-Danger numbers without the title.
- **Def:** `handPlaced`, with a low Danger of its own, so it is only ever scaled up.
- **No section type and no new monster goes live here.** A test-only def covers the helper.
- **Save impact:** none. No `STATE_VERSION` bump.
- **Tests:** a Danger gap of 0, a middling one and the Underfold's deepest; Roused locals unchanged; a scaled `spawn`; absent from pools, surges and respawns.

## Notes
- Peer review: High (a shared piece later items build on).
- Built and merged into `m56-wave-15` first; ETH-306, ETH-307 and ETH-382 then run side by side.

## Log
- 2026-12-23: Created while writing the Wave 15 specs, after Nate chose new, scaled monsters for both sections.
- 2026-12-23: Spec approved by Nate. Started on `eth-387-section-monsters`, from `m56-wave-15`; worktree `.claude/worktrees/eth-387`. Sonnet builder, Opus review. Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
