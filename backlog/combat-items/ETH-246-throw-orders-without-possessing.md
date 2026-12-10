---
id: ETH-246
title: Throw items from an adventurer's pack without possessing them
type: feature
status: done
priority: P3
milestone: M5.1
epic: combat-items
size: S
depends_on: [ETH-244]
created: 2026-12-09
updated: 2026-12-10
---

## Summary
Extend the gear and Use orders (ETH-215, ETH-244) to Throw: the player orders an adventurer to throw a flask or other thrown item from their pack on their next turn, without possessing them.

## Why
Nate (2026-12-09, ETH-244 spec) kept Throw out of ETH-244 as a follow-up. Use orders cover only self-effect items; thrown items need a target.

## Acceptance criteria
- [x] A throw order on the `orderGear` path. Spec decision: aimed at the nearest visible enemy, or a target the player picks on the map.
- [x] Validated like a possessed Throw, carried out as the next action, refused or dropped with a reason when no target is in range.
- [x] Secrecy: throwing an unidentified item reveals only what a possessed throw would (`docs/ARCHITECTURE.md` Â§11.6).
- [x] Log line and trace text name the order; Codex and tooltip text.
- [x] Fixed-seed sim tests on a hand-built map. T0: with no orders given, outcomes match main.

## Log
- 2026-12-09: Created as ETH-244's follow-up for Throw, on Nate's answer in the ETH-244 spec.
- 2026-12-10: Spec and questions written (phase 1, no code); waiting for Nate's answers. Status stays idea.
- 2026-12-10: Nate answered Q1 (both), Q2 (fall back to nearest), Q3 (hold), Q4 (stash too); folded into the Spec, status ready. Build after ETH-245 merges.
- 2026-12-10: Started (in-progress). The stash cannot hold flasks (`isHandable`), so Nate chose (b): pack-only now, the stash source deferred to ETH-247.
- 2026-12-10: Built pack-only (new `src/sim/ai/throwOrder.ts`; `orderGear` order 'throw' with optional `target`; held orders; `throwOrderRedirected` event; STATE_VERSION 58 with a no-op 57 -> 58 step; party-card Throw and Throw at nearest; Codex line). `npm run check` green (259 files, 3105 tests, 25 new). T0: `npm run sim -- --seeds 20` with no orders against base 924f2be is identical, hash column included (STATE_VERSION put back to 57 for the run). Stash source deferred to ETH-247.

## Spec

### Summary of the design
A throw order is a fourth order kind on ETH-215's path (`orderGear` gets `'throw'`, `GearOrder` gets `{ kind: 'throw' }`): one command, one pending-order slot per adventurer (a new order replaces the old one), one `takeGearOrder` branch. Nothing changes unless a throw order is given, so with no orders outcomes are identical (T0).

### Command shape
```
{ type: 'orderGear', actor, order: 'throw', index: number, target?: EntityId }
```
`GearOrder` gains `{ kind: 'throw'; fingerprint: string; index: number; target?: EntityId }`. The fingerprint is `instanceFingerprint(item, false)` (stack size ignored, as use orders), so a shifted pack or a smaller stack still finds the item; it is never in an event or snapshot. `KNOWN_FIELDS` gains `target`. Without `target` the order means "the nearest visible enemy, chosen on the turn". With `target` it means that enemy, which the player picked on the map. `cancel` already clears it; `keep` / `release` do not apply (the item is consumed).

### Targeting
- **Nearest** (no target): on the turn, the hostile actor that the thrower `canSee` within `THROW_RANGE`, nearest by `distance`, ties broken by lowest entity id (deterministic, no RNG). Sight is the adventurer's own, never the player's overview, so an unseen monster is never chosen or hinted at.
- **Picked**: the player picks an enemy on the map. The map pick is cheap: `TargetingState` is already keyed by an actor id and a `throw` source, `evaluateCursor` already judges range and sight and builds `{ id: 'throw', index, target }`, and `confirmTargeting` only differs in what it sends. For a non-possessed actor it sends `orderGear { order: 'throw', index, target }` instead of `playerAction`, and the preview, area and warning code is reused as is. The one gap is that the picker is opened from the possessed adventurer today (`triggerThrow` reads `possessedMemberView`); it takes the member id as a parameter.
- **On the turn** (target dead, out of sight or out of range): a picked target that is no longer valid falls back to the nearest visible enemy, and says so in the trace ("Your order: throw the Thunderpod at X; X is out of sight, throwing at Y instead"). A picked order whose target is gone falls back to the nearest visible enemy (Nate, Q2); if no enemy is visible within `THROW_RANGE` at all, it is dropped (`gearOrderDropped`, "no enemy in sight to throw at"), no turn is spent, and the engine decides as usual. (A picked order is only accepted while its target is visible, so it never needs to hold.)
- The throw takes the next turn, even mid-fight (Nate's ETH-215 Q3). It survives a stun and a pause like the other orders.

### Validation and refusals
One source of truth: the `throw` action's own `validate`, through `validateAction` with `{ id: 'throw', index, target, order: true }`. At order time:
- `index` is a whole number; the item exists; it is a thrown item ("X can't be thrown"). Throwability is already public (`ItemView.throwable`), so this leaks nothing.
- A picked `target` must be a hostile the thrower can see within `THROW_RANGE` right now (the existing texts "There is no enemy to throw at there" / "That enemy is out of sight or range").
- Nearest mode is **held** when no enemy is in sight at order time (Nate, Q3): the order is accepted, not refused. See "The hold" below.
- The existing `orderGear` checks: dead, not in the party, possessed ("give the command yourself").

A bad request is `commandRejected` and changes nothing. `throw` gets an optional `order?: true` in its parse, for the trace only, and a raw `playerAction` carrying it stays refused (the check in `coreCommands.ts`).

### The hold (Nate, Q3)
- A nearest-mode order given with no enemy in sight is accepted and **held** on the `AiPart` (`order` stays set). While held, the adventurer keeps acting normally: habits, role, tactics and the baseline all decide as usual, because `takeGearOrder` returns `null` without clearing the order or spending a turn.
- The order fires on the first of the adventurer's turns where a hostile is visible to them within `THROW_RANGE` (the nearest rule above, deterministic). It then throws as that turn's action, with the trace "Your order: throw the Thunderpod at the Gnoll (first enemy in sight)".
- A held order is always nearest-mode: a map pick needs a visible enemy, so it can never be held.
- The party card shows a pending line "Ordered: will throw the Thunderpod at the first enemy in sight" with Cancel. Giving it logs "You order Bram to throw the Thunderpod at the first enemy in sight." (The text reads "the nearest enemy" when one is already visible.)
- What clears it: Cancel; another gear, use or throw order (replaces it, as today); the item no longer being in its source (pack or stash) when checked, which drops it with a reason ("the item is no longer in the pack" or "in the stash"), checked every turn of that adventurer, so a lost, given-away or used-up flask drops it at once with no turn spent; the adventurer dying; the run ending. It **persists** across floor changes (stairs, the return trip). It also persists while the adventurer is possessed: existing orders do the same (`orderGear` is refused while possessed, but `possess` does not clear a pending order, and the order is simply not read while the player controls them), so it can fire after release. A stun or a pause does not clear it.
- The check is cheap: it runs only when an order is pending, once per turn of that adventurer.
- No expiry in this item (see the note under Questions).

### Habits and the order logic
- An order runs regardless of habits and roles (*Avoids combat*, a Scout, and so on): it is read before any rule (`takeGearOrder` runs first). No habit code changes and no habit state is reset.
- One slot: a throw order replaces an equip, unequip or use order and the reverse (`replaced: true` on the event). A pending ETH-216 give is its own slot and runs after the order, as today.
- It does not move the adventurer: out of range or out of sight on the turn means fallback or drop, never a step toward the enemy.

### Secrecy (ETH-142, `docs/ARCHITECTURE.md` Â§11.6)
- Throwing reveals only what a possessed throw reveals: the `thrown` event and `runEffects` path are unchanged, so an unidentified flask is identified (or not) exactly as in a possessed throw. Order-time reasons reuse `throw`'s own `validate` texts and nothing beyond `ItemView.throwable`; a test mutates the hidden fields of the ordered item and checks refusals, events and pre-throw decisions are the same.
- `gearOrdered` carries `item` only when the type is known (`itemFields`), the appearance name otherwise. The target is named only as the player sees it (`namesOf`), and only an enemy the thrower can see is ever chosen, so no hidden monster identity is exposed. The stored `target` id is sim state only, never in a snapshot.
- Add the throw order to the non-spoiling sweep in `test/ui/logText.test.ts` and to the hidden-field indistinguishability check.

### Party stash (ETH-245; Nate, Q4): DEFERRED to ETH-247
Nate chose (b) on 2026-12-10: the stash cannot hold flasks (`isHandable` is gear and potions only), so this item ships pack-only, with no `source` or `from` field, and the item leaving the pack is the only "item gone" clear. The design below is kept for ETH-247 and is not built here.

Throws may take a flask from the party stash. This item is built after ETH-245 merges and may use its stash code. The order gets a source, shaped like ETH-245's use-order source `{ stash, index }`: the throw `GearOrder` becomes `{ kind: 'throw'; source: 'pack' | 'stash'; fingerprint: string; index: number; target?: EntityId }` and the command gets `from?: 'stash'` (default pack; `index` is then the stash index). `takeGearOrder` looks the flask up by fingerprint in the adventurer's pack, or in `RunState.stash` for `stash`. The stash needs the town node that owns it (ETH-245); without it, `from: 'stash'` is refused ("the party has no stash"). On the turn the throw takes the flask straight from the stash in the same 100-energy action (no extra transfer turn, as `useFromStash` does for a quaff): the `throw` action gains a stash source, validated through `validateAction`, and the `thrown` event is unchanged. Stash reads use known information only, like pack reads. A stash that has lost the item (another adventurer took it, a wipe) drops the order with "the item is no longer in the stash".

### Save / STATE_VERSION
`AiPart.order` is optional; its union grows a kind (additive), so old saves load unchanged. By repo convention it still bumps `STATE_VERSION` with a no-op inline step in `serialize.ts`: ETH-245 takes 57, so at rebase time take whatever is next on `m51-wave-1` (58 if nothing else lands), and renumber if the order changes.

### UI (`src/ui/shell/PartyPack.tsx`, `src/ui/input/actions.ts`, `src/ui/input/targetEval.ts`)
- The Throw button shows for every living member's thrown items (pack and stash), not only the possessed. Possessed: unchanged (`triggerThrow(i)`, the `T` key). Not possessed: opens the same map picker for that member in order mode. A click on an enemy sends the picked order; the existing targeting keys confirm and cancel it (`Enter` / the hotkey, `Esc`). Tooltip: "Order Bram to throw one Thunderpod at an enemy up to 8 tiles away on their next turn. Spends the turn. Click an enemy on the map to pick it."
- **Nearest** is a second button ("Throw at nearest") that sends the order without `target`; never disabled for lack of an enemy (the order holds); its tooltip says "Holds until an enemy is in sight" when none is visible to that adventurer.
- The picker header names the orderer ("Ordering Bram: throw Thunderpod") so it is not confused with a possessed throw.
- The pending order shows on the existing "Ordered: ..." line with Cancel (`InventoryView.order` text: "throw the Thunderpod at the nearest enemy" / "at the Gnoll"). Disabled reasons come from the view or the order-time reason.
- No new global key: `T` stays possessed-only, so the keymap and its help text do not change.

### Log, trace, Codex, tooltips
- Log: `gearOrdered` with `order: 'throw'`: "You order Bram to throw the Thunderpod at the Gnoll on their next turn." (or "...at the nearest enemy..."; "...instead of the earlier order."). Then the normal `thrown` line. Fallback: "Bram throws at Y instead: X is out of sight." Drop: the standard `gearOrderDropped` line "Bram drops your gear order: no enemy in sight to throw at."
- Trace and party-card intent: "Your order: throw the Thunderpod at the Gnoll" (the `player` rule source), as the other orders.
- Codex: still no mechanic-page kind. The "Gear orders" field on flask item entries gains a line: "You can order an adventurer to throw this at the nearest enemy or one you pick, without possessing them." Probe in `test/ui/codex.test.tsx` as for ETH-244.

### Interaction with other items
- ETH-215 / ETH-244 / ETH-216 share `GearOrder`, `orderGear`, `takeGearOrder`, `gearOrdered` and the pending line. This item keeps to one union member, one `ORDERS` entry, one `takeGearOrder` branch and a small UI conditional.
- ETH-245: see above; no dependency.
- ETH-206 (possessed targeting): reused, with the picker parameterised on the actor.
- Guards (`docs/ARCHITECTURE.md` Â§11.6): extend the contract and property guards for the new order kind and the stored `target` (never serialised into events or snapshots).

### Test plan (`test/sim/throwOrder.test.ts`, plus additions to `test/ui/gearOrderPack.test.tsx` and `test/ui/logText.test.ts`)
Fixed seed, hand-built map, a party of two and a few hostiles at set distances:
1. A nearest-mode order on a non-possessed adventurer throws on their next turn at the nearest visible enemy (equal distances: lowest id), costs 100 energy, emits `thrown`, consumes one from a stack; `ruleFired` has the `player` source.
2. A picked order throws at that enemy even when another is nearer.
2b. Held (Q3): no enemy in sight at order time is accepted; the adventurer acts normally (habits, baseline) for several turns, then throws on the first turn an enemy is visible within range; a held order persists across stairs, a stun and possession and release; the item leaving the pack drops it with no turn spent; Cancel and replacement work; it survives a save/load round trip.
2c. Stash source (after ETH-245): a throw order from the stash takes the flask from the stash on the turn; refused without the stash node; dropped if the stash lost the item.
3. Target gone on the turn (dead, out of sight, out of range): falls back to the nearest and says so (per the answer to Question 2); with none, `gearOrderDropped` and no turn spent.
4. Runs regardless of habits (*Avoids combat*, Scout role) while without the order the AI would not throw.
5. Refusals at order time (nothing changes, `commandRejected`): bad index, non-thrown item, picked target friendly / dead / unseen / out of range, dead, absent, possessed, a stash source without the stash. (No enemy in sight is not a refusal: it holds.)
6. Replace and cancel: throw vs equip / use replace each other; `cancel` clears it.
7. Paused: stored, carried out only when a step runs; survives a stun and a save/load round trip (the new version step).
8. Secrecy: refusal text, events and pre-throw decisions are the same across hidden-field mutations of the ordered item; a monster the thrower cannot see is never chosen or revealed; non-spoiling log sweep.
9. T0: no orders, `npm run sim -- --seeds 20` matches the base commit (STATE_VERSION put back for the hash column, as in ETH-215 / ETH-244).
10. UI: Throw shows for a non-possessed member and opens the picker in order mode; confirming sends `orderGear` with `target`; "nearest" sends it without; disabled reason when no enemy is in sight; pending line and Cancel; the possessed path is unchanged.

## Questions
Answered by Nate, 2026-12-10 (the original recommendation was (a) for each of Q1 to Q4):
1. **Nearest enemy, a map pick, or both?** Nate, 2026-12-10: (a) both: a "Throw at nearest" button and a map pick.
2. **When a picked target is gone or out of sight by the turn:** Nate, 2026-12-10: (a) fall back to the nearest visible enemy and say so in the log and trace; drop only if none is left.
3. **Ordering with no enemy in sight:** Nate, 2026-12-10: (b) hold the order and throw when an enemy comes into sight (specced under "The hold").
4. **Throws from the party stash (ETH-245)?** Nate, 2026-12-10: (b) yes, but deferred to ETH-247 (the stash can't hold flasks yet); the order takes a flask from the stash, built after ETH-245 merges, with a `{ stash, index }`-style source.

Minor, the spec picks a default so building can start: a held order has no expiry, so it can wait many floors; and it persists through possession (as the existing orders do) rather than clearing.
