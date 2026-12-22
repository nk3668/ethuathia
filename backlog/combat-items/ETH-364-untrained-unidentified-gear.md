---
id: ETH-364
title: Stop auto-equip risking a curse for unidentified gear the wearer is untrained with
type: bug
status: done
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-361]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
An adventurer puts unidentified gear they are not trained with into an empty slot at half its bonuses, risking a curse that locks the slot for a weak item.

## Why
The identify gate compares the known gain with a margin for curse risk, and the half-strength gain of a deep piece can still clear it. Example from the ETH-361 build: a Vanguard puts on an unidentified Fathom cleaver.

## Acceptance criteria
- [x] The spec decides when an untrained, unidentified piece is worth an empty slot, and a test covers each case.
- [x] Identified gear and gear the wearer is trained with behave as before.
- [x] A held item has a log line with the reason, and hidden properties are never read.

## Spec (Nate, 2026-12-22)
Gear that is both unidentified and untrained for the wearer may go only into an **empty slot**, under the identify gate as it is today. It never replaces worn gear, and that includes a change of weapon kind for the Range pick.
- The hold has a reason naming the item, the training shortfall and the worn piece. A known Scroll of Identify in the pack still holds the item first ("can wait").
- An untrained, unidentified weapon that can't go on doesn't count as the Range pick's weapon being available, so it doesn't block upgrades of the other kind.
- Once identified, the item is judged as before. The player can still order it on by hand.
- [ETH-280](ETH-280-gear-first-untrained-identify-deadlock.md) is built in the same PR.

## Notes
Options for the spec: never auto-equip such a piece, ask for a larger margin, or keep today's behavior for a slot that would otherwise stay empty. ETH-280 covers a related deadlock with the Gear first identify order; check both together. Peer review: High (AI decisions).

## Log
- 2026-12-21: Filed at Nate's request from the ETH-361 build (M5.6 Wave 2). Not placed in a wave.
- 2026-12-22: Placed in M5.6 Wave 9 with ETH-280. Nate chose the empty-slot rule. Started on `eth-364-untrained-unidentified` from `m56-wave-9`.
- 2026-12-22: Built on `eth-364-untrained-unidentified`: unidentified gear the wearer is untrained with goes only into an empty slot, with a held reason; `passesIdentifyGate` applies the same rule to the main hand. ETH-280 is in the same branch.
- 2026-12-22: 20 seeds each against `eb526f82`. Both Old Delve cohorts are identical (every state hash). Underfold `uf_ready`: 11 seeds changed, wins 18 to 16, stuck events 19 to 26, Trophies 16,884.4 to 15,789.8. This follows from the rule: in seed 19 the old code put an unidentified Catacomb kite (it proved to be +2 Hardy) over the Reaver's Round shield on floor 15, and the new rule holds it. The rest is fights playing out differently afterwards. No tuning here; it goes to ETH-299 and ETH-360. 4,078 tests, typecheck and lint pass.
- 2026-12-22: Done in PR [#337](https://github.com/nk3668/ethuathia/pull/337) into `m56-wave-9`.
- 2026-12-22: Nate asked the orchestrating Claude session to review the wave PR [#341](https://github.com/nk3668/ethuathia/pull/341) and merge it, so there was no Codex or Gemini review. That review of b90e6077 found no blockers.
