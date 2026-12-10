---
id: ETH-246
title: Throw items from an adventurer's pack without possessing them
type: feature
status: idea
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
- [ ] A throw order on the `orderGear` path. Spec decision: aimed at the nearest visible enemy, or a target the player picks on the map.
- [ ] Validated like a possessed Throw, carried out as the next action, refused or dropped with a reason when no target is in range.
- [ ] Secrecy: throwing an unidentified item reveals only what a possessed throw would (`docs/ARCHITECTURE.md` §11.6).
- [ ] Log line and trace text name the order; Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map. T0: with no orders given, outcomes match main.

## Log
- 2026-12-09: Created as ETH-244's follow-up for Throw, on Nate's answer in the ETH-244 spec.
- 2026-12-10: Spec and questions written (phase 1, no code); waiting for Nate's answers. Status stays idea.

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
- **On the turn** (target dead, out of sight or out of range): a picked target that is no longer valid falls back to the nearest visible enemy, and says so in the trace ("Your order: throw the Thunderpod at X; X is out of sight, throwing at Y instead"). With no enemy valid at all the order is dropped (`gearOrderDropped`, "no enemy in sight to throw at"), no turn is spent, and the engine decides as usual. See Question 2.
- The throw takes the next turn, even mid-fight (Nate's ETH-215 Q3). It survives a stun and a pause like the other orders.

### Validation and refusals
One source of truth: the `throw` action's own `validate`, through `validateAction` with `{ id: 'throw', index, target, order: true }`. At order time:
- `index` is a whole number; the item exists; it is a thrown item ("X can't be thrown"). Throwability is already public (`ItemView.throwable`), so this leaks nothing.
- A picked `target` must be a hostile the thrower can see within `THROW_RANGE` right now (the existing texts "There is no enemy to throw at there" / "That enemy is out of sight or range").
- Nearest mode needs at least one such enemy at order time ("No enemy in sight to throw at"), so a refusal is immediate and the pack tooltip can say so. (Alternative: accept and hold; Question 3.)
- The existing `orderGear` checks: dead, not in the party, possessed ("give the command yourself").

A bad request is `commandRejected` and changes nothing. `throw` gets an optional `order?: true` in its parse, for the trace only, and a raw `playerAction` carrying it stays refused (the check in `coreCommands.ts`).

### Habits and the order logic
- An order runs regardless of habits and roles (*Avoids combat*, a Scout, and so on): it is read before any rule (`takeGearOrder` runs first). No habit code changes and no habit state is reset.
- One slot: a throw order replaces an equip, unequip or use order and the reverse (`replaced: true` on the event). A pending ETH-216 give is its own slot and runs after the order, as today.
- It does not move the adventurer: out of range or out of sight on the turn means fallback or drop, never a step toward the enemy.

### Secrecy (ETH-142, `docs/ARCHITECTURE.md` §11.6)
- Throwing reveals only what a possessed throw reveals: the `thrown` event and `runEffects` path are unchanged, so an unidentified flask is identified (or not) exactly as in a possessed throw. Order-time reasons reuse `throw`'s own `validate` texts and nothing beyond `ItemView.throwable`; a test mutates the hidden fields of the ordered item and checks refusals, events and pre-throw decisions are the same.
- `gearOrdered` carries `item` only when the type is known (`itemFields`), the appearance name otherwise. The target is named only as the player sees it (`namesOf`), and only an enemy the thrower can see is ever chosen, so no hidden monster identity is exposed. The stored `target` id is sim state only, never in a snapshot.
- Add the throw order to the non-spoiling sweep in `test/ui/logText.test.ts` and to the hidden-field indistinguishability check.

### Party stash (ETH-245, built in parallel)
Throws from the stash are not allowed. The stash is a shared store, not something an adventurer holds mid-floor; `takeGearOrder` finds items only in the adventurer's own pack. The player moves a flask to a pack (an ETH-216 / ETH-245 transfer) and then orders the throw. A throw order must not depend on ETH-245 code. If Nate wants stash throws later, the order shape only needs a source field. See Question 4.

### Save / STATE_VERSION
`AiPart.order` is optional; its union grows a kind (additive), so old saves load unchanged. By repo convention it still bumps `STATE_VERSION` with a no-op inline step in `serialize.ts`: ETH-245 takes 57, so at rebase time take whatever is next on `m51-wave-1` (58 if nothing else lands), and renumber if the order changes.

### UI (`src/ui/shell/PartyPack.tsx`, `src/ui/input/actions.ts`, `src/ui/input/targetEval.ts`)
- The Throw button shows for every living member's thrown items, not only the possessed. Possessed: unchanged (`triggerThrow(i)`, the `T` key). Not possessed: opens the same map picker for that member in order mode. A click on an enemy sends the picked order; the existing targeting keys confirm and cancel it (`Enter` / the hotkey, `Esc`). Tooltip: "Order Bram to throw one Thunderpod at an enemy up to 8 tiles away on their next turn. Spends the turn. Click an enemy on the map to pick it."
- **Nearest** is a second button ("Throw at nearest") that sends the order without `target`; disabled with "No enemy in sight" when none is visible to that adventurer (from the view's sight, as `shootInfo` does).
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
- Guards (`docs/ARCHITECTURE.md` §11.6): extend the contract and property guards for the new order kind and the stored `target` (never serialised into events or snapshots).

### Test plan (`test/sim/throwOrder.test.ts`, plus additions to `test/ui/gearOrderPack.test.tsx` and `test/ui/logText.test.ts`)
Fixed seed, hand-built map, a party of two and a few hostiles at set distances:
1. A nearest-mode order on a non-possessed adventurer throws on their next turn at the nearest visible enemy (equal distances: lowest id), costs 100 energy, emits `thrown`, consumes one from a stack; `ruleFired` has the `player` source.
2. A picked order throws at that enemy even when another is nearer.
3. Target gone on the turn (dead, out of sight, out of range): falls back to the nearest and says so (per the answer to Question 2); with none, `gearOrderDropped` and no turn spent.
4. Runs regardless of habits (*Avoids combat*, Scout role) while without the order the AI would not throw.
5. Refusals at order time (nothing changes, `commandRejected`): bad index, non-thrown item, picked target friendly / dead / unseen / out of range, no enemy in sight (nearest), dead, absent, possessed.
6. Replace and cancel: throw vs equip / use replace each other; `cancel` clears it.
7. Paused: stored, carried out only when a step runs; survives a stun and a save/load round trip (the new version step).
8. Secrecy: refusal text, events and pre-throw decisions are the same across hidden-field mutations of the ordered item; a monster the thrower cannot see is never chosen or revealed; non-spoiling log sweep.
9. T0: no orders, `npm run sim -- --seeds 20` matches the base commit (STATE_VERSION put back for the hash column, as in ETH-215 / ETH-244).
10. UI: Throw shows for a non-possessed member and opens the picker in order mode; confirming sends `orderGear` with `target`; "nearest" sends it without; disabled reason when no enemy is in sight; pending line and Cancel; the possessed path is unchanged.

## Questions
1. **Nearest enemy, a map pick, or both?** (a) Both: a "Throw at nearest" button and a map pick (the picker exists; the extra cost is passing the actor through and one `target` field). (b) Nearest only for now; the map pick as a follow-up. (c) Map pick only. **Recommend (a)**: the acceptance criteria name both, the pick reuses ETH-206's targeting, and nearest is the quick one-click case.
2. **When a picked target is gone or out of sight by the turn:** (a) Fall back to the nearest visible enemy and say so in the log and trace; drop only if none is left. (b) Drop the order with a reason and spend no turn. **Recommend (a)**: a flask spent on a live enemy is nearly always what the player wanted, and the fallback is named in the log; (b) is safer if you want it to do exactly what you picked or nothing.
3. **Ordering with no enemy in sight:** (a) Refuse at order time ("No enemy in sight to throw at"); the button is disabled with the same reason. (b) Accept and hold the order until an enemy comes into sight, then throw. **Recommend (a)**: it matches use and gear orders (act on the next turn or drop), and a held order that fires many turns later is surprising and hard to cancel.
4. **Throws from the party stash (ETH-245)?** (a) No: only the adventurer's own pack; move the flask to a pack first. (b) Yes, the order takes a flask from the stash on the turn. **Recommend (a)**: the stash is not on the adventurer in a fight, and (b) adds a source field and a dependency on ETH-245 for little gain.
