---
id: ETH-216
title: Town unlock for a shared party inventory
type: feature
status: done
priority: P2
milestone: M5.1
epic: town-meta
size: M
depends_on: [ETH-215]
created: 2026-12-04
updated: 2026-12-09
---

## Summary
A town upgrade that lets the party share its inventory during a run: items move between adventurers' packs, so whoever can use an item gets it. Without the unlock each adventurer keeps their own pack, as today.

## Why
Each adventurer now has their own pack and carry limit, and nothing can pass between them, even while possessed. A bow found by the Vanguard stays with the Vanguard, and an overloaded adventurer drops loot while an ally has room. Nate (2026-12-04) asked for shared inventory as an unlock, so it is a choice bought in town (`CLAUDE.md` §4) and not the default. As a capability node it shares its tier with a numeric option (§4, upgrade tree rules).

## Acceptance criteria
- [ ] **Spec decision, shape of sharing (Nate picks):**
  - **A. Hand-over.** An adventurer passes an item to an adjacent ally (an action that spends a turn); the AI does it for clear needs (an untrained item to a trained ally, a ranged weapon to a Back line pick, a heal to a hurt ally). Packs and carry limits stay separate.
  - **B. Party stash.** One shared pack with a pooled carry limit, which anyone can equip or use from.
  - **C. A then B.** Hand-over as the first node, a stash as a deeper one.
  - Recommendation: A first. It keeps carry weight per adventurer, needs no new pack model, and reads well in the log ("Mira passes the Shortbow to Bram").
- [ ] A town node (building and tier set in the spec; the Guild Hall or the Smithy), with cost, tooltip and Codex text. Locked, the feature doesn't exist in runs.
- [ ] The player can order a transfer from the party card (built on ETH-215's command path), and the baseline AI transfers on its own for clear needs. Each transfer logs a line, and the trace names the reason.
- [ ] Secrecy: transfers of unidentified items reveal nothing hidden (`docs/ARCHITECTURE.md` §11.6). Kit items (never sold, ETH-176) keep their mark when passed.
- [ ] Fixed-seed sim tests on a hand-built map. T0 with the node unowned: outcomes match main.

## Notes
- The *Treasure hunter* habit and overload drops (`CLAUDE.md` §5.3) should prefer handing loot to an ally with room before dropping it.
- Watch the interaction with ETH-211 (tradeoff gear) and ETH-035 (training): the AI should route gear to whoever is trained with it.

## Spec

Status: spec only. Build starts after ETH-215 merges into `m51-wave-1`. Revised 2026-12-09 with Nate's answers (see Questions). Matched to ETH-215 as built (`778c743`: `orderGear`, `AiPart.order`, `ItemInstance.chosen`, STATE_VERSION 54); this item takes STATE_VERSION 55.

### Shape: two parts (Nate: both; a party stash is a separate later item)
Each adventurer keeps their own pack and `carry` limit. With the node owned there are two ways to move an item between packs:
- **(a) Floor-change swap.** When the party arrives on a new floor by the stairs, items move freely between packs: no adjacency, no turn cost. The AI's clear-need rules run in it, and so do the player's queued give orders.
- **(b) Adjacent hand-over, mid-floor.** One adventurer hands a pack entry to an adjacent living ally as a full turn (cost 100). Refused with a reason if the ally is not adjacent. The AI's clear-need and overload rules use it, and the player can order it.

What moves: **equipment (gear) and potions**, so healers can get healing and mana potions. Scrolls, food, reagents, relics and the rest don't move yet (refused: "That kind of item can't be handed over yet"). Gold is never in a pack. Worn gear never moves; only pack entries do.

Cap: each adventurer **receives at most N items per floor-change swap**, N = 2 to start (units, so two potions of one stack count 2). Queued player orders go first, in the order given, and count against the cap; AI moves fill what is left. An order that would exceed it stays unmoved with a log line ("Bram can take no more this time"). **Mid-floor hand-overs do not count against N** (they cost a turn). The cap is read from `RunConfig.handover` (a number, the swap cap, present iff the node is owned), so a later ranked node can raise it by changing one grant; none is built here.

### The node
- **Smithy, Tier II, row 5, column 3** (the free cell, Nate-approved): `upgrade.pack_brigade`, "Bucket Brigade" (name placeholder), Trophies, about 900 (between Scroll Case and Assayer's Ledger; confirm against ETH-161 pacing). Requires `upgrade.scroll_case` like its neighbours.
- **Numeric pair (CLAUDE.md section 4):** met at tier level by *Smelting Pit I-III* (row 4); no new numeric node and no exclusive group.
- Grant: a new start perk `{ perk: 'handover' }` (mirrors `salvage`: the type and zod schema in `src/content/startPerks.ts`, a `grantText.ts` line, the mapping in `src/meta/prepare/startPerks.ts`) setting `RunConfig.handover?: number` (the base swap cap, `HANDOVER_SWAP_CAP = 2`; the canonical guard rejects `0`). **Not `optIn`**: no danger, no Prepare toggle (CLAUDE.md section 6). Unowned, the field is absent and nothing below exists: no request validates, no rule resolves, no pass runs, no UI shows.

### Sim
Helpers in a new `src/sim/items/handover.ts` (and `src/sim/ai/giveOrder.ts` for orders, beside ETH-215's `gearOrder.ts`).
- **Request `give`** (items actions, cost 100): `{ id: 'give', index, to: EntityId, qty? }`. `validate` (the reason is the tooltip and the log): node owned; actor and target are living party adventurers on the same floor; target adjacent (Chebyshev distance 1) and not the actor; entry exists, `qty <= entry.qty`; the item is gear or a potion; target has room (`carryWeight + weight*qty <= carryLimit`, weightless always fits). `execute`: `takeFromInventory(actor, index, qty, state)` then `addToInventory(target, taken)`. Kit marks, `mix` and `identified` travel with the item. A partial mixed unidentified stack draws from the seeded loot stream exactly as drops do (ETH-147); the AI never splits a mixed stack.
- **ETH-215's `chosen` mark:** a handed item loses its mark (as a drop does), so the receiver's AI judges it fresh. The AI never hands away a stowed `keep` item (it is the player's choice to hold it); a player order may, and clears the mark.
- **Floor-change swap `runSwap(state, emit)`**: called at the end of the `stairs` action's execute, after `floorEntered` and arrival effects, once **every living party member is on the new floor** (the last to arrive triggers it; if someone is left behind, no pass until the party is together). Zero turns. A stairs up/down loop triggers a pass each arrival; each is capped, and the monotone rules below mean repeats move nothing new. Order: (1) queued player orders, (2) AI clear-need gear moves, (3) AI overload surplus moves. Within a step: givers in party order, pack entries by index, receivers best first, entity id as the final tiebreak. No RNG except the mixed-stack case.
- **Queued orders.** New optional `AiPart.gives?: GiveOrder[]` (`{ def, index, to, qty }`, found by def if the index moved, like `GearOrder`). Dropped with a log line when the item or the receiver is gone, the receiver has no room or the cap is spent.
- **Commands:** `giveItem { actor, index, to, qty? }` is the immediate adjacent hand-over (b): it queues the `give` request as the adventurer's next action through ETH-215's order slot (`takeGearOrder` generalises to a request-order), refused at once with a reason if the receiver is not adjacent now and again if they drifted by the turn it runs. `queueGive { actor, index, to, qty? }` adds to `gives` (swap on next stairs; no adjacency needed) and `unqueueGive { actor, index }` removes one. Possessed adventurers use the `give` request directly through the possess controls. No new pathing: nobody walks to an ally.

### AI rules (baseline, node owned only)
Gear and overload only. There is **no automatic potion hand-over to a hurt ally**; the player can still order potion gives. All rules resolve `null` when `config.handover` is unset, so unowned runs follow main's rule path (T0).
1. **Clear need (gear):** a pack entry the carrier does not use, for which an ally gets a clear upgrade: `upgradeSlot(state, ally, item) !== null` and `upgradeSlot(state, carrier, item) === null`. It reuses the known-information comparison (`evaluateUpgrade` / `compareGear`, `knownOnly`), so training (ETH-035: an untrained axe to the trained wearer), tradeoff gear (ETH-211) and the Range pick's weapon (ETH-208: a ranged weapon to the Back line pick) are decided by the maths the carrier's own equip uses; no second scoring path. Known-cursed items never move. The receiver equips it on their own turn through `act.equip_upgrade`. In the swap, the pass reaches any ally; mid-floor, `act.hand_over_gear` (loot group, after `act.equip_upgrade`, before `act.pick_up`) fires only when calm and only to an adjacent ally.
2. **Overload (surplus):** the entry `lowestValueIndex` would drop, if gear or a potion, goes to an ally with room for the quantity `ACT_DROP_LOWEST` would drop (most free carry, id tiebreak), before salvage and drop. Mid-floor, `act.hand_over_surplus` sits in `ITEMS_BASELINE_URGENT` after `act.equip_upgrade` and before `act.salvage_lowest` / `act.drop_lowest`, adjacent allies only; with none adjacent, salvage and drop follow as today. In the swap, any ally with room. *Treasure hunter* needs no change (`wantsItem` stays per adventurer; hunters fill their pack and these rules relieve them).
- **Loop guard:** monotone. Gear goes only where it is a strict upgrade (it leaves the pack on equip); surplus goes only where it fits, so the receiver is not overloaded. Tests assert no ping-pong across many floor changes and 500 turns.
- No new tactic option, habit or Library node.

### Secrecy (docs/ARCHITECTURE.md section 11.6)
Choices read only known information: `upgradeSlot` / `evaluateUpgrade` run `knownOnly`; `lowestValueIndex` uses `unitValue` (already what the drop rule uses). Which potions move is decided by category and known type, never by a hidden blessing or curse. The `itemGiven` event and log use `nameField`: an unidentified item shows its unidentified name, no `{ ref }` Codex link, no highlight. Guards: the indistinguishability property test (mutate `enchant`/`blessing`/`enchantments`, swap same-category defs on `identified: false` items; `chooseRule` and the swap plan return the same moves; `test/sim/handover.test.ts`, modelled on `test/sim/salvage.test.ts`) and the non-spoiling event sweep in `test/ui/logText.test.ts`. The new rules and the swap pass are new AI, so the first guard is required.

### Save and migration
**STATE_VERSION 54 -> 55** with an inline no-op step (as ETH-215 did): new optional fields `RunConfig.handover` and `AiPart.gives`. New events `itemGiven` (with `how: 'hand' | 'swap'` and `by: 'ai' | 'order'`), `giveQueued`, `giveDropped`: keep the log formatter, chronicle and highlight tables exhaustive. The meta profile stores only owned upgrade ids, so no profile migration; the content validator and the town-layout cell-uniqueness test must pass.

### UI
- `PartyPack.tsx` (ETH-215's equip / take-off buttons): on a gear or potion entry, owned node only: **Give now to...** (adjacent allies; others disabled with a reason, "Bram is 3 tiles away", "Bram can't carry that: 14 of 14") and **Give at next stairs to...** (any living ally; shows the cap, "Bram takes 2 per stairs: 1 queued"). Queued gives show on the party card and the pack with a cancel. Hovering a target shows the receiver's view (`trainingText` and the gear-compare line: "Bram: trained with bows; an upgrade for Bram"). Not owned: no controls; the town node's tooltip carries cost and prerequisites. Scrolls, food and the rest show no Give button, with a tooltip saying why.
- Party card intent for a hand-over reads from the rule's `detail`.
- Codex and tooltips: the node description, the `give` action description, and rule action descriptions (there is no mechanic Codex kind, as ETH-215 found; the text lives where it is explained).

### Log, trace, text
- Log (Loot filter, `itemGiven` formatter). Swap, AI: "On the stairs, Mira passes the Shortbow to Bram (clear upgrade: trained with bows; Mira: untrained)". Swap surplus: "On the stairs, Mira passes 2 Healing Draughts to Bram instead of dropping them (carrying 15 of 14)". Mid-floor: "Mira hands the Shortbow to Bram". Player: "... (your order)". Refusals: "Mira can't hand that to Bram: <reason>". Unidentified: "Mira passes the unidentified ring to Bram".
- Trace: a mid-floor hand-over is a normal rule firing (`act.hand_over_gear` / `act.hand_over_surplus` plus `detail`). The swap spends no turn, so it has no `ruleFired`; its `itemGiven` events carry the reason (`why`) and the Stats/log shows "Floor-change swap".
- Node text (draft): "A line of hands down the shaft. When the party reaches a new floor, adventurers pass gear and potions between packs at the stairs, up to 2 items to each. Mid-floor they can hand an item to an adjacent ally, which takes a turn. They share what an ally can use better, and surplus that would otherwise be dropped. Packs and carry limits stay separate."

### Test plan
Fixed seed, hand-built maps, `test/sim/handover.test.ts`:
- `give` validate: refused unowned, non-adjacent, target full, dead or absent target, wrong item kind (scroll, food), bad index or qty, worn item. Execute moves the entry intact (kit mark, `mix`, `identified`, curse state), clears `chosen`; a partial mixed stack uses the seeded draw (same result for the same seed).
- Swap: runs only once the whole party is on the new floor; no adjacency or turn cost; the cap holds per receiver; player orders go first and count; mid-floor hand-overs don't count; orders with a missing item or full receiver are dropped with a log line; deterministic order of moves.
- AI: untrained axe to the trained wearer who then equips it and it does not return; ranged weapon to the Back line pick; tradeoff gear where strictly better; overload gives surplus to an ally with room (swap: anywhere; mid-floor: adjacent only), falls back to salvage or drop otherwise; no hand-over in a fight; no automatic potion hand-over to a hurt ally; stowed `keep` item never given by the AI; no ping-pong over many floor changes and 500 turns.
- Secrecy: the property test and the log sweep; a kit item keeps its mark and is not sold on exit.
- **T0:** node unowned, seeded runs equal main's (depth, turns, drops, log); `npm run sim` T0 identity (20 seeds) unowned, plus a short smoke run with it owned. No T1-T3.
- UI: the Give menus appear only when owned, disabled reasons, queue and cancel send orders and never touch sim state.
- Contract guards: town-layout cells, content validation, grant text and Codex coverage for the node, the start-perk schema case, the `give` action in the action-registry tests, the `RunConfig.handover` canonical-value case.

### Out of scope
A party stash (its own later item), a ranked node raising N, scrolls, food, reagents and relics moving, taking from an ally's pack, trading gold, walking to a non-adjacent ally, automatic potion hand-over to a hurt ally, a Library tactic or habit for sharing.

### Assumptions to confirm at review (not blocking)
- The cap counts item units received, and applies to player orders too (they go first).
- The swap triggers when the whole living party has arrived, not per member.
- A stairs loop can trigger repeated capped passes; the monotone rules make that a no-op, but it is an exploit surface to watch in the capstone.

## Questions

All four answered by Nate (2026-12-09); no new blocking question.
1. **Shape (answered): both.** (a) the floor-change swap and (b) the adjacent hand-over; a party stash later as its own item.
2. **What moves (answered):** equipment and potions; each adventurer receives at most N = 2 per swap; mid-floor hand-overs do not count against N (confirmed as the suggestion); a ranked node for N is left room for, not built.
3. **Building (answered): Smithy Tier II, row 5, column 3.**
4. **Not adjacent mid-floor (answered): refuse with a reason.** AI scope (answered): gear and overload only; the player can still order potion gives.

## Log, trace, text
- Log (Loot filter, new `itemGiven` formatter). AI gear: "Mira hands the Shortbow to Bram (clear upgrade for Bram: trained with bows; Mira: untrained)". Surplus: "Mira hands the Healing Draught to Bram instead of dropping it (carrying 15 of 14)". Player: "Mira hands the Shortbow to Bram (your order)". Refusal: "Mira can't hand that to Bram: <reason>". Unidentified: "Mira hands the unidentified ring to Bram".
- Trace: the rule id (`act.hand_over_gear` and so on) plus `detail`.
- Node text (draft): "A line of hands down the shaft. In a run an adventurer can pass an item from their pack to an adjacent ally, which takes a turn. They do it on their own for loot an ally can wear or use better, and for surplus that would otherwise be dropped. Packs and carry limits stay separate."

### Test plan
Fixed seed, hand-built map, `test/sim/handover.test.ts`:
- Validate: refused unowned, non-adjacent, target full, dead or absent target, bad index or qty, worn item. Execute moves the entry intact (kit mark, `mix`, `identified`, curse state); a partial mixed stack uses the seeded loot draw (same result for the same seed).
- AI: an untrained axe goes to the trained wearer who then equips it (and it does not come back); a ranged weapon to a Back line pick; tradeoff gear goes where it is a strict upgrade; overload hands surplus to an adjacent ally with room instead of dropping, and falls back to salvage or drop when none has room or none is adjacent; no gear hand-over in a fight; the heal rule only below threshold; no ping-pong over 500 turns.
- Secrecy: the indistinguishability property test and the log/event sweep; a kit item keeps its mark and is not sold on exit.
- **T0:** with the node unowned, seeded runs equal main's (depth, turns, drops, log); `npm run sim` T0 identity (20 seeds) unowned, plus a short smoke run with it owned. No T1-T3 (they wait for the M5.5 capstone).
- UI test: the PartyPack menu appears only when owned, shows disabled reasons, sends the order and never touches sim state.
- Contract guards: town-layout cell uniqueness, content validation, grant text and Codex coverage for the new upgrade, the start-perk schema case, the `give` action in the action registry tests.

### Out of scope
A party stash (B), taking from an ally's pack, trading gold, handing to a non-adjacent ally (walking to them), a Library tactic or habit for sharing, a Use-on-ally order.

## Questions

1. **Shape of sharing (required).** A: hand-over to an adjacent ally, a turn, separate packs. B: one party stash with a pooled carry limit that anyone can equip or use from. C: A now, B as a deeper node later. I recommend A (smallest model, reads well in the log, keeps per-adventurer carry); C stays open as a later item.
2. **Which building?** Smithy Tier II (Trophies, about 900, the free cell at row 5 column 3, carry and gear theme; recommended) or Guild Hall (Renown, party theme, but every cell in its Tier II is taken, so it needs a fifth column or a displaced node).
3. **A manual Give when the ally is not adjacent.** Recommended: refused unless the ally is adjacent when the order is issued (simple, no new pathing). Alternative: the adventurer first walks up to the ally (up to about 10 turns), which suits Spread out but adds navigation and can pull someone out of position.
4. **First build scope of the AI.** Recommended: gear to a clear upgrade plus overload hand-over (the two the item names). Optional: also a healing potion to a hurt ally (more tactical, costs a turn near a fight, more tuning). Include it now or follow up?

## Decisions and as built (2026-12-09)

Built on ETH-215 as merged (`AiPart.order`, `ItemInstance.chosen`, `instanceFingerprint`). Where the build differs from the Spec above:

- **Node:** `upgrade.bucket_brigade` (Smithy Tier II, row 5, column 3), **1,200 Trophies**, requires *Smelting Pit* (not Scroll Case: the other row 5 nodes require Smelting Pit, and 900 was off the tripled ETH-161 scale; Scroll Case costs 1,050). It grants the start perk `handover`, which sets `RunConfig.handover` to `HANDOVER_SWAP_CAP` (2). Not opt-in.
- **Code:** `src/sim/items/handover.ts` (cap, `giveReason`, `transferItem`, the AI's `gearNeedMove` / `surplusMove`, `act.hand_over_gear` and `act.hand_over_surplus`, `runFloorSwap`, the `ShareView` snapshot part) and `src/sim/ai/giveOrder.ts` (commands `giveItem`, `cancelGive`, `queueGive`, `unqueueGive`, and `takeGiveOrder`, which the engine runs after any gear order). `gearOrder.ts` is untouched. The swap is called at the end of the `stairs` action. The UI is `src/ui/shell/GiveControls.tsx` (a "Give to" pick with "Now" and "At next stairs", plus the queue with cancels), used from `PartyPack.tsx` in two lines.
- **Order path:** the immediate hand-over is its own `AiPart.give` slot (next action, after a gear order), not a new kind of gear order, so ETH-244 can change `orderGear` freely. `AiPart.gives` holds the queue (at most 8). A queued give whose receiver is full or whose cap is spent waits for the next stairs; one whose item is gone or whose receiver is dead or elsewhere is dropped, with a log line.
- **Swap detail:** it runs when the last living member arrives (every living member is then on the new floor) and there are at least two. A possessed giver is skipped by the AI moves (queued orders still run). Two pieces for one slot of one ally are not both handed over in one pass. The AI never moves kit gear, a kept item, a known-cursed piece, or a part of a mixed stack.
- **STATE_VERSION 54 -> 55**, inline no-op step. New events `itemGiven`, `giveOrdered`, `giveDropped`; the Codex gear and potion entries gain a "Handing over" field.
- **T0 (20 seeds, node unowned, against `origin/m51-wave-1`):** turns, floors, explored share, deaths and outcomes are identical for all 20 seeds. Only the state-hash column differs, and it still differs with `STATE_VERSION` set back to 54, because each adventurer's stored baseline rule list gained the two new rules (a version bump alone doesn't explain it). Log text shows "baseline #N" with shifted numbers for the rules after them.
- **Watch in the capstone (ETH-166):** a stairs up-and-down loop runs a capped swap each arrival. The rules only move an item where it is a strict upgrade or fits, so repeats find nothing to do (asserted in the tests), but it is an exploit surface for a future ranked cap.
- **Not changed:** `docs/design/town-trees.html` (an approved artifact page) doesn't list the new node yet; whoever republishes it adds a Smithy Tier II chip.

## Log
- 2026-12-04: Created on Nate's request.
- 2026-12-08: Moved to M5.1 (miscellaneous changes after M5), Nate in M5 planning.
- 2026-12-09: Started (M5.1 wave 1). Spec written: shape A recommended, Smithy Tier II row 5 column 3; four questions for Nate. Build waits for ETH-215 to merge into the wave branch.
- 2026-12-09: Spec revised with Nate's answers: both parts (floor-change swap and adjacent hand-over), gear and potions, N=2 per swap, Smithy Tier II row 5 column 3, gear and overload AI only. Takes STATE_VERSION 55 (after ETH-215's 54).
- 2026-12-09: Built on `eth-216-shared-inventory` after ETH-215 merged (STATE_VERSION 55). `npm run check` passes (254 files, 3,031 tests); T0 identical in every outcome column. Waiting for review.
- 2026-12-09: Reviewed and approved; done. PR into m51-wave-1.
