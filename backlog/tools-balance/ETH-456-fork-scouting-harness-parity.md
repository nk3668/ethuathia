---
id: ETH-456
title: Fix headless harness parity for --fork-scouting and --upgrades field_gazetteer
type: chore
status: idea
priority: P3
milestone: later
epic: tools-balance
size: S
depends_on: [ETH-417]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Add `--fork-scouting` to `tools/compareFlags.ts` compatibility guards and let `--upgrades upgrade.field_gazetteer` activate level-2 fork scouting in headless runs without requiring its prerequisite.

## Why
1. `tools/compare.ts:441` forwards `--fork-scouting` directly in `simArgv`, bypassing `forkFlags` / `unsupportedFlags` in `tools/compareFlags.ts:13-19` (reproduced: `unsupportedFlags('no-such-checkout', args)` returns `[]`), so comparing against a pre-ETH-417 ref crashes with a raw child-process exit error instead of `unsupportedMessage`.
2. `buildHeadlessProfile` allows passing Cartographer upgrades without prerequisites, but `upgradeStartConfig` (`src/meta/prepare/startPerks.ts:48`) checks `forkSigns === 0` first and silently yields `forkScouting: undefined` for `--upgrades upgrade.field_gazetteer` (reproduced).

## Acceptance criteria
- [ ] Route `--fork-scouting` through `tools/compareFlags.ts` (`forkFlags` / `unsupportedFlags`) so `--compare` against pre-ETH-417 refs fails cleanly with `unsupportedMessage`.
- [ ] Update `upgradeStartConfig` (`src/meta/prepare/startPerks.ts`) to set `forkScouting: 2` when `capacity(profile, 'forkGazetteer', 0) > 0` even if `forkSigns === 0`.
- [ ] Add unit tests in `test/tools/forks.test.ts` (or `test/meta/forkScouting.test.ts`).

## Notes
Live play is unaffected by the `forkGazetteer` guard because `purchase` enforces `requires: [UPGRADE_WAYMARK_RUBBINGS.id]`.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #412 / #413, ETH-417).
