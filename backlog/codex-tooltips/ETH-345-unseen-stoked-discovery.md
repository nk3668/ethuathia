---
id: ETH-345
title: Delay discovery of Stoked until the party sees the buff
type: bug
status: in-progress
priority: P1
milestone: M6.1
epic: codex-tooltips
size: M
depends_on: [ETH-139]
created: 2026-12-17
updated: 2026-12-28
---

## Summary
Unseen helpful monster statuses (`status.stoked` on Kilnmaster Orsolt, `status.veiled` on The Orchard Queen, `status.guttering` on The Last Chandler, and other `visible: false` buffs) can unlock boss-spoiling Codex entries and leak floating VFX callouts before the party sees the monster.

## Why
`src/sim/stats/statuses.ts:181-188` only sets `selfApplied: true` when `def.harmful && by?.id === entity.id`. Helpful monster self-buffs emit `visible: false` with `selfApplied: undefined`, so both:
- `STATS_DISCOVERIES.statusApplied` (`src/sim/stats/index.ts:517`, which checks `e.selfApplied === true && e.visible === false`) unlocks the Codex entry out of sight — reproduced for `status.veiled` (naming The Orchard Queen) and applies identically to `status.guttering` (naming The Last Chandler) and `status.stoked` (naming Kilnmaster Orsolt).
- `src/ui/map/vfxExtract.ts:230-241` uses the same `ev.visible === false && ev.selfApplied === true` guard, leaking `+Veiled`/`+Guttering`/`+Stoked` floating callouts when an unseen buff arrives in the same update batch as sighting.

## Acceptance criteria
- [ ] Apply `status.stoked`, `status.veiled`, `status.guttering`, and any other helpful monster status out of sight and verify that the live and banked Codex, search, log, and floating VFX reveal no unseen boss information.
- [ ] Suppress `visible: false` `statusApplied` events in `vfxExtract.ts` regardless of `selfApplied` (matching `zoneCreated`).
- [ ] Discover the active status on first sight even if the next refresh emits no event. An effect that expires unseen stays undiscovered.
- [ ] Preserve normal visible and party status discovery, quiet refreshes and existing discoveries across a save and reload. Extend the hidden-event guard.

## Notes
ETH-139 explicitly retained discovery because filtering hidden applications alone can lose it forever. Cover the first-sight path before changing the filter. Check similar helpful effects without introducing extra log spam.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-26: Raised to P1 and expanded in the [M5.7 merge review](../M5.7-REVIEW.md) to cover `status.veiled` (PR #411), `status.guttering` (PR #404), all `visible: false` helpful monster statuses, and the matching `vfxExtract.ts:231` guard.
- 2026-12-28: Planned for M6.1 wave 1, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Claimed by Claude. M6.1 wave 1 (ETH-443, ETH-345; Codex has ETH-442), branch eth-345 from m61-wave-1, worktree .claude/worktrees/eth-345.
