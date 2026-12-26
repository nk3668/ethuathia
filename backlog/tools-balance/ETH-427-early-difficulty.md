---
id: ETH-427
title: Retune Old Delve difficulty and early progression
type: feature
status: done
priority: P2
milestone: M5.7
epic: tools-balance
size: M
depends_on: [ETH-420, ETH-421]
assignee: codex
created: 2026-12-25
updated: 2026-12-25
---

## Summary
Implement the [early difficulty proposal](../../docs/proposals/early-difficulty.md) in an isolated playtest branch. The broader bonus-section and route-fork reviews in [ETH-299](ETH-299-exploration-balance.md) and [ETH-378](ETH-378-route-fork-balance.md) stay deferred.

## Why
The second berth and early Mastery points arrive too quickly. New parties benefit from tight spacing immediately and rarely lose the relic on the way home.

## Acceptance criteria
- [x] Spread out is the default in the sim, Prepare and starter loadouts. Loose stays in Open Ranks. Skirmish Treatise unlocks Stick together and Keep away for 1,200 Renown. Rally moves out of Campaign Ledgers into its own later Tier II node requiring Skirmish Treatise. Existing active picks remain usable and locked loadout picks are reported.
- [x] The Old Delve uses 2.10 room budget, 1× patrols and 50% larger expected return waves (extraFraction 0.65). Leave Underfold encounters, Omens and surge kill XP rules alone.
- [x] Old Delve depth rewards use round(10 × depth^0.8) from floor two, with correct previews and settlement. Other dungeon curves, turn and objective rewards and wipe loss stay unchanged.
- [x] Guild-wide Mastery costs round(400 × 1.05^L) through level 40. Preserve old earned levels, fractional progress, overflow and class run counts. Check existing talent builds and save round trips.
- [x] Update design references and tests, run the repository checks, inspect the UI and compare the combined changes on matched seeds 1–20. Record known differences and outstanding review.

## Implementation decisions
Keep this branch separate from the milestone demo. Place Rally Drills at 1,800 Renown in row 7, column 0, matching the price of Disruption Drills and preserving the reserved Hexer cell. Bundling Rally with Disruption Drills instead would remove a purchase but tie it to unrelated tactics.

For post-40 HP, keep the level-40-to-41 price on the new curve and increase later steps by the old linear 15.6 XP per level. Indefinite compounding risks making the repeatable HP reward inaccessible. Converting banked XP once preserves existing players' talent budgets. No further reduction to XP from surge kills is included.

## Log
- 2026-12-25 — Nate requested implementation of the reviewed recommendations on a new branch and allowed M5.7. Codex took ETH-427 alongside the separate ETH-424 milestone review in M5.7 wave 6, based on `m57-wave-6` at `6cf43e4a`. Branch `eth-427-early-difficulty`, worktree `.claude/worktrees/eth-427`. High peer priority for saves, combat balance and progression. Extended runs remain deferred.
- 2026-12-25 — M5.7 closed while this branch was in progress. Fast-forwarded to `84a3257b` for the milestone review and M6 plan. No gameplay changes intervened. Review the Renown decision before ETH-141 in M6 wave 8. Independent review remains pending before merge.
- 2026-12-25 — [Matched results and wave replays](../../docs/DIFFICULTY_PHILOSOPHY.md#eth-427-early-difficulty-playtest). Ran `npm run sim -- --seeds 20 --recruits --party 1 --compare 6cf43e4a` and repeated for party 2. All final hashes changed as expected with state v68, new encounters, formation and Renown. Solo wins fell from 7 to 3 and duo wins from 18 to 7. Forcing `--formation stick_together` gave 10 duo wins with seed 5 extended to 18,000 steps. Four solo, four default duo and eight tight duo runs triggered stuck detection. All finished. No 200-seed gates.
- 2026-12-25 — Content validation passed. Edge at 1440×960 showed the starter pick, locked options, both Library nodes, prices and prerequisites without browser errors. Checked both dungeons' Renown examples. Verified 40,004 sample XP conversions through level 10,000 against independently summed prices, with no level changes and at most half an XP of rounding. `npm run check` passed typecheck, lint and all 5,729 tests in 441 files.
- 2026-12-25 — Opened [PR #422](https://github.com/nk3668/ethuathia/pull/422) against main. Codex self-reviewed `98b24772` against `84a3257b`. The published diff matched the verified changes across 66 files. No actionable findings against this base, review threads or reported CI checks. Standard T0 against the PR base changed all 20 hashes as expected, with 7 → 3 solo wins and no caps. Independent review pending. PR #421 also introduces run version 68. Reconcile the two migrations on whichever branch lands second and rerun the save tests.
- 2026-12-25 — Addressed [the independent review](https://github.com/nk3668/ethuathia/pull/422#issuecomment-8080497697) and [the #421 follow-ups](https://github.com/nk3668/ethuathia/pull/422#issuecomment-8080384146). Integrated `477972a2`, kept its 67 → 68 migration and added 68 → 69. Both Renown tooltips respect the dungeon milestone. Edge verified fresh, unlocked and reset profiles. Slay hunts now regroup within three tiles of an injured member or closer if the formation requires it. Ordinary exploration and recovery keep their formation spacing. Updated hunter and route copy, design references and regression coverage. Loose with Cautious still gives 8/4 spacing. Slay awards remain 150/200/500 pending ETH-141.
- 2026-12-25 — Typecheck, lint and 5,855 tests in 448 files passed. The standard solo and recruit duo comparisons against `477972a2` reproduced 7 → 3 and 18 → 7 wins on seeds 1–20. Each had four stuck flags, zero caps and 20 changed hashes as expected for the new defaults and run version. Independent re-review pending.
- 2026-12-25 — Final code review of [#422](https://github.com/nk3668/ethuathia/pull/422) at `b0f914f3` against `477972a2` found no remaining blockers. Rechecked run and profile migrations, the milestone gate, reward accounting, formation unlocks and pre-hunt recovery against the review findings. High priority for saves, AI and economy. Nate authorized merging after a clean Codex review of the fixes, waiving a second independent review. The original independent review requested changes. ETH-141 should remeasure currency rates and slay payouts in M6 wave 8. Extended runs remain deferred.
