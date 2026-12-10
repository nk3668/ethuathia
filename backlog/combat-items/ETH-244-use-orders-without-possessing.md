---
id: ETH-244
title: Use items from an adventurer's pack without possessing them
type: feature
status: done
priority: P2
milestone: M5.1
epic: combat-items
size: S
depends_on: [ETH-215]
created: 2026-12-09
updated: 2026-12-09
---

## Summary
Extend ETH-215's gear orders to Use: the player orders an adventurer to drink a potion or read a scroll from their pack on their next turn, without possessing them.

## Why
Nate (2026-12-09, ETH-215 spec) kept Use out of ETH-215 as a follow-up. Use is more tactical than equipping and overlaps habits such as *Quick to quaff* and *Sparing with potions*, so it needs its own look. ETH-215's `orderGear` command was built so another order kind can be added without changing its shape.

## Acceptance criteria
- [ ] A Use order on ETH-215's order path: validated like a possessed Use, carried out as the next action, refused with a reason in a tooltip and the log.
- [ ] Targeted items (a scroll or wand that needs a target) are either refused or get a target picker; decide in the spec.
- [ ] Secrecy: using an unidentified item reveals only what a possessed use would (`docs/ARCHITECTURE.md` §11.6).
- [ ] Log line and trace text name the order; Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map. T0: with no orders given, outcomes match main.

## Notes
- Check how it interacts with the habits that govern potion use: an order is the player's choice and runs regardless of them.

## Log
- 2026-12-09: Created as ETH-215's follow-up for Use, on Nate's answer in the ETH-215 spec.
- 2026-12-09: Moved to M5.1 (P2), Nate.
- 2026-12-09: Started (in-progress). Spec and questions written; waiting for the orchestrator's go-ahead.
- 2026-12-09: Done. Built, reviewed and rebased onto m51-wave-1 after ETH-216 (state version 56; ETH-216 owns 54 -> 55). PR opened.

## Spec

### Summary of the design
A Use order rides on ETH-215's order path: `orderGear` gets a sixth order, `'use'`, and `GearOrder` gets a third kind. One command, one pending-order slot per adventurer (a new order replaces the old one, as today), one decision-engine hook (`takeGearOrder`), one set of events. Nothing changes unless a use order is given, so with no orders outcomes are identical (T0).

### Command shape
```
{ type: 'orderGear', actor, order: 'use', index: number }
```
`GearOrder` gains `{ kind: 'use'; fingerprint: string; index: number }` (the `instanceFingerprint` of the pack stack, as `equip` does, so a pack that shifted still finds the same item; never in an event or snapshot). `KNOWN_FIELDS` is unchanged (`index` exists). `cancel` already clears any pending order. `keep` / `release` do not apply (a use leaves no mark: the item is consumed).

### Validation (order time, re-checked on the turn)
One source of truth: the `use` action's own `validate`, called through `validateAction` with `{ id: 'use', index, order: true }`. It gives: no such item, "X is thrown at an enemy, not used" (flasks), "X can't be used", and `knownUseBlockedReason` (e.g. a race that cannot drink healing potions, known only once the type is known). Plus the existing `orderGear` checks (dead, not in the party, possessed: "give the command yourself"). A bad request is refused with `commandRejected` and changes nothing; on the turn, a stale order (item gone, now blocked) is dropped with `gearOrderDropped` and no turn spent, and the engine decides as usual. `use` gains an optional `order?: true` flag in its parse, only so the request can be told apart in the trace; execution is unchanged.

### Running it
`takeGearOrder` gets a `use` branch: find the stack by fingerprint (at `index`, else wherever it sits), build `{ id: 'use', index, order: true }`, validate, trace as the player's rule with detail "Your order: use the Bubbling potion", return it. The `use` action then costs its normal 100 energy and runs the item's effects (identify on use, `used` event, `potionIneffective` for the no-healing-potions race). It takes the next turn, even mid-fight (same as Nate's ETH-215 Q3); the UI warns in the tooltip when an enemy is in sight. It survives a stun and a pause like the gear orders do.

### Targeted items
Today's `use` action has no target: it is for items whose effects land on the user. `isThrown` items (every effect is `to: 'other'`) are refused by `use` already and have their own `throw` action with an aimed target. So **a Use order has no targeting problem and needs no picker**: flasks are refused ("is thrown at an enemy, not used"), and the pack shows no Use button for them (`ItemView.usable` is already false). Throw orders (a target picker, or "at the nearest enemy") are a different feature and out of scope; Question 2.

### Habits interplay
An order is the player's choice and runs regardless of habits and the baseline's thresholds: Sparing with potions or HP at 100% do not stop it, and no habit code changes (Quick to quaff, Sparing and Curious only decide what the AI does when there is no order; the order is read before any rule). The order does not alter or reset a habit's state. No refusal for "would be wasted"; a tooltip hint instead (see UI).

### Secrecy (ETH-142, `docs/ARCHITECTURE.md` section 11.6)
Only what a possessed use reveals. An unidentified potion or scroll can be ordered by its appearance name; `use` runs `identifyItemFor(..., 'use')` as before, so the type is revealed on the turn it is used and not before. Order-time refusals use `knownUseBlockedReason`, which already blocks only on known types, so a refusal never leaks a hidden type. `gearOrdered` for a use carries `item` only when the instance's type is known (`itemFields`) and the display name otherwise; the tooltip's "wasted" hint uses known types only. Add the use order to the non-spoiling sweep in `test/ui/logText.test.ts` and to the hidden-field indistinguishability check (mutating hidden fields of the ordered unidentified item changes nothing visible before the use).

### Save / STATE_VERSION
`AiPart.order` is optional and exists; its union grows a kind. Old saves load unchanged (additive). By repo convention this still bumps: **STATE_VERSION 55 -> 56 with a no-op inline step in `serialize.ts`**, taken after ETH-216 (which takes 55). If ETH-216 does not bump, this takes the next free number.

### UI (`src/ui/shell/PartyPack.tsx`, `src/ui/input/actions.ts`)
- `Use` shows for every living member's usable items, not only possessed ones. Possessed: unchanged, `act({ id: 'use', index })`. Not possessed: sends `orderGear { order: 'use', index }`; tooltip "Order Bram to use one X on their next turn. Spends the turn." plus "An enemy is in sight: this spends a turn in a fight." when the shared `enemyNear` selector is true.
- Disabled reasons come from `ItemView.unusableReason` (already in the snapshot).
- Hint for a known-type healing item at full HP: "Bram is at full HP; this would be wasted" (known types only; not a refusal).
- The pending order shows on the existing "Ordered: ..." line with Cancel (`InventoryView.order` text gains "use the X").
- Throw stays possessed-only.

### Log, trace, Codex, tooltips
- Log: `gearOrdered` with `order: 'use'`: "You order Bram to use the Bubbling potion on their next turn." (or "...instead of the earlier order."). Then the normal `used` line and its consequences. The party card intent and AI trace read "Your order: use the Bubbling potion" (the `player` rule source). Refusal: the standard `commandRejected` line. Stale: "Bram drops your gear order: the item is no longer in the pack." (`gearOrderDropped`, text unchanged).
- Tooltips: the pack Use button and the pending line, as above.
- Codex: still no mechanic-page kind (ETH-215's decision). The "Gear orders" field on item entries (`src/ui/codex/renderers/item.tsx`) gains a line for potions, scrolls and food: "You can order an adventurer to use this on their next turn without possessing them."

### Interaction with other items
- ETH-215: shares `GearOrder`, `orderGear`, `takeGearOrder`, `gearOrdered` and the pending line. A use order and a gear order cannot be pending together (one slot, last wins).
- ETH-216 (give orders, in parallel): also adds an order kind in the same files. This item keeps to one new union member, one `ORDERS` entry, one `takeGearOrder` branch and a small UI conditional, so conflicts stay trivial.
- Habits (ETH-194): unchanged.

### Test plan (`test/sim/useOrder.test.ts`, plus additions to `test/ui/gearOrderPack.test.tsx` and `test/ui/logText.test.ts`)
Fixed seed, hand-built map, party of two:
1. A use order on a healing potion for a non-possessed adventurer runs on their next turn, spends 100 energy, emits `used`, heals, and consumes one from a stack; `ruleFired` has the `player` source.
2. Runs regardless of habits: with Sparing with potions at 100% HP (and at low HP with the baseline) the order still uses it; without the order the AI would not.
3. Refusals at order time (nothing changes, `commandRejected`): bad index, thrown flask, non-usable item, no-healing-potions race with a known healing potion, dead, absent, possessed. Stale on the turn: item dropped or used up meanwhile, `gearOrderDropped`, no turn spent.
4. A new order replaces the earlier one (equip then use, use then equip); `cancel` clears a use order.
5. Paused: stored, not carried out until a step runs; survives a stun and a save/load round trip (the 56 step).
6. Secrecy: an unidentified potion ordered by appearance reveals its type only when used; refusal text, events and pre-use decisions are the same across hidden-field mutations; the non-spoiling log sweep.
7. T0: no orders, `npm run sim -- --seeds 20` matches the base commit (STATE_VERSION put back for the hash column, as in ETH-215).
8. UI: Use appears for a non-possessed member and sends `orderGear`; the enemy-in-sight warning; disabled reason; the wasted-heal hint only for known types; pending line and Cancel; possessed path unchanged.

## Questions
1. **Same command or a sibling?** (a) Add `order: 'use'` to `orderGear` and a third `GearOrder` kind (one pending slot; an equip order and a use order replace each other). (b) A separate `orderUse` command with its own slot (an equip and a use can both be pending). **Recommend (a)**: ETH-215 was built for this, it is the smallest change beside ETH-216, and one slot reads simply ("Ordered: ..."). Cost: the player cannot queue an equip and a quaff together.
2. **Throw and thrown flasks.** (a) Out of scope: a Use order refuses flasks (they already fail `use`), Throw stays possessed-only; file a follow-up for "order a throw at the nearest or chosen enemy". (b) Include a throw order now, aimed at the nearest visible enemy. **Recommend (a)**: the acceptance criteria ask for Use, a throw needs a target and visibility rules, and `use` has no targeting problem so no picker is needed.
3. **Refuse a use order that would obviously be wasted (a known healing potion at full HP)?** (a) Never refuse; tooltip hint only. (b) Refuse with a reason. **Recommend (a)**: it is the player's choice, the sim never second-guesses, and a refusal risks leaking an unknown potion's type; the hint uses known types only.

## Decisions and as built (Nate, 2026-12-09)

Nate's answers: Q1 (a) one command and one pending slot, `order: 'use'` on `orderGear`; Q2 (a) Throw is out of scope (Nate files the throw-order follow-up as ETH-246); Q3 (a) never refuse a wasted use, a tooltip hint only. Built as specced, with these notes:

- **Sim:** `GearOrder` gained `{ kind: 'use', fingerprint, index }`; `orderGear` gained `'use'`; `takeGearOrder` has a `use` branch; `UseRequest` takes an optional `order?: true` (trace only; a raw `playerAction` carrying it is still refused). `InventoryView.order` reads "use the X" (appearance name while the type is unknown).
- **UI:** Use shows for every member with a usable item. A non-possessed member gets an `orderGear` order, with the enemy-in-sight warning and, for a known healing item at full HP, "X is at full HP, so this would be wasted" (never for an unknown type). Possessed members are unchanged. Throw stays possessed-only.
- **Log and Codex:** `gearOrdered` with `use` ("You order Bram to use the X on their next turn."); the trace is "Your order: use the X"; the item entry's "When used" hint explains the order (there is still no mechanic-page kind).
- **STATE_VERSION 54 -> 56** with two no-op steps in `serialize.ts`: 54 -> 55 is a placeholder for ETH-216, which owns that number; on rebase after ETH-216 merges, drop my placeholder line and keep 55 -> 56.
- **Tests:** `test/sim/useOrder.test.ts` (12 tests: next turn, regardless of habits' thresholds, pause/save/stun, replace and cancel, shifted pack and stale drop, refusals, race restriction, secrecy and hidden-field sameness) and a UI test in `test/ui/gearOrderPack.test.tsx`.

### Checks
- `npm run check`: typecheck, lint and 254 test files (3025 tests) pass.
- T0 (`npm run sim -- --seeds 20`) against base 680bffa: with `STATE_VERSION` put back to 54 the output is identical (only the wall-time line differs); at 56 only the state hash column differs, as in ETH-215.

### Review fixes (2026-12-09)
- A use order matches its stack ignoring the stack size (`instanceFingerprint(item, false)`; equip orders keep the exact match), so one used by an ally or another merged in before the turn does not drop it.
- The full-HP "would be wasted" hint moved to `src/ui/shell/packHints.ts` (a components file may not export helpers); tests cover a known healing item (shown), another item and an unknown type (never), and the pack tooltip.
- The non-spoiling sweep in `test/ui/logText.test.ts` now includes `gearOrdered` for every order kind with an unidentified item.
- `npm run check`: all pass; `test/tools/headless.test.ts` and `test/sim/soak.test.ts` failed once under full-suite load and pass alone.
