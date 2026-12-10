---
id: ETH-245
title: Party stash, a deeper shared-inventory node
type: feature
status: done
priority: P2
milestone: M5.1
epic: town-meta
size: M
depends_on: [ETH-216]
created: 2026-12-09
updated: 2026-12-10
---

## Summary
A deeper town node after ETH-216's hand-over: one shared party stash with a pooled carry limit, from which any adventurer can equip or use.

## Why
Nate (2026-12-09, ETH-216 spec) chose hand-over first and a stash later ("A now, B later"). ETH-216 builds the floor-change swap and the adjacent hand-over; this item is shape B.

## Acceptance criteria
- [x] Spec: the stash model (pooled carry limit, who may take what, cap per floor if any), its building, tier and numeric pair (`CLAUDE.md` §4).
- [x] Locked, nothing changes; T0 with the node unowned matches main.
- [x] Secrecy for unidentified items, kit marks kept, log, Codex and tooltip text.
- [x] Fixed-seed sim tests on a hand-built map.

## Spec

Status: spec only (Nate answered the Questions 2026-12-10; the item is `ready`). Built on ETH-215 (`orderGear`, `AiPart.order`, `ItemInstance.chosen`) and ETH-216 as merged (`src/sim/items/handover.ts`, `src/sim/ai/giveOrder.ts`, `RunConfig.handover`, node `upgrade.bucket_brigade`, STATE_VERSION 55). This item takes STATE_VERSION 56.

### Stash model
- **What it is:** one run-scoped party container, `RunState.stash: ItemInstance[]`, present only when the node is owned. Packs and carry limits stay as they are; the stash is extra room, not a replacement.
- **Pooled limit:** `stashLimit = floor(STASH_SHARE * sum of carry limits of the living party)`, `STASH_SHARE = 1` (Nate: a full shared pack; four adventurers at 14 each give 56). It shrinks when someone dies. Over the limit after a death, nothing is lost: items stay, but no deposit is accepted until there is room. Weight uses the same `weight * qty` as packs.
- **What goes in:** gear and potions only, like ETH-216 (scrolls, food, reagents and relics stay in packs). Worn gear never goes in. Kit marks, `mix`, `identified` and curse state travel with the item; the `chosen` (keep) mark is cleared on deposit, as for a drop.
- **Who may do what, and when** (each is the actor's own turn, cost 100, no adjacency):
  - `deposit { index, qty }`: a living adventurer moves a pack entry into the stash. The AI does it only when calm; the player may order it any time.
  - `withdraw { stashIndex, qty }`: a living adventurer moves a stash entry into their own pack (needs room).
  - `equipFromStash { stashIndex }`: wear a stash piece directly (normal equip time; the old piece goes to the pack, or to the stash if the pack is full and the stash has room). Calm only.
  - `useFromStash`: quaff a potion straight from the stash (the quaff turn, no extra turn). Allowed in a fight.
- **Use orders (ETH-244):** an order to use an item gets one more source, `{ stash, index }`, and the stash adds no logic of its own to it. If ETH-244 isn't merged yet, only the baseline AI and the pack panel use `useFromStash`; no dependency on ETH-244's code.
- **Per-floor cap:** none on mid-floor access (each action costs a turn, which is the price). The free stairs pass (below) is capped like ETH-216's swap: withdrawals count against the same N per adventurer, so a stairs loop can't shuffle for free.
- **Stairs pass:** after ETH-216's swap, a free stash pass: queued player deposits and withdrawals first, then the AI's. The AI deposits surplus that no ally has room for, and withdraws gear that is a clear upgrade for the adventurer (`upgradeSlot`, the same known-information maths as ETH-216).
- **Baseline AI (node owned only; every rule resolves `null` otherwise):** `act.stash_deposit_surplus` (stash first, then ETH-216's ally hand-over, then salvage, then drop); `act.stash_equip_upgrade` (calm, after `act.equip_upgrade`); the heal-potion rules look at the own pack, then the stash. No new tactic or habit. Possessed adventurers are skipped by the AI.
- **Death of a carrier:** the dead adventurer's pack follows today's rules; the stash is unaffected (it is the party's, not a person's), only the limit shrinks.
- **Wipe (deliberate exception to CLAUDE.md section 3):** the stash is sold at **half price** for Trophies (not multiplied by the Omen, like other carried-out sales); kit items are never sold; salt in it returns to the pantry up to its cap, as on a retreat. Packs on a wipe are unchanged (lost). **The build commit must update CLAUDE.md section 3** ("Gear does not carry over") to name this exception, and record it in this item's Log. **Retreat and victory:** carried out like every pack: sold at full price (not multiplied by the Omen), kit items never sold, salt back up to the cap.
- **Relation to ETH-216:** the stash requires `upgrade.bucket_brigade` and sits beside it; hand-over and the swap are unchanged. Unowned stash = ETH-216 behaviour exactly.

### The node
- **Smithy, Tier II** (the rows after row 6; the exact free cell is confirmed against the town-layout test at build). `upgrade.party_stash`, "Quartermaster's Cache" (placeholder), about 1,800 Trophies, `requires: [upgrade.bucket_brigade]`. Grant: start perk `{ perk: 'stash' }` setting `RunConfig.stash?: number` (the share; the canonical guard rejects 0). Not `optIn`.
- **Numeric pair (CLAUDE.md section 4):** a ranked node in the same tier, **Brigade Drill I-II** (placeholder): +1 to the swap cap `RunConfig.handover` per rank (2 to 4), about 1,500 Trophies per rank, requires `upgrade.bucket_brigade`. It is the ranked node ETH-216 left room for. Both are buyable (Nate, 2026-12-10).

### UI
- A **Party stash** section in `PartyPack.tsx` (owned only): list with name, qty, weight and "capacity 12 of 56"; per stash entry Take, Equip (for the selected adventurer, with ETH-215's compare line and `trainingText`) and Quaff; per pack entry a Stash button. Deposits and withdrawals can also be queued "at next stairs" like ETH-216's gives, with cancels. Disabled reasons are tooltips ("The stash is full: 56 of 56", "Bram's pack is full"). Unowned: nothing shows; the town node tooltip carries cost and prerequisites.
- The party card intent reads from the rule's `detail`; the card keeps showing own packs only. Scrolls and food show no Stash button, with a tooltip saying why.

### Secrecy (docs/ARCHITECTURE.md section 11.6)
All AI choices read known information only (`upgradeSlot` / `evaluateUpgrade` with `knownOnly`, `lowestValueIndex` / `unitValue`). The stash lists unidentified items under their unidentified names; events use `nameField`, with no `{ ref }` link and no highlight. The AI never splits a mixed unidentified stack; a player split draws from the seeded loot stream as drops do. Kit marks survive the round trip, and an item is in exactly one container, so nothing is sold twice. Guards: extend the indistinguishability property test to the stash rules (mutate `enchant`/`blessing`/`enchantments`, swap same-category defs on `identified: false` items; same moves) and the non-spoiling event sweep in `test/ui/logText.test.ts`.

### Save and migration
**STATE_VERSION 55 to 56**, inline no-op step: new optional `RunState.stash`, `RunConfig.stash`, `AiPart.stashOrders`. New events `itemStashed`, `itemTaken` (with `how: 'turn' | 'swap'`, `by: 'ai' | 'order'`) and `stashOrderDropped`; keep the log formatter, chronicle and highlight tables exhaustive. No profile migration (the meta profile stores only owned upgrade ids); content validation, town-layout cell uniqueness, grant text and Codex coverage must pass.

### Log, Codex, tooltips
- Log (Loot filter): "Mira stashes the Shortbow (party stash 5 of 56)"; "Bram takes the Shortbow from the stash and equips it (clear upgrade: trained with bows)"; "Mira quaffs a Healing Draught from the stash"; on the stairs, "On the stairs, Mira stashes 2 Healing Draughts instead of dropping them (carrying 15 of 14)". Player orders end with "(your order)". Refusals: "Mira can't stash that: <reason>". Unidentified: "Mira stashes the unidentified ring". On a wipe the summary has a line "The party stash (N items) was sold at half price for T Trophies".
- Trace: normal rule firings (`act.stash_*`) with `detail`; the stairs pass has no `ruleFired`, its events carry `why`.
- Codex: the node description and a "Party stash" field on the gear and potion entries beside "Handing over" (there is no mechanic Codex kind). Node text (draft): "A locked chest bolted to the wagon bed. The party keeps a shared stash with as much room as all their packs together. Anyone can put spare gear and potions in, take them out, wear a piece or drink a potion from it, each as a turn. What is left is sold when the party leaves; a wipe sells it at half price."

### Test plan
Fixed seed, hand-built maps, `test/sim/stash.test.ts`:
- Validate each action: refused unowned, dead actor, wrong item kind, worn item, stash full, pack full, bad index or qty. Execute moves the entry intact (kit, `mix`, `identified`, curse) and clears `chosen`.
- Limit: shrinks on a death with no loss and no new deposits until there is room; weightless items.
- AI: surplus goes stash before ally before salvage before drop; a clear upgrade is taken by the right (trained) adventurer, who equips it and it doesn't return; heal quaff uses the own pack first, then the stash; no deposit or equip in a fight, quaff allowed; no ping-pong over many floor changes and 500 turns; possessed adventurers skipped.
- Stairs pass: runs after ETH-216's swap, cap respected, player queue first, dropped orders log a line.
- End of run: a wipe sells the stash at half price (packs still lost); retreat and victory sell it at full price; kit items never sold; salt returns to the pantry up to its cap; CLAUDE.md section 3 text updated in the build commit.
- Secrecy: the property test and the log sweep.
- **T0:** node unowned, seeded runs equal `m51-wave-1` in depth, turns, drops and log (new baseline rules may shift the state hash, as in ETH-216; compare outcome columns); `npm run sim` T0 identity (20 seeds) unowned plus a short smoke run owned. No T1-T3.
- UI: the stash section shows only when owned, shows disabled reasons, sends commands and never touches sim state.
- Contract guards: town-layout cells, content validation, grant text and Codex coverage, the start-perk schema case, the new actions in the action-registry tests, the `RunConfig.stash` canonical-value case.

### Out of scope
A ranked node raising the stash share, scrolls, food, reagents and relics in the stash, gold in the stash, a Library tactic or habit for the stash, ETH-244 internals.

## Questions

All four answered by Nate, 2026-12-10.
1. **Pair node (answered, Nate, 2026-12-10): A, both buyable.** The stash and *Brigade Drill I-II* are separate purchases.
2. **Stash size (answered, Nate, 2026-12-10): C, 100%** of the living party's pooled carry limit (a full shared pack); it still shrinks on a death, with nothing lost and no new deposits until there is room.
3. **When it can be used (answered, Nate, 2026-12-10): A.** Any time, a turn each, no adjacency; deposit and equip only when calm, quaffing allowed in a fight.
4. **Wipe (answered, Nate, 2026-12-10): B.** On a wipe the stash sells at half price for Trophies (no Omen multiplier); packs on a wipe are unchanged (lost). This is a deliberate exception to CLAUDE.md section 3 ("gear is lost on a wipe"); the build commit updates that text.

## Log
- 2026-12-09: Created as shape B from ETH-216's spec, on Nate's answer.
- 2026-12-09: Moved to M5.1 (P2), Nate.
- 2026-12-09: Spec written (stash model, Smithy Tier II node paired with Brigade Drill, STATE_VERSION 56, test plan); four questions for Nate. Status stays `idea` (the backlog README has no `spec` status). Build waits for the answers.
- 2026-12-10: Nate answered all four questions (both nodes buyable; stash 100% of pooled carry; any-time use; half-price sale on a wipe, an exception to CLAUDE.md section 3 to record there at build). Spec updated; status ready.
- 2026-12-10: Build started (in-progress) on branch eth-245-party-stash, rebased onto m51-wave-1 at ddcbc65.
- 2026-12-10: Built (PR to m51-wave-1). The stash lives in the items domain slice (ItemsState.stash), not a new RunState field, per the architecture's no-new-top-level-state rule. STATE_VERSION 57 (no-op migration). Nodes: Quartermaster's Cache (1800 Trophies) and Brigade Drill I-II (1500, x1.2, +1 swap item per rank), both Smithy tier row 7, requiring Bucket Brigade. CLAUDE.md section 3 updated with the wipe exception (stash sold at half price, no Omen multiplier, packs still lost). Added to docs/design/town-trees.html.
- 2026-12-10: Checks: npm run check green (257 files, 3078 tests). T0 identity (npm run sim -- --seeds 20, node unowned) against base ddcbc65: identical turns, depth, explored, stuck and result for all 20 seeds; only the state hashes differ, as expected from the new baseline rule slots and STATE_VERSION. The headless tool cannot unlock a tier 7 node (gated by a quest), so the owned smoke is the generated-dungeon test in test/sim/stash.test.ts (3 seeds, node owned, invariants every 200 turns, save round trip).
