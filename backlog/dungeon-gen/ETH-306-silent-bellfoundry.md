---
id: ETH-306
title: Add the Silent Bellfoundry and its protective ward
type: feature
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376]
created: 2026-12-14
updated: 2026-12-23
---

## Summary
Add the Silent Bellfoundry and its protective ward.

## Why
Let the party risk waking the sentinels for protection that can last beyond the section.

## Acceptance criteria
- [ ] Ringing the bell wakes remaining sentinels, grants guaranteed currency and shields each survivor once. Keep an exit open.
- [ ] A ward of 25% of each survivor's maximum HP at activation (proposed amount). It absorbs damage over multiple hits until depleted or run end. Excess damage reaches HP. It never heals HP or regenerates with healing.
- [ ] It **blocks damage only** (Nate, 2026-12-14): statuses and on-hit effects still land. It **stacks with Warded**: both absorb. Reuse existing shield handling where possible. Show remaining absorption separately from HP, and add Codex entries for the section, its chart and the ward.
- [ ] Test partial hits, overflow, healing, floor transitions, reloads and a second visit. Ringing cannot refresh the reward.
- [ ] Its own themed gate (ETH-303): tall bronze doors cast with silent bells.
- [ ] Add two outcomes to ETH-116's set: a ward sized by maximum HP that lasts until the run ends (a status of its own, so it stacks with Warded), and waking the monsters of an area.
- [ ] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; the ward blocks damage only and stacks with Warded.
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 15. Also depends on ETH-376, split from ETH-303.
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. Specs still need Nate's approval, and the PR to `main` waits for Nate.
