---
id: ETH-359
title: Close the ETH-166 documentation and test gaps
type: chore
status: done
priority: P3
milestone: M5.6
epic: tools-balance
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
Restore one test that can no longer fail, bring the docs in line with the ETH-166 changes and fix two small naming slips.

## Why
- `test/sim/encounters.test.ts`: the Underfold branch asserts that a sum of set sizes is at least 0, which always passes.
- `docs/ARCHITECTURE.md` still describes flat armor subtraction and the old gear weights.
- `docs/DIFFICULTY_PHILOSOPHY.md` still gives `max(1, roll + damage - armor)` under combat math.
- `docs/design/m4-classes.html` shows the old Runic Ward (cooldown 12) and Siphon Mend (self, cooldown 22), and lacks Pyrecaster.
- `CLAUDE.md` section 10 says the Underfold starts at similar difficulty to the Old Delve. It now starts at Danger 4.
- `item.oathbreaker_greatsword` is displayed as "Oathblade greatsword" (`src/content/deepItems.ts:277`), sharing a name with the Oathblade monster and not matching its id.
- Comments in `deepItems.ts` and `affixes.ts` say depth 13 where the gate is 14.

## Acceptance criteria
- [x] The Underfold branch asserts which early monsters or squads appear, and fails if none do.
- [x] Tests cover Pyrecaster's rules and its 5-turn MP interval, and Runic Ward's pulse beside a sleeping foe.
- [x] The listed docs match the code, and the m4-classes artifact is republished with its index entry.
- [x] The greatsword's name and the depth comments are corrected.

## Spec (approved by Nate, 2026-12-22)
**Tests**
- `test/sim/encounters.test.ts`: for the Underfold, assert that Shield & bolt groups (a brute and a caster sharing a `groupId`) appear on the early floors, naming the monsters. Lone casters stop at Danger 3 and the Underfold starts at 4.
- `test/sim/tacticsFit.test.ts`: Pyrecaster's rows hold with a foe adjacent or a blocked shot, and with a foe in sight it gains 1 MP every 5 turns, against 8 without the role.
- `test/sim/runewardAegisSigilcraft.test.ts`: what Runic Ward's pulse does to a sleeping foe beside the caster. Confirm the behavior first; report anything surprising instead of locking it in.

**Docs**
- `docs/ARCHITECTURE.md` and `docs/DIFFICULTY_PHILOSOPHY.md`: armor scales damage by 8 / (8 + armor), rounded down, minimum 1. Correct the base gear weights and their example.
- `CLAUDE.md` section 10: the Underfold starts at Danger 4, harder than the Old Delve.
- `docs/design/m4-classes.html`: Runic Ward (cooldown 9, Weakens adjacent foes for 2 turns) and Pyrecaster. Update the design index and republish the artifact.

**Names:** the greatsword is displayed as "Oathbreaker greatsword"; its id stays. The remaining "13" comment is in `affixes.ts`; `deepItems.ts` is already right.

**Checks:** full tests, typecheck, lint and a T0 identity check, where only the sword's name may differ. Peer review: Low.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: The Siphon Mend, Siphoning Lines and Thrifty Wards rows of `m4-classes.html` are handled by ETH-356. The Runic Ward and Pyrecaster rows stay with this item.
- 2026-12-22: Started in M5.6 Wave 7 (with ETH-362) on `eth-359-docs-test-gaps`, from `m56-wave-7`; worktree `.claude/worktrees/eth-359`. Claude (Sonnet builder, Opus orchestrator). Nate approved the spec and authorized merging this wave's item PRs into the wave branch.
- 2026-12-22: Done in PR [#330](https://github.com/nk3668/ethuathia/pull/330) into `m56-wave-7`. Self-review of `6a52197f` found no issues. 4,015 tests, typecheck and lint pass. T0 identity, 20 seeds each: Old Delve solo and party of four identical; Underfold `uf_ready` differs in the state hash of seeds 14 and 20 only, and both states match the base exactly once the sword's old name is put back. Peer review: Low; Nate authorized merging this wave's item PRs into the wave branch. Runic Ward's flash wakes a sleeping foe and leaves it Weakened. Noticed, not changed: Pyrecaster's rows depend on the wielded weapon's range, so they skip an Ember Bolt target at 5 to 6 tiles with a sling, and never fire with the staff in hand.
