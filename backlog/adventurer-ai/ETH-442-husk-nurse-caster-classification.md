---
id: ETH-442
title: Classify Husk nurse and hatch casters as casters in enemyKind
type: bug
status: done
priority: P1
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-416]
assignee: codex
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Ensure `enemyKind()` classifies monsters with `hatch` abilities (such as `monster.husk_nurse`) as casters so **Focus: Casters** and anti-caster abilities target them.

## Why
`enemyKind()` in `src/sim/combat/focus.ts:26-30` defines `caster` as `ranged || hasMonsterTag(enemy, 'heal') || hasMonsterTag(enemy, 'buff')`. Because `ability.m_hatch` (`src/content/monsterAbilities.ts:500-515`) is tagged `['utility']` with `target: 'self'`, `enemyKind(huskNurse)` returns `{ caster: false, ranged: false }` (reproduced). **Focus: Casters**, Lorekeeper **Hush**, Runeward silence circle, and Vanguard disrupt all ignore the Husk nurse, breaking the primary Pale Orchard counterplay described in the Codex.

## Acceptance criteria
- [x] Update `enemyKind()` in `src/sim/combat/focus.ts` so monsters carrying a `hatch` ability return `caster: true`.
- [x] Verify `tactic.casters` targets Husk nurses and Lorekeeper Hush, Runeward Null Circle and Vanguard Overpower trigger on Husk nurses in the Pale Orchard.
- [x] Add focused sim regression tests for `enemyKind(huskNurse)`, `tactic.casters` and `ability.hush`.

## Spec
Use `isHatchAbility` on the monster's abilities, including template grants. Hatching qualifies a monster as a caster even while the ability is on cooldown. It gives no ranged reach and leaves other utility powers alone. Update the Casters description. No save or ability changes.

In fixed-seed combat, verify that `tactic.casters` picks the nurse over a weaker melee foe, Hush silences her, Null Circle targets her alone and Overpower targets her without a wounded ally. Check a melee foe as a negative control.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #411 / #413, ETH-416).
- 2026-12-28: Planned for M6.1 wave 1, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Nate approved implementation. Codex started ETH-442 alongside ETH-443 and ETH-345 in M6.1 wave 1. Preparing in `.claude/worktrees/eth-442` on `eth-442-prep` at `56816ec1` pending `m61-wave-1`. Peer review priority is High (AI targeting).
- 2026-12-28: Built at `0d5bee1d`. All five tests in `test/sim/hatchCaster.test.ts` failed before the change and passed after. In a generated Underfold (seed 1, d14b), staged each hero beside a lone Husk nurse. Hush and Null Circle applied Silenced, Overpower applied Hobbled. Each cited the caster condition. Edge rendered the Casters tooltip without overflow or console issues.
- 2026-12-28: Compared `0d5bee1d` with `56816ec1` via `npm.cmd run sim -- --seeds 20 --compare 56816ec1 --jobs 2`. Old Delve had 20 identical hashes, 4 stuck events, 16 deaths and mean depth 9.10 on both sides. With `--dungeon underfold --preset progressed --party 4 --route-preference alternate --focus casters`, both sides had 9 stuck events, 80 deaths and mean depth 7.75. Neither dungeon hit the turn cap. Extended runs remain on hold.
- 2026-12-28: Only Underfold seed 14 changed. First difference on d14b at turn 6840, when Guard the Front skipped a Husk nurse under its existing caster exclusion. The Bulwark pursued a Mending draught instead. Relevant to ETH-443 in this wave. Logs in `%TEMP%/eth442-0d5bee1d-{delve,underfold,trace}.log`.
- 2026-12-28: `npm.cmd run check` with `VITEST_MAX_WORKERS=3` passed on `0d5bee1d` (typecheck, lint, 6,546 tests in 483 files, `%TEMP%/eth442-0d5bee1d-check.log`).
- 2026-12-28: Opened [#450](https://github.com/nk3668/ethuathia/pull/450) from `eth-442` into `m61-wave-1` at `ca03eedd`. Preserved the ETH-443 claim when resolving the adjacent index rows. Only docs and backlog records differ between the tested and published bases, and between `0d5bee1d` and `1c91000a`. The checks above carry over per WORKFLOW.md.
- 2026-12-28: Checked published scope and evidence at `c37b4902`. No findings, comments, review threads or CI checks listed. The tactic description changed in content only. ETH-443's `src/sim/combat/tacticRoles.ts` is untouched. High priority (AI rules), awaiting independent review by Gemini or Claude and Nate's go-ahead.
- 2026-12-28: Nate approved merging [#450](https://github.com/nk3668/ethuathia/pull/450) into `m61-wave-1`. Item checks passed (6,546 tests and both 20-seed comparisons above). Under the updated workflow at `e0622109`, independent review by Gemini or Claude remains owed for this High item (AI targeting). Recorded in INDEX.md for Nate to arrange. Include the seed 14 Guard the Front interaction alongside ETH-443.
- 2026-12-29: Independent Gemini peer review on [#463](https://github.com/nk3668/ethuathia/pull/463#issuecomment-8190178481) cleared ETH-442 (clean; seed 14 interaction with ETH-443 matches other `support` casters). Added a cooldown-independence regression guard for `enemyKind(nurse)` in `test/sim/hatchCaster.test.ts` on `m61-wave-1-review-fixes` at `74ca119` (77/77 targeted tests and `npm run check` 486 files / 6,636 tests pass).
