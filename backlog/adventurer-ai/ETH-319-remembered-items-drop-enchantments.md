---
id: ETH-319
title: Remembered items drop enchantments and affixes, so a full-pack adventurer loops on act.pick_up
type: bug
status: in-progress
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

## Log
- 2026-12-15: Created from the ETH-313 review (root cause by the ETH-313 implementer). Left out of ETH-313 on purpose.
- 2026-12-15: Replanned to M5.5 Wave 9 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Seen again in the ETH-137 Underfold smoke (Wave 5): seed 8 on that branch, Ash Kilns floor 11, 392 stuck events. The party keeps stepping onto a Riveted mail with enchant.thorned. act.pick_up declines the real item, act.explore steps off, then pick_up targets the remembered tile again. In the last 1500 steps: back_off 600, explore 521, pick_up 379, 0 kills. The likely cause is the knownList gap in src/sim/items/inventory.ts. A suggested extra guard: mark a remembered entry as declined once the real item underfoot is unwanted.
- 2026-12-16: Moved up from Wave 9 to M5.5 Wave 7 beside ETH-323 (Nate: fix it sooner for better sim insight).
- 2026-12-16: Started. M5.5 Wave 7 (ETH-319 lane A, ETH-323 lane B) on `m55-wave-7`; branch `eth-319-pickup-loop`, worktree `.claude/worktrees/eth-319`. Claude (Sonnet builder, Opus orchestrator). Peer-review priority: Medium.
