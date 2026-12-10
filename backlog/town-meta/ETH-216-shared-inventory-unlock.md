---
id: ETH-216
title: Town unlock for a shared party inventory
type: feature
status: in-progress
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

Status: spec only. Build starts after ETH-215 merges into `m51-wave-1` (it supplies the UI-to-sim order path). Written against the code at `c3bb559`; the order-queue details below must be matched to ETH-215's final spec.

### Shape (recommendation: A, hand-over; C stays open)
Each adventurer keeps their own pack and `carry` limit. With the node owned, an adventurer can **hand one pack entry (a whole stack or part of one) to an adjacent living party ally**, as a full turn (action cost 100, like `drop` and `use`). No pooled pack and no new inventory model: `takeFromInventory` + `addToInventory` already move an `ItemInstance` intact (including `kit`, `mix`, `identified`). B (stash) is a bigger change (pooled carry, who "owns" a worn item, kit/Salvage/Crate interplay, a new snapshot section) and is a good deeper node later (C), so this item builds none of it and leaves a clean seam.

### The node
- **Smithy, Tier II, row 5, column 3** (the one free cell in the tier): `upgrade.pack_brigade`, "Bucket Brigade" (name placeholder), Trophies, about 900 (between Scroll Case and Assayer's Ledger; confirm against ETH-161 pacing). Requires `upgrade.scroll_case` like its neighbours. It is the Smithy because it extends the carry theme (Fitted Straps, Field Salvage Kit) and its Trophies price keeps it a gear choice. Alternative: Guild Hall (party theme, Renown). See Question 2.
- **Numeric pair (CLAUDE.md section 4):** the rule says a capability shares its *tier* with a numeric option. Smithy Tier II already holds the numeric *Smelting Pit I-III* (row 4), so the tier rule is met: no new numeric node and no exclusive group. (If Nate wants a row-level pick-one, the partner would be a ranked carry node, but it would overlap Fitted Straps.)
- Grant: a new start perk `{ perk: 'handover' }` (mirrors `salvage`: `src/content/startPerks.ts` type and zod schema, a `grantText.ts` line, the mapping in `src/meta/prepare/startPerks.ts`) that sets `RunConfig.handover?: true` (sparse optional, like `salvage?: true` in `src/sim/items/index.ts`). **Not `optIn`**: it adds no danger and needs no Prepare toggle (CLAUDE.md section 6: only risk goes through Omens). Unowned, `config.handover` is absent and nothing below exists: no request validates, no rule resolves, no UI shows.

### Sim: the transfer action
New items request `give` in `src/sim/items/actions.ts`, with helpers in a new `src/sim/items/handover.ts` (keeps `actions.ts` small):
- `GiveRequest { id: 'give'; index: number; to: EntityId; qty?: number }`, cost 100, tags `[]`.
- `validate` (its refusal text is the tooltip and log reason): the run has `config.handover`; actor and target are living party adventurers on the same floor; target is adjacent (Chebyshev distance 1) and not the actor; the pack entry exists and `qty <= entry.qty`; the target has room: `carryWeight(target) + weight*qty <= carryLimit(target)` (weightless items always fit). Relics and reagents may move (the Lorekeeper's reagent should reach the Lorekeeper). Only pack entries move, never worn gear (take it off first, ETH-215). Gold never sits in a pack.
- `execute`: `takeFromInventory(actor, index, qty, state)` then `addToInventory(target, taken)`. A part of a *mixed* unidentified stack draws from the seeded loot stream exactly as drops do (ETH-147), so nobody can pick a blessed copy; the AI never splits a mixed stack. Emits `itemGiven { actor, to, item, name via nameField, qty, identified?: false, floor, pos }`; unidentified items carry no real name (same pattern as `dropped`).
- Kit items keep `kit: true` and are still never sold. `isSpareKitGear` is per entity, so a spare kit weapon passed on becomes ordinary baggage for the receiver.
- No RNG is drawn except the mixed-stack case; deterministic.

### Command (UI to sim)
The player order uses ETH-215's order path (a queued order on the adventurer, carried out on their next decision, refusal with a reason, the AI leaving the choice in place). `give` is one more order kind. Semantics: accepted only if the target is adjacent when the order is issued; if allies have drifted apart by the adventurer's next turn it is refused with "Bram is no longer next to Mira" (no walking toward the ally, no new pathing; Question 3). A possessed adventurer uses the same request through the possess controls. AI rules never hand an item back, see the loop guard.

### AI rules (baseline, node owned only)
All are rule actions registered with their conditions; each resolves `null` when `config.handover` is unset, so unowned runs take the same rule path as main (T0).
1. **`act.hand_over_surplus`, overload (urgent group):** inserted in `ITEMS_BASELINE_URGENT` after `act.equip_upgrade` and before `act.salvage_lowest` / `act.drop_lowest`. It takes the entry `lowestValueIndex` would drop; if an adjacent ally has room for the quantity `ACT_DROP_LOWEST` would drop, it hands that over (ally with the most free carry, entity id as tiebreak). Otherwise null, so salvage and drop follow as today. This is the "prefer handing loot to an ally with room before dropping" note. *Treasure hunter* needs no change: it only decides what to walk to, and `wantsItem` stays per adventurer, so hunters fill their own pack first and this rule relieves them.
2. **`act.hand_over_gear`, clear need (loot group):** in `ITEMS_BASELINE_LOOT` after `act.equip_upgrade` (the carrier equips what suits them first) and before `act.pick_up`. Fires only when calm (no visible threat) and only if an adjacent ally gets a clear upgrade from a pack entry the carrier does not use: `upgradeSlot(state, ally, item) !== null` and `upgradeSlot(state, carrier, item) === null`. That reuses the known-information comparison (`evaluateUpgrade` / `compareGear` with `knownOnly`), so training (ETH-035: an untrained axe goes to the trained wearer), tradeoff gear (ETH-211) and the Range pick weapon (ETH-208: a ranged weapon to the Back line pick) are decided by the maths the carrier's own equip already uses; there is no second scoring path. The ally equips it on their own next turn through `act.equip_upgrade`. Known-cursed items are never given.
3. **`act.hand_over_heal`, a known healing potion to a hurt ally:** when an adjacent ally is below its healing threshold (`healBelowOf`) with no known healing potion of its own, and the carrier is above its own threshold and holds a *known* healing potion, hand over one. Not while an enemy is adjacent to either. Optional in the first build (Question 4).
- **Loop guard:** all three are monotone. Gear goes only to an ally for whom it is a strict upgrade (they equip it, so it leaves the pack); surplus goes only where it fits (the receiver is then not overloaded); heal needs the carrier above threshold and the ally below. The tests assert no ping-pong over a long fixed run.
- No new tactic option, habit or Library node. A later habit ("Shares the load") is out of scope.

### Secrecy (docs/ARCHITECTURE.md section 11.6)
Every choice reads only known information: `upgradeSlot` / `evaluateUpgrade` run `knownOnly`, `lowestValueIndex` uses `unitValue` (the same quantity the drop rule uses today) and the heal rule needs a known potion type. The `itemGiven` payload and log line use `nameField`, so an unidentified item shows its unidentified name, with no `{ ref }` Codex link and no highlight. Guards to extend: an indistinguishability property test (mutate `enchant`/`blessing`/`enchantments`, swap same-category defs on `identified: false` items, and assert `chooseRule` returns the same action and request; `test/sim/handover.test.ts`, modelled on `test/sim/salvage.test.ts`) and the non-spoiling event sweep in `test/ui/logText.test.ts`. The three `act.hand_over_*` rules are new AI rules, so the first guard is required.

### Save and migration
`RunConfig.handover?: true` is a new sparse optional field on run state, so bump `STATE_VERSION` (53 now; main's version + 1 at rebase) with a no-op migration step, following however ETH-188 versioned `salvage` (check and copy). `itemGiven` is a new `SimEvent`: make sure the log formatter, chronicle and highlight tables stay exhaustive. The meta profile only stores owned upgrade ids, so a new upgrade id needs no profile migration; the content validator and the town-layout test (unique tier+column cells) must pass with the new node. If ETH-215 adds fields for queued orders, `give` shares that shape and its bump: coordinate the version number when rebasing on `m51-wave-1`.

### UI
- `PartyPack.tsx` (ETH-215's equip and take-off buttons): each pack entry gets a **Give to...** menu when the node is owned, listing the party's other living adventurers on the same floor. Targets that can't take it are disabled with a reason tooltip ("Bram is 3 tiles away", "Bram can't carry that: 14 of 14"). Not owned: the control is absent; the town node's existing tooltip carries cost and prerequisites. Hovering a target shows the receiver's view ("Bram: trained with bows; an upgrade for Bram"), reusing `trainingText` and the gear-compare line.
- The party card intent reads "handing the Shortbow to Bram (clear upgrade)" from the rule's `detail`.
- Prepare: nothing. Codex and tooltips: the upgrade has its description like every node; the `give` action's `description` is its tooltip text; each rule action carries a description.

### Log, trace, text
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

## Log
- 2026-12-04: Created on Nate's request.
- 2026-12-08: Moved to M5.1 (miscellaneous changes after M5), Nate in M5 planning.
- 2026-12-09: Started (M5.1 wave 1). Spec written: shape A recommended, Smithy Tier II row 5 column 3; four questions for Nate. Build waits for ETH-215 to merge into the wave branch.
