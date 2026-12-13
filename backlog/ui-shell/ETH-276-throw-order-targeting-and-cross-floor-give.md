---
id: ETH-276
title: "Keep non-possessed Throw Order targeting open and fix cross-floor At next stairs Give"
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4.1
epic: ui-shell
size: S
depends_on: [ETH-206, ETH-216, ETH-246]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Prevent useKeymap from closing non-possessed Throw Order pickers on simStore updates, and enable At next stairs gives across floors.

## Why
Two UI order controls block legal M5.1 non-possessed actions: (1) `useKeymap`'s `useSimStore.subscribe` watcher (`src/ui/input/useKeymap.ts:372`) cancels `ui.targeting` whenever `pId !== ui.targeting.actor`, immediately closing non-possessed `Throw` order targeting on the next sim tick/snapshot/event while `Shift+1`–`Shift+9` misfire `triggerCastSlot`; and (2) `GiveControls.tsx:18` rejects `ally.distance === null` (`"is on another floor"`) before checking `adjacentOnly`, disabling `"At next stairs"` (`queueGive`) even though `queueGive` and `runFloorSwap` support cross-floor transfers.

## Acceptance criteria
- [ ] Keep non-possessed `throw` order targeting open across `useSimStore` updates unless the run ends or the ordering adventurer dies, changes floor, or becomes possessed; ignore `Shift+digit` cast-slot switching while an order picker is active.
- [ ] Gate the `ally.distance === null` check in `GiveControls` `refusal()` on `adjacentOnly` so `"At next stairs"` works for allies on other floors.
- [ ] Add UI tests covering unpaused `triggerThrowOrder` targeting persistence and cross-floor `GiveControls`.

## Notes
Source: PR #188 (`ETH-206`) and PR #231 (`ETH-216`, `ETH-246`), findings `S4-01` and `S9-04`.
- Files: `src/ui/input/useKeymap.ts:273-286, 358-383`, `src/ui/input/actions.ts:31-42`, `src/ui/shell/PartyPack.tsx:280-286`, `src/ui/shell/GiveControls.tsx:15-22, 36-37, 58-63`, `src/sim/ai/giveOrder.ts:57-76, 105-119`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Codex claimed ETH-276 for M5.4.1 Wave 4 (ETH-278 and ETH-276) on m541 at 3d3bd92, branch m541-eth-276 in .claude/worktrees/m541-eth-276. Nate requested parallel work with Gemini's Wave 3 and approved GPT-6.2 Sol for both specs. Awaiting spec approval before implementation.
