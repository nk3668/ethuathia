---
id: ETH-371
title: Credit Pyrecaster for the spells it casts
type: bug
status: done
priority: P3
milestone: M5.6
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-22
---

## Summary
Pyrecaster's casting rule checks the range of the weapon in hand, not of the spell, so many of its casts are credited to the built-in AI.

## Why
`ROLE_PYRECASTER` gates `act.cast_ability` with `cond.shot_clear`, which needs a ranged weapon with a foe inside its range. With a staff or no weapon the role's row never holds, and with a sling (range 4) it misses foes at 5 and 6 tiles. The baseline's own casting rule then casts the same spell, so **no cast is lost**: a probe with a sling, a staff and no weapon cast Ember Bolt at 2 to 6 tiles every time. The log line and the option's hit count leave Pyrecaster out. Design: `CLAUDE.md` §5.2 (Readable).

## Acceptance criteria
- [x] With an enemy in reach of a ready spell and none adjacent, Pyrecaster is credited for the cast whatever it wields.
- [x] The plain shot still needs a ranged weapon and its range.
- [x] What the adventurer does each turn is unchanged.
- [x] Skirmisher is unchanged.
- [x] The tooltip and Codex text say that casting needs no weapon and the plain shot does.

## Spec (Nate, 2026-12-22: "Fix the credit")
- Add a condition for "clear to cast": an enemy in sight, none adjacent, not fleeing, nothing more urgent (the same checks as `cond.shot_clear`, without the weapon). `act.cast_ability` already checks each spell's own range, cost and use-when. Share the common checks rather than copying them.
- Pyrecaster's cast row uses it. Its `act.shoot` row keeps `cond.shot_clear`.
- Tests: sling, staff and empty hand at 2, 4, 5, 6 and 7 tiles, with the spell ready and recovering. Compare the chosen request with the baseline's to show behavior is unchanged.
- Checks: T0 identity on 20 seeds (no Pyrecaster in those presets, so identical), plus a short run with Pyrecaster showing the same actions. Peer review: Low.

## Log
- 2026-12-22: Filed at Nate's request. ETH-359's Log and PR say Pyrecaster skips these targets; that is true only of its own rows, since the baseline casts instead.
- 2026-12-22: Started in M5.6 Wave 8 (with ETH-370 and ETH-363) on `eth-371-pyrecaster-cast-credit`, from `m56-wave-8`. Claude (Sonnet builder, Opus orchestrator). Nate authorized merging this wave's item PRs into the wave branch; the PR to `main` waits for Nate.
- 2026-12-22: Done in PR [#333](https://github.com/nk3668/ethuathia/pull/333) into `m56-wave-8`. New condition `cond.cast_clear`. Self-review of the published diff found no issues. 4,033 tests, typecheck, lint and content validation pass. Identity, 20 seeds each: Old Delve solo and progressed party of four identical; the Underfold preset has no Mistcaller and was not run. In a throwaway probe of 5,760 states the credit differed in 1,824 and the action in none. M4 classes page and artifact updated. Peer review: Low; Nate authorized merging this wave's item PRs into the wave branch.
