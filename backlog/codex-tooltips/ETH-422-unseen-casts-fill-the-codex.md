---
id: ETH-422
title: Stop abilities used out of sight filling in their Codex entries
type: bug
status: ready
priority: P2
milestone: M6.1
epic: codex-tooltips
size: S
depends_on: []
assignee: antigravity
created: 2026-12-25
updated: 2026-12-28
---

## Summary
When a monster uses an ability where nobody in the party can see it, the ability's Codex entry is still marked as used and opens up.

## Why
The Codex should fill in from what the party has seen (`CLAUDE.md` §8). An entry can name monsters that use the ability, so it may reveal one the party hasn't met.

## Acceptance criteria
- [ ] An ability used by a monster out of the party's sight discovers nothing.
- [ ] The same goes for abilities that trigger by themselves (`abilityTriggered`).
- [ ] What the party uses, and what it sees used, is discovered as now.
- [ ] A test covers each case with the events a real cast sends.

## Notes
`discoveries.abilityUsed` in `src/sim/combat/index.ts` marks every ability it is told about, and `runCast` in `src/sim/abilities/cast.ts` sends the event whether or not the caster is seen. ETH-416 fixes this for Hatch only. Decide what the player should learn when an adventurer is hit by a spell from a caster nobody sees.

## Log
- 2026-12-25: Found in the review of ETH-416. It predates that item.
- 2026-12-28: Planned for M6.1 swarm B, Gemini's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate.
