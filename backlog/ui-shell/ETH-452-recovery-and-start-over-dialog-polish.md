---
id: ETH-452
title: Fix focus restoration, StartOverDialog retry title and unreachable SaveOptions copy
type: bug
status: idea
priority: P3
milestone: later
epic: ui-shell
size: S
depends_on: [ETH-309]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Restore keyboard focus reliably on save-dialog refusal/close transitions, avoid flashing `"Start over?"` during `StartOverDialog` retries, and clean up unreachable `status === 'failed'` copy in `SaveOptions`.

## Why
1. `SaveRecoveryDialog.tsx:63-65` and `StartOverDialog.tsx:45-47` omit `writing` from their focus-restoration effects, dropping focus to `document.body` after `writing` transitions `true -> false` back to the same step on a refusal, and `SaveRecoveryDialog` drops focus when `unwritten` closes after remounting `PrepareScreen`.
2. `StartOverDialog.tsx:77-79` sets `step = { at: 'writing' }` when retrying from `unwritten`, flashing the `"Start over?"` dialog title, and omits `role="alert"` on warning lines at `:118` and `:155`.
3. After `"Play without saving"` was removed, `SaveOptions.tsx:273-286` retains unreachable `status === 'failed'` branches with stale copy omitting `"load what can be read"`.

## Acceptance criteria
- [ ] Restore focus to the primary safe button when `writing` returns `true -> false` on refusal in `SaveRecoveryDialog.tsx` and `StartOverDialog.tsx`, and restore focus cleanly when `unwritten` closes after remounting `PrepareScreen`.
- [ ] Keep a retry title (not `"Start over?"`) while retrying from `StartOverDialog`'s `unwritten` step, and add `role="alert"` to warning lines at `:118` and `:155`.
- [ ] Remove or update unreachable/stale `status === 'failed'` copy in `SaveOptions.tsx:273-286`.

## Notes
Update `test/ui/saveRecovery.test.tsx`, `test/ui/startOver.test.tsx`, and `test/ui/saveExport.test.tsx` as needed.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #398 / ETH-309).
