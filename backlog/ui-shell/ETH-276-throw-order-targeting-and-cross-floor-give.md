---
id: ETH-276
title: "Keep non-possessed Throw Order targeting open and fix cross-floor At next stairs Give"
type: bug
status: done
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
- [x] Keep non-possessed `throw` order targeting open across `useSimStore` updates unless the run ends or the ordering adventurer dies, changes floor, or becomes possessed; ignore `Shift+digit` cast-slot switching while an order picker is active.
- [x] Gate the `ally.distance === null` check in `GiveControls` `refusal()` on `adjacentOnly` so `"At next stairs"` works for allies on other floors.
- [x] Add UI tests covering unpaused `triggerThrowOrder` targeting persistence and cross-floor `GiveControls`.

## Notes
Source: PR #188 (`ETH-206`) and PR #231 (`ETH-216`, `ETH-246`), findings `S4-01` and `S9-04`.
- Files: `src/ui/input/useKeymap.ts:273-286, 358-383`, `src/ui/input/actions.ts:31-42`, `src/ui/shell/PartyPack.tsx:280-286`, `src/ui/shell/GiveControls.tsx:15-22, 36-37, 58-63`, `src/sim/ai/giveOrder.ts:57-76, 105-119`.

## Approved spec

- **Throw Order.** Opening **Throw** from a living AI-controlled adventurer's pack lets the run continue while the player aims. Snapshot, event and speed updates preserve the picker and cursor. Close the picker when the run resets or ends, or when the thrower disappears, dies, leaves the opening floor or becomes possessed. Possessing a different adventurer alone leaves the order picker open. Cast, Shoot and possessed Throw keep their existing possession requirement. Use the existing throw source's `order` marker to distinguish the two paths in `useKeymap`.
- **Keys and confirmation.** Consume `Shift+1` through `Shift+9` while aiming an order. Keep Escape, Space and the existing targeting controls. Enter and map clicks evaluate the latest snapshot against the thrower's current position, sight and range. If the displayed map changes while the thrower stays put, confirmation requires the map to show the thrower's opening floor again. A valid pick sends one existing `orderGear` command.
- **At next stairs.** Allow a living ally on another floor to receive a queued Give if the selected quantity fits their current capacity. **Now** still requires an adjacent ally and explains when the ally is on another floor. Keep the existing quantity, carry and swap-cap rules. The queue is processed when a stairs arrival puts every living party member on the destination floor. The handover adds no turn cost and still checks item availability and recipient capacity at the swap.
- **Scope and verification.** Changes stay in targeting input and confirmation, Give controls and their UI tests. Existing sim commands, order execution and saves need no changes. Extend `test/ui/targeting.test.tsx` to open `triggerThrowOrder` at running speed, publish event and snapshot updates, verify blocked cast shortcuts with and without another possessed member, and cover confirmation, cancellation and possession transitions. Extend `test/ui/giveControls.test.tsx` to verify the cross-floor reason for **Now**, the exact queued recipient and quantity for **At next stairs**, and the capacity refusal. Run `npm run check`. The backlog's short sim comparison applies to simulation changes.

### Approved decision

During live aiming, AI actions can shift the selected flask's pack index. Options are (a) send the original index and let the sim validate the item currently there, (b) check the latest visible pack entry at confirmation, show a notice if the slot no longer matches the selected throwable and keep the picker open, or (c) look for the flask in another slot. **Nate chose (b)** because it prevents a visibly different flask from being ordered without guessing which stack the player meant or changing the command. Compare the public item definition and displayed name already captured by the picker. Ask the player to reopen **Throw** from the current pack if the check fails. The public pack view has no instance identifier, so visually identical entries remain equivalent for this check.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Codex claimed ETH-276 for M5.4.1 Wave 4 (ETH-278 and ETH-276) on m541 at 3d3bd92, branch m541-eth-276 in .claude/worktrees/m541-eth-276. Nate requested parallel work with Gemini's Wave 3 and approved GPT-6.2 Sol for both specs. Awaiting spec approval before implementation.
- 2026-12-13: Drafted the UI spec for review. Confirmed that cross-floor Gives already queue and run on the stairs arrival that reunites the living party. Proposed checking the selected flask's pack slot again at confirmation.
- 2026-12-13: Nate approved the Wave 4 spec with option B (recheck the selected slot at confirmation and warn on mismatch).
- 2026-12-13: Implemented option B and cross-floor stairs Gives in f23d61e. All 52 focused tests passed. After integrating Wave 3 at 80ea43f, npm run check passed 3,224 tests across 268 files. Checked live targeting with controlled snapshots in Edge on Vite. Aim survived Shift+3, the changed flask warning blocked confirmation, reopening sent one targeted order and only At next stairs allowed the cross-floor Give. No console errors. UI only, so no sim comparison. Extended 200-seed runs remain on hold. Opened [PR #247](https://github.com/nk3668/ethuathia/pull/247) against m541.
- 2026-12-13: Self-reviewed the published diff at 3fb9fc1 against m541 (a2ad405) and the approved spec and acceptance criteria. No actionable findings, comments or CI results. Awaiting independent review.
- 2026-12-13: Addressed the independent review of PR #247 at fdbc7f7. The P shortcut and card controls share togglePossession, which now preserves Throw orders when possessing or releasing a different adventurer and closes the picker when possessing the thrower. Centralized isThrowOrder and protected the cursor from other floors across keyboard, map and foe-strip input. Added P and off-floor cursor regressions. All 27 targeting tests passed and npm run check passed 3,225/3,225 across 268 files. Confirmed ally possess/release, thrower cancellation, off-floor keyboard and pointer input, flask replacement and cross-floor Give in Edge with controlled snapshots and no console errors. UI only. Ready for independent recheck.
- 2026-12-13: Nate approved merging [PR #247](https://github.com/nk3668/ethuathia/pull/247) into m541. Gemini flagged the possession toggle at fdbc7f7. The fix at 4905276 passed npm run check (3,225 tests) and browser verification. Nate authorized merge without waiting for another Gemini review. UI only, no sim comparison. This closes Wave 4 with ETH-278 (#246). Extended 200-seed runs remain on hold. Wave 5 (ETH-282 and ETH-275) is with Gemini.
- 2026-12-13: Integrated m541 at 444b8f4 with PR #246 and reran npm run check. Typecheck and lint passed, and all 3,226 tests passed across 268 files.
