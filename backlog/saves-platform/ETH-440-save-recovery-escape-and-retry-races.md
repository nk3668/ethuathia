---
id: ETH-440
title: Block Escape during in-flight save recovery and guard unwritten retries
type: bug
status: done
priority: P1
milestone: M6.1
epic: saves-platform
size: S
depends_on: [ETH-309]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-30
---

## Summary
Prevent pressing `Escape` during an async `keepOriginal()` call from leaving `SaveRecoveryDialog` in a race with `StartOverDialog`, and disable/guard the `unwritten` retry flow so a dismissed retry cannot re-open the modal over active play.

## Why
In `src/ui/shell/SaveRecoveryDialog.tsx`, `replace()` awaits `keepOriginal()` with `working = true` before `onWriting(true)`. The `lose`, `load` and `import` steps pass `onCancel={() => go('choose')}` unconditionally (contrast `StartOverDialog.tsx:176`), and `step === 'choose'` leaves all buttons enabled and never renders `problem`. Pressing `Escape` during finite-latency storage lets **Start over** unmount the dialog while the in-flight `replace()` still resolves and overwrites the save, or silently hides a `STORED_CHANGED` refusal. Separately, the `unwritten` **Try again** button (`SaveRecoveryDialog.tsx:141-166`) shows no busy/disabled state and calls `onUnwritten(...)` after `await retrySave()` even after the player clicked **Continue without saving** or started over.

## Acceptance criteria
- [x] Gate `onCancel` on `working` for `step === 'lose'`, `'load'` and `'import'` in `SaveRecoveryDialog.tsx` (matching `StartOverDialog.tsx:176`), and disable `step === 'choose'` buttons while `working` is true.
- [x] On `step === 'unwritten'`, disable **Try again** and **Continue without saving** and show writing feedback while `retrySave()` is in flight.
- [x] Guard the post-`await` `onUnwritten(...)` callback against unmount or a superseded game so dismissing with **Continue without saving** cannot pop the modal back over active play or a new Start Over game.
- [x] Add regression tests in `test/ui/saveRecovery.test.tsx` covering `Escape` while `keepOriginal` is gated and dismissing `unwritten` while `retrySave` is gated and rejects.

## Notes
Distinct from [ETH-412](ETH-412-slow-or-failing-storage.md), which covers hanging/slow storage indicators and persistent save-failure warnings. This happens with normal finite-latency storage (e.g., IndexedDB `{ durability: 'strict' }`).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #398 / ETH-309).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Implemented on branch `eth-440-save-recovery-races` (worktree `.claude/worktrees/eth-440`, targeting `m61-swarm-a`, PR [#453](https://github.com/nk3668/ethuathia/pull/453)). Gated `onCancel` on `working` for `lose`/`load`/`import`, disabled `choose` buttons while `working`, disabled `unwritten` buttons with writing status during `retrySave()`, and guarded post-`await` `onUnwritten` (and `replace`) against unmount and superseded games via `saveGeneration()`. Added regression tests in `test/ui/saveRecovery.test.tsx`.
- 2026-12-29: **PR #453** (Medium, targeting `m61-swarm-a`, M6.1 Swarm A). Builder verification on `1e31236e3fdff0ef3c1ecff85195c427e70b7683`: `test/ui/saveRecovery.test.tsx` 45/45 passed; `npm run check` typecheck + lint PASS, vitest 473/482 + contention reruns (6/9 + 3/3 `--maxWorkers=1`) = 482/482 files, 6547/6547 tests; sim/T0 skipped (`src/sim/` untouched). Shepherd full diff review clean, no blockers. Manual browser UI check waived by Nate (2026-12-29). Merged to `m61-swarm-a`.
- 2026-12-29: Follow-up to the [#464 review](https://github.com/nk3668/ethuathia/pull/464#issuecomment-8189998309) in [#465](https://github.com/nk3668/ethuathia/pull/465) against `m61`. The recovery dialog discards late file reads after cancellation or another import and releases both retry buttons when a different game takes over. Codex verified `46d1acc4` in Edge and with `npm run check` (6,636 tests passed). Scope and evidence checked. Peer review of the follow-up is pending.
- 2026-12-30: Nate waived the review still owed on the follow-up fix ([#465](https://github.com/nk3668/ethuathia/pull/465)).
