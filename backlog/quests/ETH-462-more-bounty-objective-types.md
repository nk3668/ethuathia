---
id: ETH-462
title: Expand bounty board and found bounty objective types
type: feature
status: in-progress
priority: P2
milestone: M6.2
epic: quests
size: M
depends_on: [ETH-029, ETH-030, ETH-114]
created: 2026-12-28
updated: 2026-12-30
---

## Summary
Widen the objective variety for board bounties (ETH-029) and dungeon-found bounties (ETH-030) beyond the initial five shapes (monster kills, drinking from fountains, spotting traps, reaching a floor depth, and crossing a stratum or route type).

## Why
Raised during the M6 milestone review (ETH-428, 2026-12-28). Although M6 ships 54 bounties across `bountyDefs.ts` (24 board) and `foundBounties.ts` (30 found), most feel like variations on the same five tasks. Adding combat-style, exploration, and risk-flavored objectives makes the rotating 3-slot bounty board stay interesting across longer play.

## Acceptance criteria
- [ ] Add at least 3 new bounty objective shapes (candidates: slay elites or a stratum mini-boss, clear a Reach, disarm traps, finish with an Omen or mid-run curse active, or finish without a party death)
- [ ] New board bounties preserve Codex-met gating (`metBounty`) and Omen refusal checks (`bountyRefusal`)
- [ ] Objective descriptions, progress pills, Run Summary, and Run History never leak hidden dungeon depth or unrevealed floors
- [ ] Deterministic board rotation (`bountyBoard`) and Rematch parity remain intact

## Notes
- Scope which new objective shapes fit `M6.2` vs. waiting for `M7` (Lineage) or `M8` (Deities/Conducts) during spec approval.
- Consider pairing with `ETH-437` (*Rats in the stores* supply) if touching Old Delve kill bounties.

## Log
- 2026-12-28: Filed during the M6 milestone review (ETH-428) for M6.2 at Nate's request.
- 2026-12-30: Planned for M6.2, wave 1, Codex's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Codex claimed ETH-462 on eth-462 in .claude/worktrees/eth-462, M6.2 wave 1 (m62-wave-1, Codex items ETH-469 and ETH-462). Spec only until approval.
