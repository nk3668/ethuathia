---
id: ETH-215
title: Equip gear from an adventurer's pack without possessing them
type: feature
status: done
priority: P2
milestone: M5.1
epic: combat-items
size: M
depends_on: []
created: 2026-12-04
updated: 2026-12-09
---

## Summary
The player can equip, take off or swap gear from any adventurer's pack on their party card during a run, without possessing them. The adventurer carries out the order on their next turn, and the AI leaves the player's choice in place.

## Why
Today the pack on the selected party card (`src/ui/shell/PartyPack.tsx`) can be viewed at any time, but Equip, Take off and Use buttons appear only while the adventurer is possessed (ETH-066). The AI equips only clear upgrades, so tradeoff gear (mail's armor against evasion, an untrained weapon, ETH-211) or a known-cursed item can sit in a pack that the player can see but not use without taking over. Nate (2026-12-04): the player should be able to equip from a character's inventory without possessing them. This fits design principle 1: watching is optional, planning is the game (`CLAUDE.md` §1 and §5.2, where tactics also change mid-run without possession).

## Acceptance criteria
- [ ] The UI sends an equip or take-off order as a sim command; it never changes sim state directly (`CLAUDE.md` §9). The order is carried out as the adventurer's next action and spends that turn, like a possessed equip. It is refused with a reason (a cursed slot, a two-hander over a shield, a dead or absent adventurer), in a tooltip and the log.
- [ ] **The AI respects the choice:** auto-equip doesn't swap a player-equipped item back on its own. Spec question: until the end of the run, until the player clears it, or until a strictly better item appears?
- [ ] **Secrecy:** ordering an unidentified item on uses only known information and leaks nothing hidden (`docs/ARCHITECTURE.md` §11.6). Putting on a cursed item still locks the slot, and the log says so.
- [ ] Works paused and at every speed. A Range-pick weapon swap (ETH-208) and a training note (ETH-035) show in the item's tooltip before the player confirms.
- [ ] Log line and trace text name the order ("Bram puts on the Riveted mail (your order)"), with Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map: the order runs on the next turn, refusals, the AI keeps the choice, secrecy. T0: with no orders given, outcomes match main.

## Notes
- Open question: does Use (potions, scrolls) get the same treatment? Use is more tactical and overlaps with Habits like *Quick to quaff*. Recommend equip and take off first, Use as a follow-up.
- Open question: should an order wait until the adventurer is out of a fight, like the Range-pick swap's no-mid-fight-swap rule (ETH-208)? Recommend no: the player chose to spend the turn.
- Related: ETH-216 (shared inventory) would let the same panel move items between packs.

## Log
- 2026-12-04: Created on Nate's request.
- 2026-12-08: Moved to M5.1 (miscellaneous changes after M5), Nate in M5 planning.
- 2026-12-09: In progress on branch `eth-215-equip-from-pack` (M5.1 wave `m51-wave-1`). Spec and questions written; waiting for Nate before building.
- 2026-12-09: Nate answered the questions; built `orderGear`, the `chosen` mark with its Keep for the run checkbox, pack UI, log text and tests. `npm run check` and the T0 check pass. Waiting for review (no PR yet).
- 2026-12-09: Done; PR into `m51-wave-1`.

## Spec

### Summary of the design
A new sim command `orderGear` (core domain, `src/sim/ai/gearOrder.ts`, next to `possession.ts` and `tacticsCommand.ts`) stores one pending **gear order** on the adventurer's `AiPart`. The decision engine reads it first (decision order: possession, then gear order, then rules, then baseline), turns it into the normal `equip` or `unequip` action and runs it as that turn's action. Nothing else in the sim changes unless an order was given, so with no orders the outcomes are identical (T0).

The existing `playerAction` command is not reused: for a non-possessed adventurer a bad request is only caught on the turn (where it wastes the turn as a `wait`), it is dropped when the adventurer is stunned, and it cannot carry the "AI keeps this choice" marker.

### Command shape
```
{ type: 'orderGear', actor: EntityId, order: 'equip', index: number, slot?: EquipSlot }
{ type: 'orderGear', actor: EntityId, order: 'unequip', slot: EquipSlot }
{ type: 'orderGear', actor: EntityId, order: 'cancel' }    // drop a pending order
{ type: 'orderGear', actor: EntityId, order: 'release', item: 'worn' | 'stowed', slot / index }   // "Let the AI decide" (Q4)
```
`apply` runs at the start of the step, checks the order whole (rejects with `commandRejected` and the reason, changing nothing), then stores it on `AiPart.order` (`{ kind, def, index, slot? }`). A new order replaces a pending one (last wins; the log says so).

### Refusal reasons (at order time, and re-checked on the turn)
Validated by calling the existing `equip` / `unequip` action `validate` (one source of truth, so it matches a possessed equip): no such pack item, can't be worn, can't be worn there, the slot holds a cursed item, a two-hander over a cursed shield, a shield over a two-hander, nothing worn there, the item is cursed and cannot be removed. Extra reasons: the adventurer is dead or not in the party, the run is over, the adventurer is possessed ("use your own controls"; the possessed path is unchanged). All reasons come from known information only (see Secrecy). The UI computes the same reason from the snapshot (as `equipAction` does today) for the disabled button's tooltip, and a `commandRejected` is logged as "Your order for Bram was refused: ...".

### Running it as the next action
In `ruleDecide` (`src/sim/ai/engine.ts`), before the rules: if `actor.ai.order` is set, re-validate it against the current pack. If valid, return the `equip`/`unequip` request with the `player` rule source (so it costs a normal 100-energy turn like a possessed equip), and clear the order. If it no longer holds by then (item gone, slot cursed since), drop it without spending a turn, emit `gearOrderDropped` with the reason, and decide normally in the same call. Because the order lives on the AiPart and not in `actor.queued`, it survives a stun (`turnLost` drops only `queued`) and a pause. It waits for nothing (Q3).

Paused: the command is accepted while paused (sent like `setTactics`), the pack shows "Order pending", and the adventurer carries it out on its next turn once time runs. At every speed it is a normal turn. If the run ends first, it is moot.

### How the AI respects the choice
A sparse optional field on `ItemInstance`: `chosen?: 'worn' | 'stowed'` (a new `ItemPropertyKind`, `prop.chosen`, registered like `prop.kit`: never stacks, canonical-value guard in `test/sim/itemProperties.test.ts`).
- Equip order: the item put on gets `chosen: 'worn'`. Auto-equip (`bestUpgrade` / `evaluateUpgrade`, the Range-pick swap in `weaponChoice`, the overloaded baseline rule) treats a worn `chosen` item as pinned: its slot is not a target, so nothing replaces it, and the Range pick does not swap a pinned main hand. What was replaced goes into the pack with `chosen: 'stowed'`, so the AI does not put it straight back on.
- Take-off order: the item taken off gets `chosen: 'stowed'`; `bestUpgrade` skips `stowed` items.
- The flag is cleared when the player orders anything for that item or slot, uses "Let the AI decide" on it, or the item is dropped, sold or moved to another pack (ETH-216 reuses this), or the run ends.
- Without orders no item has the field, so `bestUpgrade` and everything else return exactly what they do now (T0).
- A `stowed` item can still be dropped by the AI's "lowest value when overloaded" rule; the trace says so (weight limits stay honest).

### Secrecy (ETH-142, ARCHITECTURE section 11.6)
- An order uses only what the player sees: the displayed name and known stats. An unidentified item can be ordered on (the player may want to gamble); it identifies its properties and reveals a curse exactly like a possessed equip (`identifyItemFor(..., 'equip')`), and a cursed item locks the slot with the existing log line.
- Refusal text uses `itemName(state, item, actor)` (the actor's view, so unidentified names stay generic). An unidentified cursed item is not refused before it is put on (the existing equip validate blocks only on a cursed item already worn); no tooltip says "may be cursed".
- `gearOrdered` / `gearOrderDropped` events carry names through `nameField` as `equipped` does. Added to the non-spoiling sweep in `test/ui/logText.test.ts` and the AI indistinguishability property test in `test/sim/enchantIdentify.test.ts` (mutate hidden fields of a pinned item; same decisions).
- The AI reads the pin from `chosen` only, never blessing or enchant.

### Save / STATE_VERSION
Two new optional fields (`AiPart.order`, `ItemInstance.chosen`), absent by default. Additive, so old saves load unchanged, but the repo convention bumps on a shape change: **STATE_VERSION 53 -> 54 with a no-op `migrate53to54`** (as `migrate50to51` did for `strata`). ETH-216 builds on this branch and must take 55 if it changes the shape. Snapshot additions are optional fields only (`ItemView.chosen`, `WornView.chosen`, a member's pending order).

### UI changes (`src/ui/shell/PartyPack.tsx`, `PartyColumn.module.css`, `src/ui/input/actions.ts`)
- `Pack` shows Equip and Take off for every living party member. A possessed adventurer keeps `act(...)` (instant); others send `orderGear` through a new helper. Their tooltips say "Order Bram to put on X on their next turn; the AI keeps it on."
- A pending order shows "Ordered: put on Riveted mail" in the pack with a Cancel button.
- Tooltip before confirming reuses `equipAction`'s texts (two-hander replaces shield, cursed refusals) and adds the ETH-208 Range-pick note ("this swaps against Bram's Keep away pick; the AI will keep what you chose") and the ETH-035 training line (already in the pack view). Only new sim data: `ItemView.rangePickNote`, computed from `weaponChoice`.
- A "(your pick)" text tag (not color alone) on pinned worn and stowed items, and a "Let the AI decide" button on them.
- Use and Throw stay possessed-only (Q2).

### Log, trace, Codex, tooltips
- Log: "You order Bram to put on the Riveted mail." on accept; then the `equipped` line, with the trace "Bram puts on the Riveted mail (your order)". Take off: "Bram takes off the Riveted mail (your order)". Refused: "Your order for Bram was refused: ...". Dropped on the turn: "Bram's order for the X no longer applies: why". New events `gearOrdered`, `gearOrderDropped` (describeEvent and highlight entries); `ruleFired` uses the `player` rule source with detail "Your order: ...", so the party card intent reads "Your order: put on Riveted mail".
- Codex: a "Gear orders" help entry (what an order is, that it spends a turn, that the AI keeps the choice, how to let it decide) and a line in the existing Equipment entry; `alwaysKnown` help, noted in `test/ui/codex.test.tsx`.

### Interaction with other items
- ETH-208: ordering a weapon of the other kind is allowed and the AI never swaps it back (pinned). The "no swap mid-fight" rule governs only the AI's own swaps.
- ETH-035: the training note shows in the tooltip; an untrained weapon can be ordered on, which is the point.
- ETH-216 (shared inventory) reuses `orderGear` and the clear-on-transfer rule.

### Test plan (`test/sim/gearOrder.test.ts`, `test/ui/partyPack.test.tsx`)
Fixed seed, hand-built map, party of two:
1. An equip order for a non-possessed adventurer runs on its next turn, spends 100 energy, emits `equipped` and a `ruleFired` with the `player` source; pack and worn gear are right.
2. Take off; replace (old item goes to the pack as `stowed`); two-hander replaces a shield; cursed slot, shield over two-hander, dead, absent, bad index, nothing worn: refused at order time (`commandRejected`, nothing changes) and dropped on the turn (`gearOrderDropped`, no turn spent).
3. An order while paused is stored and not carried out until a step runs.
4. The AI keeps the choice: a strictly better item does not replace a pinned one; a taken-off item is not re-equipped; the Range-pick swap does not undo it; releasing the pin lets auto-equip work again; the flag clears on drop and transfer.
5. Survives a stun and a save/load round trip (`migrate53to54`).
6. Secrecy: an unidentified cursed item ordered on locks the slot and logs it; refusal text, events and pinned decisions are identical across hidden-field mutations; non-spoiling log sweep.
7. `prop.chosen` canonical-value and no-stack invariants.
8. T0: no orders, `npm run sim -- --seeds 20` matches the base commit; a unit test that `bestUpgrade` is unchanged for items without the field.
9. UI: Equip and Take off appear for a non-possessed member and send `orderGear`; disabled reasons; pending line and Cancel; tooltip carries the Range-pick and training notes.

## Questions
1. **How long does the AI keep the player's choice?** (a) For the rest of the run, until the player changes it or clicks "Let the AI decide". (b) Until a strictly better item shows up. (c) Only until the item leaves the slot. **Recommend (a)**: it is a deliberate pick; with (b) the AI would undo a tradeoff choice (mail over evasion) the next time it found any upgrade. The pin is visible ("your pick") and one click releases it.
2. **Use (potions and scrolls): in this item or a follow-up?** (a) Follow-up: equip and take off only. (b) Add a Use order now. **Recommend (a)**: Use is tactical, overlaps Habits (*Quick to quaff*), and has no "AI keeps the choice" question; the command is built so Use can be added later without change.
3. **Does an order wait until the adventurer is out of a fight?** (a) No, it runs on the next turn. (b) Yes, wait until no enemy is in sight. (c) Run at once, but the tooltip warns "an enemy is in sight: this spends a turn in a fight". **Recommend (a) with the warning from (c)**: a held-back order is invisible mid-fight, and the Range-pick no-swap rule exists to stop the AI wasting turns, which does not apply to a deliberate player order.
4. **Is "Let the AI decide" (releasing a pin) part of this item?** (a) Yes, a button on pinned items. (b) No: a pin ends only when the player orders something else. **Recommend (a)**: otherwise a player who pinned a take-off has no way back except re-equipping, and the AI could keep an item out of use forever.

## Decisions and as built (Nate, 2026-12-09)

Nate's answers: Q1 the player decides with a checkbox, Q2 Use is a follow-up item, Q3 the order runs on the next turn with a tooltip warning when an enemy is in sight, Q4 yes to "Let the AI decide". Where the build differs from the Spec above:

- **The mark is `ItemInstance.chosen?: 'keep' | 'free'`** (`prop.chosen`, never stacks; the canonical guard rejects `false`, `true`, `''` and `'worn'`). Whether it is a worn pin or a stowed item follows from where the item is, so there is no separate worn and stowed value.
  - **`keep` (checkbox on, the default for every order):** the AI never replaces a worn pick, and never puts a stowed item back on, for the rest of the run.
  - **`free` (checkbox off):** the AI may change the choice once something strictly better turns up (`gearBeats`; a tradeoff, a weighed swap or the Range pick's weapon swap does not count). It then clears the mark on both items. A stowed `free` item is judged like any other pack item, and the mark clears when the AI puts it on.
  - The mark clears on "Let the AI decide" (`orderGear` with `order: 'release'`), on a drop, and whenever the AI or a possessed player changes the slot.
- **Commands:** `orderGear` takes `equip`, `unequip`, `cancel`, `keep` (with `keep: false` for the checkbox off) and `release`. `keep` and `release` change a mark for free (no turn) and are allowed while possessed. The order itself lives on `AiPart.order`, read by `ruleDecide` before any rule (`takeGearOrder`), and the `equip` / `unequip` requests carry an `order: true` flag so the action pins what it puts on and marks what it replaced.
- **Enemy in sight (Q3):** the UI warns in the tooltip when a living, awake non-party actor is visible on the shown floor. The sim never waits.
- **Snapshot:** `ItemView.chosen`, `WornView.chosen`, `ItemView.pickNote` (the ETH-208 Range-pick note) and `InventoryView.order` (the pending order in words). The ETH-035 training line is the existing `training` field.
- **Tooltip and Codex text:** there is no Codex entry kind for a mechanic, so the text lives where items are explained: `itemStateNote` adds a "Your pick" line for each state of the checkbox (`CHOSEN_NOTES`), the pack buttons and checkbox carry their own tooltips, and the log words each event (`gearOrdered`, `gearOrderDropped` in `src/ui/shell/logText/core.ts`). A mechanic page for gear orders can be added if a Codex help kind arrives.
- **STATE_VERSION 53 -> 54**, with an inline no-op step in `serialize.ts` (the new fields are optional). ETH-216 takes 55.
- **Not built:** Use and Throw stay possessed-only (a follow-up item for Nate to file). Refusals at order time arrive as the standard `commandRejected` log line ("Command orderGear ignored (reason)"); the pack's disabled Equip tooltip gives the same reason in the UI.

### Checks
- `npm run check`: typecheck, lint and 253 test files (3007 tests) pass, including the new `test/sim/gearOrder.test.ts` (19 tests) and `test/ui/gearOrderPack.test.tsx`.
- T0 (`npm run sim -- --seeds 20`) against base c3bb559: every column (turns, floors, explored, deaths, outcomes) is identical for all 20 seeds. Only the state hash column differs, because it includes `STATE_VERSION`; with the version put back to 53 for the run, the whole output is identical.

### Review fixes (2026-12-09)
- An equip order stores a structural fingerprint of the exact instance (`instanceFingerprint`, every property but `chosen`) in `AiPart.order`, not its def: it puts on that instance wherever it sits in the pack, or drops the order (`gearOrderDropped`) if none matches. The fingerprint never reaches an event or the snapshot.
- The overloaded-drop order (`firstToDrop`) takes any entry not marked `keep` before a kept one; a kept item goes only when nothing else can.
- A `playerAction` carrying `order` is refused; only `takeGearOrder` and the `orderGear` command set it.
- Codex: gear item entries have a "Gear orders" field (`src/ui/codex/renderers/item.tsx`). The Codex has no mechanic-help kind, so this is where it lives.
