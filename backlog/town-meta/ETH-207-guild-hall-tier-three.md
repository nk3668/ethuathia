---
id: ETH-207
title: Guild Hall Tier III - its tier quest and the Training Grounds node that opens talent trees
type: feature
status: in-progress
priority: P2
milestone: M4
epic: town-meta
size: M
depends_on: [ETH-170, ETH-172, ETH-087]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
The Guild Hall gets a Tier III: a tier gate opened by a harder Guild Hall quest, and the *Training Grounds* node, which opens the class talent trees (ETH-088). Mastery XP banks before then, and the points wait.

## Why
Nate (2026-11-24): talent trees are opened through the town; they belong in the building trees too. ETH-088 puts *Training Grounds* in a Guild Hall Tier III, which doesn't exist yet. Building tiers open through a harder quest in the building's theme once 50% of its available nodes are bought (`CLAUDE.md` §4, ETH-170).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the tier quest, the node's row, column and cost, and any other Tier III nodes
- [ ] A third `tierGates` entry on the Guild Hall (`src/content/town/guildHall.ts`), opened by a new tier quest in `src/content/buildingQuests.ts` themed on the guild (as *The Long Muster* opens Tier II). The quest is offered at the usual `TIER_QUEST_SHARE`.
- [ ] **Training Grounds**, id `upgrade.training_grounds` (pinned now: ETH-088 gates the talent screen on owning it). A one-rank capability node. Until ETH-088 merges, its tooltip says it opens the class talent trees, and owning it has no other effect.
- [ ] Tier III leaves room for later nodes (e.g. a numeric node sharing the tier with the capability, per `CLAUDE.md` §4); fill them only if the spec agrees.
- [ ] `checkUpgradeTrees` and `checkQuestDepths` still pass; the pacing harness (`--pacing`) reports Tier III. Codex, tooltip and log text for the quest and the node.
- [ ] Tests for the gate and the quest. T0 identity check (a fresh profile can't reach Tier III), so 0 hash diffs.

## Notes
- Gemini's ETH-088 reads only the node id. Keep the id stable.

## Log
- 2026-12-04: Created from the M4 plan with Nate, so ETH-088 has its gate.
- 2026-12-04: Started (wave 2 of M4), branch `eth-207-guild-hall-tier-three`. A Sonnet agent writes the spec first for Nate's spec gate.
