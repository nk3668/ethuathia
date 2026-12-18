---
id: ETH-338
title: Hide locked dungeon contracts and count only visible Codex entries
type: bug
status: in-progress
assignee: codex
priority: P1
milestone: M5.5.1
epic: codex-tooltips
size: S
depends_on: [ETH-295, ETH-210]
created: 2026-12-17
updated: 2026-12-18
---

## Summary
On a fresh profile, searching the Codex for Underfold finds The Far Muster and describes the locked dungeon. Dungeons also reads 1 / 2 when only the Old Delve is listed.

## Why
`src/ui/codex/renderers/contract.tsx:20–42` makes all contracts known even though Prepare hides this one. `src/ui/codex/CodexPanel.tsx:69–81,489–504` filters rows but uses all definitions for section totals and ignores visibility in the overall counts. Both the search and section count reproduced in a rendered Codex.

## Acceptance criteria
- [ ] Before the first victory, the contract list, search and detail pane cannot name the Underfold via The Far Muster. Dungeons reads 1 / 1.
- [ ] Use the same profile visibility for section denominators, modal and launcher counts. Search and category filters must not change overall progress.
- [ ] After unlock, show both dungeons and the correct contract source without requiring a reload. Cover the transition in a UI test.

## Notes
Compare `src/ui/prepare/components/ContractsPanel.tsx:43–47` and the dungeon renderer’s visibility predicate. Preserve the approved generic teaser and existing contract eligibility rules.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#262](https://github.com/nk3668/ethuathia/pull/262), [#292](https://github.com/nk3668/ethuathia/pull/292).
- 2026-12-18: Nate assigned M5.5.1 Wave 1 (ETH-338 and ETH-334) to Codex on `m551-wave-1` from main at `46dc595`. Dependencies ETH-295 and ETH-210 are done. Claimed `eth-338-locked-dungeon-discovery` in `.claude/worktrees/eth-338` for GPT-6.1 Terra. High peer priority for hidden dungeon information. Spec pending Nate’s approval. Target the wave branch and hold integration into main until ETH-166 lands.
