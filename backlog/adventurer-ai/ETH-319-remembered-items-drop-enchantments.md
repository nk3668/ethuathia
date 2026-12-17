---
id: ETH-319
title: Remembered items drop enchantments and affixes, so a full-pack adventurer loops on act.pick_up
type: bug
status: done
priority: P2
milestone: M5.5
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-15
updated: 2026-12-16
---

## Summary
The party's memory of floor items (`KnownItem`) keeps no `enchantments` or `affixes`, so `act.pick_up` judges a remembered item differently from the real one. A full-pack adventurer walks to an item the memory says is an upgrade, finds on arrival that the real item is not wanted, steps away, and repeats for thousands of turns.

## Why
Found while reviewing ETH-313: Underfold seed 8 hit the 25000-turn cap on floor 11 (396 stuck events). Not caused by ETH-313 (no water on that floor, no changes to `src/sim/items` or `src/sim/ai`); a changed run path only reached it. Design: `CLAUDE.md` §5.3 (inventory: auto-equip clear upgrades, never loop), stuck detection.

## Repro
- `npm run sim -- --seeds 1 --from 8 --dungeon underfold` on the ETH-313 branch at ef03cb6: turn cap on floor 11 of 25 (Ash Kilns, placeholder halls, no water), 396 stuck events, first at turn 3059 (the floor's loop from about turn 5235). With the previous `gen.flood` (before the overshoot fix) the same seed wins, which is why it only shows up there.
- The hero (id 34, a Vanguard on Bulwark) stands at (30,17) on a pile: bitterroot chew, a Riveted mail with `enchantments: [{ id: 'enchant.thorned', level: 1 }]`, and 2 unidentified Scrolls of Uncursing. Its pack is at the limit (48/48) and it wears a kit quilted jerkin.
- A strict two-turn cycle: at (30,16) `act.pick_up` fires ("going for a Riveted mail, 1 turn away") and steps to (30,17); at (30,17) `act.pick_up` returns nothing, so `act.explore` fires and steps back to (30,16). Every 10 turns stuck detection fires, `act.back_off` walks about 20 tiles away, and the hero comes back.

## Cause
`ACT_PICK_UP` (`src/sim/items/rules.ts:313-374`) asks `wantsItem` two ways:
- On the tile (rules.ts ~331) it passes the real item. A thorned Riveted mail is not an upgrade (a trigger enchantment cannot be weighed, so `gearBeats` is false and `upgradeSlot` is null), and with a full pack `wantsItem` (`src/sim/items/inventory.ts:231-252`) says no.
- From a distance (rules.ts ~336-352) it passes a rebuilt item `{ def, qty, identified?, blessing?, enchant? }` from `KnownItem` (`inventory.ts:30-39`, filled by `knownList`, `inventory.ts:262-272`), which has no `enchantments` or `affixes`. That plain mail is a clear body upgrade, so it is wanted.
Standing on the tile never fixes the memory: `noticeItems` and `rememberTile` rebuild the entry with the same lossy `knownList`.
Probe on the seed 8 state: real mail `wantsItem` false and `upgradeSlot` null; remembered entry `wantsItem` true and `upgradeSlot` 'body'. A hand-built corridor with a Vanguard and a pack filled to the limit shows the same split (a light pack just picks the mail up).

## Acceptance criteria
- [ ] `KnownItem` gains optional `enchantments` and `affixes`, copied by `knownList` when the item is identified (as `enchant` already is), and passed through in the remembered-item `wantsItem` call in `ACT_PICK_UP`, so the distance check and the on-tile check agree.
- [ ] Save format checked: the new fields are optional, so old saves load unchanged and `STATE_VERSION` likely needs no bump. Confirm (a save round-trip test with the new fields, and an old-shape save), and bump only if it turns out to be needed.
- [ ] Optional hardening: when stuck detection gives up on `act.pick_up` at a tile, remember the tile's items as unwanted (for the rest of the floor or until the pack changes), so `act.back_off` cannot be followed by the same loop. Touches `src/sim/ai/engine.ts`; decide at spec time whether it belongs here.
- [ ] Sim test with a hand-built map (a corridor, a Vanguard, the pack filled to the carry limit, a Thorned Riveted mail lying ahead): the hero does not oscillate and no stuck event fires within about 60 turns. It fails before the fix.
- [ ] Underfold seed 8 (`--dungeon underfold --seeds 1 --from 8`) no longer hits the cap on floor 11; T0 identity on the Old Delve is checked, since pickup decisions can change run paths.

## Notes
- Other fields that affect `wantsItem` through `upgradeSlot` (for example `chosen` pins) are on the worn items, not the remembered ones, so they are fine; check `kit` and anything else `evaluateUpgrade` reads from the candidate when speccing.
- Peer-review priority: Low to medium (small, but it changes what the AI picks up everywhere).

## Spec

### Player-visible behavior
- A full-pack adventurer no longer walks up to a floor item that the party's memory calls an upgrade but the real item is not. The distance check and the on-tile check give the same answer, so there is no two-turn `act.pick_up` / `act.explore` oscillation and no stuck events from it.
- No new UI, log line or Codex text: nothing new is shown. The existing trace line ("going for a Riveted mail, 1 turn away") simply stops appearing for items the AI would then decline. Items it really wants (an identified upgrade, a plain item with a light pack) are walked to and picked up exactly as before.

### Root cause (confirmed in code)
`ACT_PICK_UP` (`src/sim/items/rules.ts:323-346`) calls `wantsItem` on the real item when standing on the tile, but from a distance on an item rebuilt from `KnownItem` (`rules.ts:339-345`). `wantsItem` -> `upgradeSlot` -> `evaluateUpgrade` -> `gearBeats(..., knownOnly = true)` reads the candidate's identified hidden properties through `propertyBundleParts` (`properties.ts:215`): `enchant`, `blessing`, `enchantments`, `affixes` and `artifact` (each `hidden: (_, known) => !known`, so they count exactly when the item is identified), and `unitValue` reads the same through the value hooks (it decides the full-pack drop order in `wantsItem`). `knownList` (`inventory.ts:262`) copies only `unidentified`, `cursed` (when identified) and `enchant` (when identified). So an identified Thorned mail loses its trigger enchantment in memory, `statTotals` stops returning `null` (a trigger makes it `mixed`/unweighable), and the plain mail looks like a clear upgrade. `noticeItems` and `rememberTile` rebuild the entry through the same lossy `knownList`, so standing on the tile never corrects it.

### Reproduction status on this base
Not reproduced on `m55-wave-7` (3ca68d3): `npm run sim -- --seeds 1 --from 8 --dungeon underfold` now ends in a victory at depth 25/25 in 20100 turns, 9 stuck events (first at turn 3872), state hash 15fbb716ad940f. As the item says, the cap only shows when a run's path happens to meet the pile, and Wave 6 changed paths. The bug is therefore proven by code reading plus the item's earlier probe (real mail `wantsItem` false, remembered entry true), and the acceptance test is the hand-built corridor, not seed 8. The seed 8 run stays in the checklist as a smoke only.

### Scope
1. `KnownItem` (`inventory.ts`) gains optional fields for everything `evaluateUpgrade` and `unitValue` read that is hidden until the item is identified: `enchantments`, `affixes`, `artifact`, and `blessed` (the mirror of the existing `cursed`; a blessed identified item gets a bundle and a value multiplier too, and is dropped from memory today). `knownList` copies them only when `isItemIdentified` (the same gate `enchant` and `cursed` already use), cloned with `clonePlain` so memory never aliases the live item.
2. One helper in `inventory.ts` (for example `knownAsItem(k): ItemInstance`) builds the item the AI weighs from a `KnownItem`; `ACT_PICK_UP` uses it in place of its inline object, so a field added later cannot be forgotten in two places. The quest rule (`quests/rules.ts:71`) reads only `def` and is unchanged.
3. No change to `wantsItem`, `evaluateUpgrade`, stuck detection or `engine.ts` (see Questions, 1).

### Edge cases
- **Identify secrecy:** an unidentified item copies none of the new fields (and still copies no `enchant`/`cursed`), so memory holds exactly what the party could read off the item, never the hidden roll. This is checked by a test: an unidentified enchanted item's `KnownItem` has none of the new keys. `wantsItem` already ignores hidden properties of unidentified gear (`knownOnly`), so the remembered and the real unidentified item still agree (both go through the identify gate on def and depth only).
- **Identified later:** memory is a copy and goes stale if the real item is identified while the party is away; it refreshes the next time the tile is in view (`noticeItems` replaces entries of tiles in view). The worst case is one wasted walk, which the on-tile check then settles correctly, and the loop cannot form because standing on the tile refreshes the memory to the real item.
- **Fields the candidate carries that do not matter here:** `chosen` is deleted when an item is dropped (`actions.ts:175`), `kit` and `origin` change no stat, name or value, `identifyTried` and `mix` are consumable/identify bookkeeping read by neither check. Candidate `qty` is already copied. The pack-weight check uses `def.weight` and `qty`, both already in memory.
- A tile holding several items: each `KnownItem` carries its own fields; the `list.find` over wanted items is unchanged.
- Cursed identified items stay unwanted (`isKnownCursed` reads `blessing === 'cursed'`, from `cursed` as today).

### Affected systems
`src/sim/items/inventory.ts` (type, `knownList`, new helper), `src/sim/items/rules.ts` (`ACT_PICK_UP`). Behavior-wise this changes pickup choices (balance-affecting by the project's table: baseline AI decisions), so T0 hashes may move on seeds where a remembered identified item with `enchantments`, `affixes`, `artifact` or a blessing was weighed differently from its real self; if they move, the explanation to record is "remembered items now match the real item", with the moved seeds named. Underfold 20-seed smoke, and the seed 8 smoke above.

### Save impact
`KnownItem` lives in `state.domains.items.known` and is plain JSON, with no schema validation of its entries (nothing in `serialize.ts`, `migrate.ts` or `validate.ts` reads `known`). The new fields are optional, so an old save loads unchanged and its remembered entries simply lack them until the tile is next seen. No migration and no `STATE_VERSION` bump (58 stays) is proposed (see Questions, 2). `snapshot`/`floorItemViews` read only `def`, `qty` and `unidentified` from memory, so the UI view does not change and leaks nothing.

### Tests
- Sim test on a hand-built map (a corridor, a Vanguard, the pack filled to the carry limit, an identified Thorned Riveted mail lying ahead, `enchantments: [{ id: 'enchant.thorned', level: 1 }]`): step about 60 turns; assert no `stuck` event and that the hero does not step back and forth over the pile. Written first; fails on this base.
- Unit tests for `knownList`/`rememberTile`/`noticeItems`: an identified item with `enchantments`, `affixes`, `artifact` and `blessing: 'blessed'` is remembered with them; an unidentified one remembers none of them (secrecy); entries do not alias the live item (mutate one, the other is unchanged).
- Agreement test: for a set of items (plain, thorned, affixed, blessed, cursed, unidentified), `wantsItem` on the real item equals `wantsItem` on `knownAsItem(knownList(item))` with a full and a light pack.
- Save: round trip with the new fields (`serialize` then `deserialize`), and an old-shape save (entries without the new fields) loads and plays on.
- Plus `npm run check`, T0 identity on the Old Delve (20 seeds, `npm run sim -- --seeds 20 --compare origin/main`; expect small movement explained as above, or 0), and an Underfold 20-seed smoke.

## Questions for Nate

Answered 2026-12-16 (Nate took every recommendation): 1 B (declined-tile guard left out, filed as ETH-327), 2 A (no STATE_VERSION bump), 3 B (wide field set via knownAsItem), 4 A (fix the memory copy).

1. **Include the optional "declined tile" hardening (stuck detection gives up on `act.pick_up` and remembers the tile's items as unwanted)?**
   - A. Include it, scoped until the pack changes on that floor (new `AiMemory` field, `engine.ts` change, state shape grows, needs a save check and more tests).
   - B. Leave it out and file it as a separate `idea` item. The memory fix removes the only known cause; stuck detection plus `act.back_off` is already the generic safety net.
   - C. Include it, scoped to the rest of the floor.
   - Recommendation: B. It keeps this item at size S and touches no engine state. A and C add a second, independent mechanism for a loop that has one proven cause, and "until the pack changes" needs careful definition (any pickup, drop or equip). If a different disagreement ever shows up, the new item can be built from a real repro.
2. **`STATE_VERSION`: bump or not?**
   - A. No bump: the fields are optional and nothing validates `known`; old entries refresh when seen.
   - B. Bump to 59 with a no-op migration for the record.
   - Recommendation: A. A bump forces a migration step and a test for no behavior change, and any old save is fully playable as is. The only cost is that a loaded old save may do one wasted walk for a stale entry before the on-tile check refreshes it.
3. **How wide a field set to copy into memory?**
   - A. Only what the item names: `enchantments` and `affixes`.
   - B. Every hidden-until-identified property the weighing and the value read: `enchantments`, `affixes`, `artifact` and `blessed` (plus the existing `enchant` and `cursed`).
   - Recommendation: B. They are the same bug (an identified blessed or artifact piece is also weighed differently from a distance), they follow the same identified-only gate, and the agreement test then covers the whole class, so this does not come back as ETH-319b. Slightly larger memory entries only on identified gear.
4. **Alternative fix: use the real item for the distance check whenever the tile is in view, and keep memory lossy?**
   - A. No: fix the memory copy (this spec).
   - B. Yes: read the live item for visible tiles.
   - Recommendation: A. The design says the AI plans on what it has seen (`inventory.ts` header), memory entries of in-view tiles are refreshed every turn anyway, and B would leave out-of-view entries (the ones the AI walks toward) wrong, which is where the loop starts.

## Log
- 2026-12-15: Created from the ETH-313 review (root cause by the ETH-313 implementer). Left out of ETH-313 on purpose.
- 2026-12-15: Replanned to M5.5 Wave 9 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Seen again in the ETH-137 Underfold smoke (Wave 5): seed 8 on that branch, Ash Kilns floor 11, 392 stuck events. The party keeps stepping onto a Riveted mail with enchant.thorned. act.pick_up declines the real item, act.explore steps off, then pick_up targets the remembered tile again. In the last 1500 steps: back_off 600, explore 521, pick_up 379, 0 kills. The likely cause is the knownList gap in src/sim/items/inventory.ts. A suggested extra guard: mark a remembered entry as declined once the real item underfoot is unwanted.
- 2026-12-16: Moved up from Wave 9 to M5.5 Wave 7 beside ETH-323 (Nate: fix it sooner for better sim insight).
- 2026-12-16: Started. M5.5 Wave 7 (ETH-319 lane A, ETH-323 lane B) on `m55-wave-7`; branch `eth-319-pickup-loop`, worktree `.claude/worktrees/eth-319`. Claude (Sonnet builder, Opus orchestrator). Peer-review priority: Medium.
- 2026-12-16: Spec written (Phase 1). Seed 8 no longer caps on m55-wave-7 (victory, 9 stuck events); root cause confirmed by code.
- 2026-12-16: Questions answered by Nate, all recommendations (Q1 B, Q2 A, Q3 B, Q4 A). The declined-tile guard is ETH-327, not built here.
- 2026-12-16: Built (Phase 2). KnownItem keeps blessed, enchantments, affixes and artifact when identified; knownAsItem builds the weighed item in ACT_PICK_UP. Tests in test/sim/pickupMemory.test.ts (the hand-built corridor fails without the fix).
- 2026-12-16: Checks. npm run check green (soak, headless and runSummary tests timed out only under full-suite load; each passes alone). T0 Old Delve 20 seeds vs 3ca68d3: every aggregate identical, same turns per seed; 4 hashes moved (5, 12, 13, 17) because the memory entries inside the hashed state now hold the new fields, not because a run path changed. Underfold 20 seeds vs 3ca68d3: 16 victories / 4 wipes both sides, 0 caps, stuck events 119 to 117, mean turns -0.2%; 16 hashes moved (remembered identified affixed or blessed items now weighed as the real item, plus the memory fields).
- 2026-12-16: Review follow-ups. The pick-up trace names a remembered target with itemName on knownAsItem (an identified Thorned mail reads as such, unidentified names as before); the old-shape save test now checks that sight refreshes the stale entry.
- 2026-12-16: Done. Opus verified on 1bb01e1: npm run check green (the 5 files that timed out under load pass alone), T0 Old Delve 20 seeds vs 3ca68d3 every aggregate identical, the same 4 hash moves (5, 12, 13, 17) from the memory fields. Fresh review: no important findings. PR to `m55-wave-7`.
