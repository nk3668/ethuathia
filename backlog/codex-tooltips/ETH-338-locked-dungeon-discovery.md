---
id: ETH-338
title: Hide locked dungeon contracts and count only visible Codex entries
type: bug
status: done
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
- [x] Before the first victory, the contract list, search and detail pane cannot name the Underfold via The Far Muster. Dungeons reads 1 / 1.
- [x] Use the same profile visibility for section denominators, modal and launcher counts. Search and category filters must not change overall progress.
- [x] After unlock, show both dungeons and the correct contract source without requiring a reload. Cover the transition in a UI test.

## Notes
Compare `src/ui/prepare/components/ContractsPanel.tsx:43–47` and the dungeon renderer’s visibility predicate. Preserve the approved generic teaser and existing contract eligibility rules.

## Spec (approved)

**Player experience.** Before the first Old Delve victory, the Codex does not list or search The Far Muster, or reveal its Underfold source in its detail pane. Dungeons shows 1 / 1. The existing generic dungeon teaser remains. When the profile unlocks the Underfold, the open Codex updates immediately. Dungeons shows 2 / 2, The Far Muster becomes searchable and its detail shows The Underfold in the Offered in field. The Codex shows a dungeon-tied contract once its dungeon is available even if a different dungeon is selected in Prepare. Selection and eligibility there remain unchanged.

**Visibility and counts.** Use Prepare's `isAvailable(profile, contract.dungeon)` rule for dungeon-bound contracts. Contracts without a dungeon remain visible. Do not apply Prepare's quest offer, completion, selected-dungeon or slot rules to the Codex. Respect each renderer's profile visibility before evaluating discovery, search, grouping, selection, filter availability or counts. For ordinary sections, count all profile-visible definitions in the denominator and known visible definitions in the numerator. For discovered-only sections, both counts include only known visible definitions. Hidden renderers remain excluded. Section counts and modal/launcher totals use these same rules across all kinds, independently of search and category selection. A filter pill requires an eligible visible definition (and, for discovered-only kinds, a known one). If a selected entry becomes invisible, resolve the detail from the remaining visible rows. Do not retain its text. Profile changes must invalidate all relevant derived values without reopening the modal or reloading.

**Scope and compatibility.** Update the contract renderer and Codex presentation/count derivation, using current profile state. Preserve unknown-entry hints, discovered-only semantics, keyboard navigation, narrow detail behavior, and existing Explain behavior outside the Codex. No simulation, unlock, contract eligibility, content, persistence, migration or save-format changes.

**Verification.** Extend rendered Codex UI tests using a fresh profile and a live profile update representing the first victory. Assert the hidden contract cannot appear in list, search or detail. Check that the dungeon section is 1 / 1, the generic Prepare teaser remains, and modal and launcher totals agree and exclude hidden entries. Check search and category filters leave progress unchanged, including discovered-only behavior. Without remounting, unlock the dungeon and assert 2 / 2, the contract and its source appear, and both totals update consistently. Exercise a selected row becoming invisible if profile state is replaced. Retain Prepare's existing eligibility coverage. Verify both states in a browser and run `npm run check` after implementation.

**Approved decision.** Show the contract as soon as its dungeon opens. This keeps the journal stable when Prepare selections change. Requiring the dungeon to be selected would hide the contract on other runs. Waiting for a quest offer would hide progression information.

No thematic additions are proposed.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#262](https://github.com/nk3668/ethuathia/pull/262), [#292](https://github.com/nk3668/ethuathia/pull/292).
- 2026-12-18: Nate assigned M5.5.1 Wave 1 (ETH-338 and ETH-334) to Codex on `m551-wave-1` from main at `46dc595`. Dependencies ETH-295 and ETH-210 are done. Claimed `eth-338-locked-dungeon-discovery` in `.claude/worktrees/eth-338` for GPT-6.1 Terra. High peer priority for hidden dungeon information. Spec pending Nate’s approval. Target the wave branch and hold integration into main until ETH-166 lands.
- 2026-12-18: Drafted the profile-visibility and live-unlock spec for Nate's review and recommended matching Prepare's dungeon availability gate. No implementation approved yet.
- 2026-12-18: Nate approved the spec and the recommended dungeon availability gate.
- 2026-12-18: Headless Edge verification passed: live profile unlock changed Dungeons from 1 / 1 to 2 / 2 and both totals from 259 / 666 to 261 / 668; search, contract source, teaser and profile reset behaved as specified, with no console or network errors.
- 2026-12-18: Targeted Codex and Prepare tests passed (54); strengthened Codex tests passed (38). Full `npm run check` passed outside the sandbox with two workers (303 files, 3,768 tests). The initial sandbox run passed typecheck and lint but two parallel-worker tests failed with `uv_os_get_passwd` ENOMEM.
- 2026-12-18: Opened [#302](https://github.com/nk3668/ethuathia/pull/302) against `m551-wave-1`. Codex reviewed `fd8fdd4` against `3336b73` for visibility, live unlock, search, counts and profile reset. No actionable findings. GitHub showed no comments, review threads or CI checks. High priority for independent review before merge. The wave stays off main until ETH-166 lands.
- 2026-12-18: Nate waived independent review and directed merge after Codex review for [#302](https://github.com/nk3668/ethuathia/pull/302) and promotion of the verified wave before ETH-166. Verified the tested implementation is unchanged at `24244ea` and all criteria are met. M5.5.1 Wave 1 targets `m551-wave-1`. Leave Wave 2 (ETH-332 and ETH-333) unclaimed until a fresh session. Extended 200-seed runs remain on hold.
- 2026-12-18: Final check passed (3,768 tests). [#302](https://github.com/nk3668/ethuathia/pull/302) merged at `294c176`. Verified the merged records and removed both clean item worktrees. Wave 1 is complete. Wave 2 remains unclaimed.
