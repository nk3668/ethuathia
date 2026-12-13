---
id: ETH-264
title: Include sleeping monsters in area effects and targeting previews
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4.1
epic: ui-shell
size: M
depends_on: [ETH-206, ETH-097]
created: 2026-12-12
updated: 2026-12-13
---

## Summary
Include sleeping monsters in hostile area effects and show the same targets in the possessed targeting preview. Protect fellow adventurers from friendly fire.

## Why
With only a sleeping enemy inside Taunt’s radius, the preview allows confirmation and lists one target. The simulation finds zero eligible targets and rejects the cast.

## Acceptance criteria
- [ ] Allow Taunt against sleepers alone. Include every monster in the valid area, awake or asleep, for caster-centered effects and enemy-centered splash. Check mixed groups, radius boundaries and caster sight. Hostile effects spare fellow adventurers.
- [ ] Match the preview to resolution and identify visible sleeping targets with a visual cue that works without color. Confirm normally without a second prompt.
- [ ] Warn about cast noise when visible sleepers are within noise range of the impact. Reveal no hidden monsters and consume no randomness in the preview.
- [ ] Disable confirmation and explain why when an immediate cast has no valid targets. Keep targeting open and spend no resources. Preserve direct attacks on sleepers and valid empty-tile zone placement.
- [ ] Keep ordinary AI threat selection and stealth behavior intact. Verify a resolved area cast includes sleepers even when the AI chose an awake primary target.

## Notes
The review covered PRs #188, #220 and reproduced this on `m54` at `ddc6f08`. Start with [src/ui/input/targetEval.ts](../../src/ui/input/targetEval.ts).

## Review decisions
1. **All monsters in the area.** Sleep grants no immunity, including to Taunt. Keep existing range, sight, terrain and resistance rules. Separate the AI's choice to engage from the list of actors affected by a cast. See [combat rules](../../src/sim/combat/rules.ts) and [area targeting](../../src/sim/abilities/targets.ts).
2. **Visual cue.** Proposed presentation pending visual review. Retain the existing map `z` and affected ring, use a contrasting color for targeted sleepers, and label them asleep in the targeting HUD. Treat sleep as information, without a confirmation prompt.
3. **B.** Show a generic noise warning for currently visible sleepers at risk. Distinguish possible noise wakes from direct effects. Preserve [ETH-261](../combat-items/ETH-261-ground-zone-alerts.md) for zone pulses.
4. **A.** Explain a genuinely empty target set and disable confirmation. An all-sleeping group is a valid target.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 2 (ETH-263 and ETH-264).
- 2026-12-12: Nate chose all monsters in the area except fellow adventurers, a visual sleep cue, generic noise warnings and disabled confirmation for invalid casts. Scope includes simulation behavior and preview parity. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 2 on `m541`. Nate will review the item spec before implementation.
- 2026-12-13: Nate requested parallel specs for M5.4.1 Wave 2 (ETH-263 and ETH-264). Codex claimed ETH-264 on `m541-eth-264` in `.claude/worktrees/m541-eth-264`, targeting `m541` at `abbdc2f`. Awaiting spec approval before implementation.
