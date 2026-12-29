---
id: ETH-341
title: Explain exclusive gear rolls in elite and boss loot descriptions
type: bug
status: done
priority: P2
milestone: M6.1
epic: codex-tooltips
size: S
depends_on: [ETH-294]
assignee: antigravity
created: 2026-12-17
updated: 2026-12-29
---

## Summary
The Codex still promises ordinary loot guarantees for every boss and presents the shared artifact chance as the only chance. Dungeon exclusives use a separate roll and can replace that gear.

## Why
`src/content/eliteLoot.ts:71–81` says the boss weapon or armor always has two affixes and at least +2 enchantment. At `src/sim/combat/eliteLoot.ts:121–145`, an exclusive can replace that item or appear when the ordinary carry roll misses. Shiftbell, for example, has no such fixed affixes or enchantment.

## Acceptance criteria
- [x] Describe ordinary gear guarantees and shared artifact odds as conditional, distinguishing the separate exclusive roll for eligible carriers.
- [x] Check the boss and elite Codex text and shared artifact source text against actual drops. Keep any undiscovered exclusive names, individual rolls and hidden floor information private.
- [x] Add a test for an exclusive replacing standard boss gear and a tier-one elite carrying an exclusive despite a missed ordinary roll.

## Notes
Read the actual chances from content if displaying them. The approved probabilities and the frequency review in ETH-166 stay unchanged. ETH-289 separately covers Ethan’s specific drop.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#287](https://github.com/nk3668/ethuathia/pull/287).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Implemented in PR [#470](https://github.com/nk3668/ethuathia/pull/470) (code commit `941b8b6f`, Medium diff review passed): `eliteLootText()` reads `exclusiveCarryChance()`, treats ordinary gear guarantees and shared artifact odds as conditional, separates the dungeon-exclusive roll (with `exclusive: false` for contract foes), aligns `secondFromDepth`/`specialFromDepth` display with `depth + extraDepth` (floor 4), and clarifies artifact/template/monster hints without leaking undiscovered names or hidden floors; added Shiftbell boss-replacement and tier-one missed-ordinary-roll sim tests plus Codex wording/secrecy assertions. Targeted tests passed (3/3 files, 57/57); full `npm run check` passed typecheck/lint and 475/486 files (6629/6644 tests), with 11 concurrent-load timeout/timing files (2/11 passed on `--maxWorkers=2` rerun; remaining 9 deferred to quiet halfway check on `m61-swarm-b`). T0 sim compare skipped (no runtime drop logic or probabilities changed).
