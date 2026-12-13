---
id: ETH-278
title: "Attribute Barbed monster trigger.struck kills to the monster"
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4.1
epic: combat-items
size: S
depends_on: [ETH-052]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Remove the !state.party.includes(actor.id) guard on TRIGGER_STRUCK killActor calls so Barbed monster kills credit the monster.

## Why
When `ETH-130` added `Thorned`, `src/sim/combat/strike.ts:164` guarded `killActor` after `TRIGGER_STRUCK` with `!state.party.includes(actor.id)`. Later, `ETH-052` added `template.barbed` (`src/content/eliteTemplates.ts:12-24`) with `trigger.struck` dealing 1 damage to adjacent melee attackers. When a Barbed monster's retaliation kills an adventurer, `killActor` is skipped, no `killed` event is emitted, and `death.ts` falls back to `"is killed by barbed"` instead of naming the monster.

## Acceptance criteria
- [ ] Remove `!state.party.includes(actor.id)` from `src/sim/combat/strike.ts:164` so `killActor` runs symmetrically when `trigger.struck` kills a party attacker.
- [ ] Add a regression test verifying `killed`, `fell`, and killer attribution when an adventurer dies attacking a `template.barbed` monster.

## Notes
Source: PR #224 (`ETH-052`, finding `S8-01`).
- Files: `src/sim/combat/strike.ts:161-166`, `src/content/eliteTemplates.ts:12-24`, `src/sim/combat/death.ts:90-115, 188-220`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
- 2026-12-13: Codex claimed ETH-278 for M5.4.1 Wave 4 (ETH-278 and ETH-276) on m541 at 3d3bd92, branch m541-eth-278 in .claude/worktrees/m541-eth-278. Nate requested parallel work with Gemini's Wave 3 and approved GPT-6.2 Sol for both specs. Awaiting spec approval before implementation.
