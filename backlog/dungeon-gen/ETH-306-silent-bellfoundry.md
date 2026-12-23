---
id: ETH-306
title: Add the Silent Bellfoundry and its protective ward
type: feature
status: in-progress
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376, ETH-387]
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

## Spec (approved by Nate, 2026-12-23)
- **Type:** `section.silent_bellfoundry`, 44x16 beside the smallest floor to 60x22 beside the largest. The Bellfoundry Plans chart already names it.
- **Layout:** two casting halls joined by one wide gap, with casting moulds as scenery. The entrance is in the first hall, and the bell stands against the far wall of the second, so every sentinel is between the bell and the way out. There is no second exit.
- **Sentinels:** eight, multiplied by `draft.scale`, in pairs along both sides of the halls. A new monster, `monster.bell_sentinel` (Nate), found only here and scaled to the floor's Danger with ETH-387's helper.
- **Dormant (Nate):** a sentinel wakes only when the bell rings or when it takes damage, which also wakes its partner. Footsteps and nearby fights never wake it. The party's AI leaves dormant sentinels alone, as it does other sleepers; Ambusher still strikes first.
- **Bell:** used once, from an adjacent tile. In this order it pays 8 Fragments, wards every living member on the floor, then wakes every sentinel still standing and alerts them to the ringer.
- **Bell ward:** a new status, `status.bell_ward`, worth 25% of the member's maximum HP when the bell rings (rounded, at least 1). It has no duration: it lasts until spent or the run ends, through stairs and floor changes, and nothing refreshes it.
- **Blocks damage only:** today a blow fully absorbed by Warded also skips its on-hit effects. A blow that the bell ward fully absorbs still lands them, and still counts as being struck. A blow Warded absorbs alone keeps today's rule.
- **Order:** Warded absorbs first, because it runs out by itself.
- **UI:** the HP bar already draws absorption apart from HP and adds both pools together. The status tooltip shows what is left of each, and says "until spent" where other statuses show turns.
- **New outcomes:** `bellWard` (percent of maximum HP) and `wake` (every dormant monster of the section).
- **Reserved names and glyphs:** `feature.bell_doors` `Ø` sealed and `ø` open, `feature.silent_bell` `¢`, `feature.casting_mould` `×`, `monster.bell_sentinel` `I`. Check that the bundled font has each.
- **Save impact:** none expected, since the new fields are optional. No `STATE_VERSION` bump.
- **Tests:** partial, exact and overflowing hits; both wards at once; on-hit effects through each ward; healing; stairs; reload before and after ringing; a second visit; a member who is down or on another floor gets no ward; ringing with none, some and all sentinels killed; walking the halls and fighting inside them wakes nobody; every stance on one seed.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Claude review with Nate: moved to M5.6; the ward blocks damage only and stacks with Warded.
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 15. Also depends on ETH-376, split from ETH-303.
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. Specs still need Nate's approval, and the PR to `main` waits for Nate.
- 2026-12-23: Spec drafted. Nate decided: sentinels wake only from the bell or damage, and they are a new monster scaled to the floor.
- 2026-12-23: Spec approved by Nate. To be built on `eth-306-silent-bellfoundry`, from `m56-wave-15`, once ETH-387 is merged there. Sonnet builder, Opus review. Peer review: High, waived for this wave's item PRs (above).
- 2026-12-23: Started on `eth-306-silent-bellfoundry`, from `m56-wave-15` with ETH-387 (#361) merged; worktree `.claude/worktrees/eth-306`.
