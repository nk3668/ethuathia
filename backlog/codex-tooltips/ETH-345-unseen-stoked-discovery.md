---
id: ETH-345
title: Delay discovery of Stoked until the party sees the buff
type: bug
status: done
priority: P1
milestone: M6.1
epic: codex-tooltips
size: M
depends_on: [ETH-139]
created: 2026-12-17
updated: 2026-12-30
---

## Summary
Unseen helpful monster statuses (`status.stoked` on Kilnmaster Orsolt, `status.veiled` on The Orchard Queen, `status.guttering` on The Last Chandler, and other `visible: false` buffs) can unlock boss-spoiling Codex entries and leak floating VFX callouts before the party sees the monster.

## Why
`src/sim/stats/statuses.ts:181-188` only sets `selfApplied: true` when `def.harmful && by?.id === entity.id`. Helpful monster self-buffs emit `visible: false` with `selfApplied: undefined`, so both:
- `STATS_DISCOVERIES.statusApplied` (`src/sim/stats/index.ts:517`, which checks `e.selfApplied === true && e.visible === false`) unlocks the Codex entry out of sight — reproduced for `status.veiled` (naming The Orchard Queen) and applies identically to `status.guttering` (naming The Last Chandler) and `status.stoked` (naming Kilnmaster Orsolt).
- `src/ui/map/vfxExtract.ts:230-241` uses the same `ev.visible === false && ev.selfApplied === true` guard, leaking `+Veiled`/`+Guttering`/`+Stoked` floating callouts when an unseen buff arrives in the same update batch as sighting.

## Acceptance criteria
- [x] Apply `status.stoked`, `status.veiled`, `status.guttering`, and any other helpful monster status out of sight and verify that the live and banked Codex, search, log, and floating VFX reveal no unseen boss information.
- [x] Suppress `visible: false` `statusApplied` events in `vfxExtract.ts` regardless of `selfApplied` (matching `zoneCreated`).
- [x] Discover the active status on first sight even if the next refresh emits no event. An effect that expires unseen stays undiscovered.
- [x] Preserve normal visible and party status discovery, quiet refreshes and existing discoveries across a save and reload. Extend the hidden-event guard.

## Notes
ETH-139 explicitly retained discovery because filtering hidden applications alone can lose it forever. Cover the first-sight path before changing the filter. Check similar helpful effects without introducing extra log spam.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-26: Raised to P1 and expanded in the [M5.7 merge review](../M5.7-REVIEW.md) to cover `status.veiled` (PR #411), `status.guttering` (PR #404), all `visible: false` helpful monster statuses, and the matching `vfxExtract.ts:231` guard.
- 2026-12-28: Planned for M6.1 wave 1, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Claimed by Claude. M6.1 wave 1 (ETH-443, ETH-345; Codex has ETH-442), branch eth-345 from m61-wave-1, worktree .claude/worktrees/eth-345.
- 2026-12-28: Built at `3e99480d` (Sonnet builder). A status put on out of sight, helpful or harmful, discovers nothing. The new quiet event `statusSighted` (`src/sim/stats/sighting.ts`) discovers it when a creature holding it is in view at the end of a step, once per status per run. No saved field, no random draws. Callouts skip every `visible: false` status.
- 2026-12-28: Checks on `3e99480d`: typecheck and lint pass; 6571 of 6580 tests passed, and the 9 failures were timeouts in 6 files that pass rerun alone (123 of 123). Without the change, 35 of 121 tests in the four touched files fail. T0 against `ca03eedd`, 20 seeds: Old Delve identical; Underfold seeds 8, 16, 17 and 18 differ only in the Codex tracker (all 20 match with it left out of the hash).
- 2026-12-28: Browser check: Veiled put on an unseen pit badger added no log line, then showed on its card and in the Codex search once it was in view. Console clean. The Codex before the sighting was checked by tests only.
- 2026-12-28: Opened [#454](https://github.com/nk3668/ethuathia/pull/454) into `m61-wave-1`. Scope and evidence checked, no findings. High (hidden state): peer review is owed and listed in INDEX.md. Filed [ETH-465](../map-renderer/ETH-465-unseen-resist-and-shield-callouts.md) for the same gap in resist and shield callouts.
- 2026-12-28: M6.1 wave 1 complete (ETH-443, ETH-345, ETH-442). Next is wave 2: ETH-445 and ETH-375 for Claude, ETH-444 for Codex (its spec needs approval from Nate first).
- 2026-12-29: Independent Gemini peer review on [#463](https://github.com/nk3668/ethuathia/pull/463#issuecomment-8190178481) found no blockers, with one narrow edge case: `noticeStatuses` built `known` from pre-concealment `events`, so a concealed Grove keeper's `statusApplied` on a curtain tile could suppress `statusSighted` for a visible monster holding the same status that step. Fixed on `m61-wave-1-review-fixes` at `74ca119` by filtering with `!hiddenKeeperEvent(state, e)` (new test failed before the fix, passed after). `npm run check`: 486 files / 6,636 tests pass; T0 20/20 identical in both dungeons against `2219daf7`. Claude or Codex to recheck the follow-up diff.
- 2026-12-30: Nate waived the review still owed on the follow-up fix ([#466](https://github.com/nk3668/ethuathia/pull/466)).
