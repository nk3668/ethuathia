---
id: ETH-218
title: "Talent mechanics: conditional modifiers, self would-fall, kill hooks that cut cooldowns, and status removal"
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-212]
created: 2026-12-05
updated: 2026-12-05
---

## Summary
Builds, once, the four shared mechanics that the five talent-tree items need, each with one test-only bundle and no tree content:
- **A conditional modifier** in the talent bundles: a bonus that holds only against a foe with a given status, while the holder's own HP is below a share, or while wielding a given weapon family.
- **A self would-fall trigger:** ETH-037's ally-would-fall trigger, with the holder as the one saved.
- **A kill hook that cuts cooldowns:** each kill takes N turns off named abilities' cooldowns.
- **Status removal:** one effect kind that removes listed statuses, or all helpful or all harmful ones.

## Why
Nate (2026-12-05), in the rest-of-M4 plan. These mechanics were planned inside ETH-200 (the first three) and ETH-201 (status removal), which made ETH-201 to ETH-204 wait for ETH-200, and ETH-200 itself waits on ground zones (ETH-209). Built here first, the tree items become mostly content and can run side by side, and ETH-200 waits only on ETH-209 for Banner of the Guild.

Who uses each mechanic (design page, "New mechanics"):
- Conditional modifier: Bully and Ringing Blows (Vanguard); Sharpened Focus, Knife Work and Opportunist (Outrider); Carver, Pain Fuels, Rout and Prey on Fear (Reaver); Triage and Malice (Lorekeeper); Fuel the Blaze (Mistcaller).
- Self would-fall: Unyielding (Vanguard), Undying Rage (Reaver).
- Kill hook that cuts cooldowns: Breaker's Rhythm (Vanguard), Relentless (Reaver).
- Status removal: Escape Route (Outrider), Unravel (Lorekeeper), Purify and Cleansing Spring (Mistcaller).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate). It covers the data shape of each mechanic, how each one reads in tooltips, the Codex and the log, and the open points below.
- [ ] **Conditional modifier:** one mechanism in the talent bundles (`src/content/bundles.ts`), not one per node. It covers three conditions: the foe has a status, own HP is below a share, and the wielded weapon family. Combat reads it at the point of the hit, and the tooltip states the condition ("+1 damage against Stunned foes").
- [ ] **Self would-fall:** it reuses ETH-037's `allyWouldFall` interception. Once a floor (or on a cooldown) it leaves the holder at 1 HP and can apply a status (Undying Rage: Berserk). It catches any lethal damage, damage-over-time ticks included (Nate, 2026-12-04, for Last Bastion). Its order against Ward absorb, Guard redirect and an ally's Last Bastion is set and tested.
- [ ] **Kill hook that cuts cooldowns:** on a kill by the holder, it cuts named abilities' cooldowns by N per rank, never below 0. It reads cooldowns through the single resolver as ETH-212 leaves it, so the `combat.abilities` invariant still holds.
- [ ] **Status removal:** one `Effect` kind that removes a list of status ids, or every helpful or every harmful status, from the target. Removal logs and shows in the trace. A "has a helpful status" use-when clause is not part of it (ETH-203 adds that).
- [ ] Each mechanic has a test-only bundle or ability, and sim tests with a fixed seed and a hand-built map. No shipped content uses them yet.
- [ ] §11.6 guards extended for the new `Effect` kind and any new trigger (`docs/ARCHITECTURE.md` §11.6).
- [ ] T0 identity check: no content uses the mechanics yet, so 0 differences apart from any `STATE_VERSION` bump. `npm run check` green.

## Notes
- **Open for the spec:** whether the self would-fall is limited per floor or by a cooldown (the design page uses once a floor for Unyielding and cd 80 for Undying Rage, so both may be needed); whether one modifier can hold several conditions (all must hold) or exactly one; and the order of the would-fall checks (own save before an ally's Last Bastion is the proposal).
- The tree items stay the owners of their own small hooks (Long Draw, Trailwise, Lay of the Land, Measured Breath, Lore of Things, Foreseen), and ETH-203 keeps MP restore, its own cooldown cut effect and its two use-when clauses.
- Owner: Claude (a Sonnet subagent), wave 2 of the rest-of-M4 plan, after ETH-212.

## Seams
- **The Effect union in `src/content/bundles.ts` and `src/sim/stats/effects.ts`:** ETH-209 (ground zones, Gemini) adds a zone kind at the same time. Add status removal as its own member and `runEffect` case. Whichever PR lands second merges main and keeps both.
- **`src/sim/abilities/{triggers,state}.ts`:** ETH-212 changes `interceptFall` and the cooldown invariant first. Build on its version.
- ETH-200 to ETH-204 consume all four mechanics. Keep the content shape simple enough that a tree node is one line of data.

## Log
- 2026-12-05: Created from the rest-of-M4 plan (Nate): split out of ETH-200 and ETH-201 so the tree items can run in parallel.
