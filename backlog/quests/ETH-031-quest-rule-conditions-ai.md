---
id: ETH-031
title: How strongly the party chases contract and bounty targets
type: feature
status: idea
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-024, ETH-029, ETH-114]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
Makes the baseline AI weigh contract and bounty targets when it picks a goal, and lets the player change that with a named tactics option.

## Why
Lets the player decide how much the party chases bounties versus the contract. See `CLAUDE.md` §5.2 and §6 (Quests).

## Acceptance criteria
- [ ] A named tactics option sets how much the party goes out of its way for bounties, with Codex and tooltip text. The player never writes if-then logic, and it is valid with every other option
- [ ] The baseline gives contract targets high weight and bounty targets light weight while exploring
- [ ] The trace explains when a goal was chosen because of a contract or bounty
- [ ] Sim tests with a hand-built map cover the baseline and the option

## Notes
- Settle in the spec: which axis the option belongs to (a stance, a habit or a party setting) and whether the Library unlocks it.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M3 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 4, beside ETH-053 (Nate approved the wave plan).
- 2026-12-25: Rewritten for tactics and retitled: the rules editor this item assumed was replaced by named options in M3 (`CLAUDE.md` §5.2). `contract complete` already exists as an internal condition.
