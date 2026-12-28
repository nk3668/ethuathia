---
id: ETH-451
title: Polish save decode ID reservation, import timestamp, file-read errors and keepOriginal
type: bug
status: idea
priority: P3
milestone: later
epic: saves-platform
size: S
depends_on: [ETH-309]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Close four save-handling edge cases from ETH-309: reserve historical IDs when `adventurers` is missing alone, reset `lastSavedAt` on import, catch `readTextFile` rejections, and avoid double `keepOriginal()` calls.

## Why
1. `decodeSave` (`src/meta/save.ts:100-116`) returns early when `decoded.ok` is `true`, skipping `keepIdsUnused` when `adventurers` is missing from an otherwise healthy save (reproduced: `nextId: 1` collides with `adv.2` in `history.recent`), contradicting `docs/ARCHITECTURE.md`.
2. `profileStore.importSave()` (`src/ui/stores/profileStore.ts:417`) omits `lastSavedAt: null` (unlike `recoverSave` and `hardReset`), displaying the previous town's `"Last saved …"` timestamp when an import is slow or fails to write.
3. `onFile` in `SaveRecoveryDialog.tsx:119-123` and `SaveOptions.tsx:144-148` does not catch `readTextFile(file)` rejections or guard `file.size > MAX_SAVE_LENGTH`, producing unhandled promise rejections with zero player feedback.
4. UI callers (`SaveRecoveryDialog.tsx`, `StartOverDialog.tsx`, `SaveOptions.tsx`) pre-call `keepOriginal()` before the store action re-calls it, doubling I/O on `loseOldSave` and creating a narrow TOCTOU window where an active run is abandoned before a `"nothing was changed"` refusal.

## Acceptance criteria
- [ ] Run `keepIdsUnused` in `decodeSave` even when `decoded.ok` is `true` and `adventurers` was missing alone, matching `docs/ARCHITECTURE.md`.
- [ ] Reset `lastSavedAt: null` in `profileStore.importSave()`, matching `recoverSave` and `hardReset`.
- [ ] Catch `readTextFile(file)` rejections (and guard `file.size > MAX_SAVE_LENGTH`) in `SaveRecoveryDialog.tsx` and `SaveOptions.tsx`, surfacing a clear error message.
- [ ] Eliminate double `keepOriginal()` calls on `loseOldSave` and the TOCTOU run-abandon window between outer UI `keepOriginal()` and store re-checks.

## Notes
Add regression tests for each case in `test/meta/saveRecovery.test.ts` and `test/ui/saveRecovery.test.tsx`.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #398 / ETH-309).
