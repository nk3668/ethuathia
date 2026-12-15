---
id: ETH-232
title: Caves floor type - cellular-automata caves in two sizes
type: feature
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
assignee: codex
depends_on: [ETH-006, ETH-229]
created: 2026-12-08
updated: 2026-12-14
---

## Summary
Add `floor.caves` (72x36) and `floor.caves_vast` (100x50) built from a new `gen.cave` GenStep: random fill, cellular-automata smoothing, keep the largest region, carve loop links, publish pockets as rooms. Used by the Mycelial Warren and the Petrified Grove.

## Why
`CLAUDE.md` section 6 (floor variety). Every floor is `floor.halls` today, so a theme only changes the monsters. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10). Flooded halls and the fortress are ETH-249 and ETH-250.

## Acceptance criteria
- [x] `gen.cave` and the two floor defs are data in `src/content/floors.ts`, validated at load time, always connected; stairs on the two farthest ends by walking distance; no doors.
- [x] Pockets (flood-filled regions of 30 to 120 tiles) are published as rooms so threat-budget encounters, patrols and group engagement keep working.
- [x] Knobs exposed as data so a stratum can tune its cave: initial wall share, smoothing passes (openness), minimum pocket size, loop links and pocket count target.
- [x] Exploration and stuck detection work: a smoke run on each size shows no new stuck or turn-cap runs. Check the map canvas fit at 100 columns.
- [x] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Approved spec (Nate, 2026-12-14)
Winding Hollows (72x36) has winding passages between hollows. Stonewild Caverns (100x50) has broad clearings around pillars. Use the approved Codex descriptions. ETH-138 and ETH-251 assign them to strata.

- Seed `gen.cave` with 46% / 43% walls, 4 / 5 smoothing passes, 12 / 20 target pockets and 3 / 6 links. Validate those controls and the minimum pocket size. Keep solid borders, the largest connected region, extra routes, bounded retries and deterministic fallback. Use exact walking distance for the stairs.
- Flood-fill disjoint pockets of 30 to 120 tiles. Use real pocket membership for placement and safe interior rectangles for saved references. Keep hall behavior and the save format. Use existing terrain, encounters, patrols, fountains, caches and loot. No doors or difficulty changes.
- Check fixed seeds, fallback, placement, group engagement, exploration and return travel. Smoke 20 seeds per size with the ETH-230 caps (1,300 and 2,400), compare 20 Old Delve seeds to the item base and inspect both cameras at 100 columns.
- First-arrival writing is tracked separately in [ETH-316](ETH-316-the-stone-remembers.md).

## Notes
- 2026-12-10 split: this item is "232a" on the page; the flooded halls ("232b") are ETH-249 and the fortress and wide halls ("232c") are ETH-250.

## Log
- 2026-12-08: Created in M5 planning with Nate (M5.5).
- 2026-12-10: Re-scoped to caves only by the M5.5 split with Nate (flooded halls and fortress/wide halls became ETH-249 and ETH-250). Title, summary and acceptance criteria rewritten.
- 2026-12-14: Nate approved the spec and separate discovery idea. Codex started M5.5 Wave 1 on `m55-wave-1` at `38ceab7`, branch `m55-eth-232`, worktree `.claude/worktrees/m55-eth-232`. ETH-254 follows in the Codex lane. Claude owns ETH-230.
- 2026-12-14: Implemented the approved parameters with exact eight-way stair distance and four layout attempts before fallback. Saved references contain safe rectangles. Return waves recover pocket tiles from the terrain. No migration.
- 2026-12-14: Old Delve T0 against `38ceab7` matched 20/20 hashes. In temporary two-floor dungeons with the fresh headless party, Recover the relic, normal monsters and Old Delve encounters, seeds 1–20 per size all returned victorious. No stuck events, floor overstays or run caps. Latest first descent was turn 423 for Winding Hollows and 773 for Stonewild Caverns, using ETH-230’s 1,300 and 2,400 caps. Mean walkable area on the first floor was 1,292 and 3,336 tiles.
- 2026-12-14: Edge dev check with a revealed 100×50 snapshot at 1440×960 and 900×800. Whole floor fit at 7×12 and 6×10 pixels per tile. Follow kept the adventurer visible. No horizontal overflow or console errors. Extended 200-seed checks remain on hold.
- 2026-12-14: [PR #257](https://github.com/nk3668/ethuathia/pull/257) targets `m55-wave-1`. `npm run check` passed all 3,308 tests in 271 files after preserving hall registration order and updating the generation-step test. Self-reviewed the published diff at `652cdff` against `38ceab7`, including placement, return waves and save boundaries. No actionable findings, remote comments, threads or CI checks. Awaiting independent review. ETH-254 follows. Wave 2 (ETH-249, ETH-313, ETH-250 and ETH-295) stays unclaimed.
- 2026-12-14: Independent review by Claude (Codex hit its usage limit): approved, no blockers (PR comment). Merged `m55-wave-1` (ETH-230, 9d6999e) into the branch: kept both floor sets and both surge imports, dropped the now-unused `runDungeon` import, Next ID ETH-317. After the merge: `npm run check` green (headless, runSummary, workerHost and soak timed out under load and passed run alone), T0 20/20 identical against 9d6999e. Merged into `m55-wave-1` via [PR #257](https://github.com/nk3668/ethuathia/pull/257) on Nate's go-ahead. Item done.
