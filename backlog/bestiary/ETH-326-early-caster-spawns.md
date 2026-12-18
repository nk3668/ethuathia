---
id: ETH-326
title: Let caster monsters spawn on Danger 1 to 3 floors
type: feature
status: done
assignee: codex
priority: P1
milestone: M5.5
epic: bestiary
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-17
---

## Summary
Give both dungeons an ordinary caster encounter below Shield & Bolt (Danger 4). Measure the impact on new adventurers separately from hand-placed guards and later spawns.

## Why
Found in ETH-138 (Wave 6): the Threadlurker (a caster at Danger 2 to 7) spawned 0 times in 20 Underfold seeds, and so did the mire toad (a caster at Danger 1 to 5, the Warren's Cisterns foreshadow edge spawn). The dustcap and lantern cap barely appear outside guards for the same reason. ETH-138 made the Threadlurker a skirmisher with its own rules to work around it. Nate (2026-12-16): "let casters spawn earlier and see what happens." Design: `docs/DIFFICULTY_PHILOSOPHY.md` (Danger bands, squads), `CLAUDE.md` §1 (readable risk).

## Approved spec
- Add Lone Caster (`squad.lone_caster`), weight 1, one caster slot, no patrols. Limit it to Danger 1 through 3 so beginners can meet a single ranged foe before facing protected casters and deeper squad selection stays intact.
- Give squad blueprints a validated optional inclusive `maxDanger`. Use the same eligibility filter in the registry and the encounter picker, including cache and surge callers. Preserve budget, ecology, template and fallback rules.
- Only mire toads qualify at Danger 1 and 2, even with the Warren's 0.3 weight. Dustcaps and lantern caps join at Danger 3. Keep the Threadlurker a skirmisher. No save or UI changes.
- Test schema, boundaries, real room spawns in both dungeons, seeded replay, patrol exclusion and existing safety and density checks. Compare fresh solo seeds 1 through 20 per dungeon against the wave base, separating initial ordinary spawns from guards. Check actual death floors and killers, wins, wipes, depth, stalls and caps. Leave broad tuning to ETH-166.

## Acceptance criteria
- [x] Caster-role monsters with Danger reaching 1 to 3 can spawn on those floors in both dungeons: for example `squad.shield_and_bolt` down to minDanger 2 or 3, or a new small "lone caster" or "caster with escort" blueprint from Danger 1. The spec picks one and says why.
- [x] Spawn counts measured before and after for the affected monsters (mire toad, dustcap, lantern cap, and any other caster whose window starts below 4), on the Old Delve and the Underfold.
- [x] This changes the Old Delve on purpose: T0 is expected to fail; record the hash diffs, the spawn changes and a short smoke on both dungeons (wins, wipes, early-floor deaths) for Nate to judge. Party at level 1 against a ranged caster on floor 1 is the risk to watch.
- [x] Codex, tooltip and log text need no change unless a new blueprint name is shown somewhere.

## Notes
- ETH-138's mire toad edge spawn uses the existing ecology.
- The Threadlurker stays a skirmisher (its own rules); revisit only if Nate wants it back as a caster.
- ETH-321 shipped in Wave 8 (#284). ETH-326 is the only Wave 11 item.

## Log
- 2026-12-16: Created on Nate's word from the ETH-138 Threadlurker finding.
- 2026-12-17: Nate assigned M5.5 Wave 11 (ETH-326 only) to Codex. Started `eth-326-early-caster-spawns` in `.claude/worktrees/eth-326` from `m55-wave-11` at b9199e5. No dependencies or competing claims.
- 2026-12-17: Nate approved the implementation plan and confirmed Lone Caster at Danger 1 to 3, weight 1. High review priority for shared encounter generation and changed seeded outcomes. Nate waived independent review for the item and wave PRs because no peer AI is available, authorizing merge after self-review and verification.
- 2026-12-17: Built in 461b696. Updated the harness fixtures in 31f2fe6. Seed 1 now takes 909 steps, exceeding the test's old 900-step ceiling. The extension test leaves the last fifth of a full run for the extension. Seed 5 no longer produced a stuck event in three floors with two adventurers, so the report test covers solo seed 2's event on turn 698. All original assertions remain. No runtime budget or stuck-detection changes.
- 2026-12-17: Opened [#296](https://github.com/nk3668/ethuathia/pull/296) into `m55-wave-11` for self-review. High priority confirmed. `npm.cmd run check` passed (302 files, 3,749 tests), including ordinary room placement in both dungeons and the two harness suites.
- 2026-12-17: Codex reviewed the published [#296](https://github.com/nk3668/ethuathia/pull/296) at 9c1deb8 against b9199e5. No blockers, open threads or CI checks. Verified inclusive bounds, shared room/cache/surge selection, unchanged patrols, real spawn and budget coverage, and the absence of player-facing squad text. Only the ticket and index changed since the passing check on 31f2fe6. All four criteria met under Nate's recorded waiver.
- 2026-12-17: Merged [#296](https://github.com/nk3668/ethuathia/pull/296) as 4eaf785 into `m55-wave-11` after the [final self-review](https://github.com/nk3668/ethuathia/pull/296#issuecomment-7826887979) of 003e6e0 and a second green check (3,749 tests). Verified the remote records and removed the clean item worktree. Wave 11 complete. Next is Wave 12 (ETH-331, unclaimed). [ETH-166](../tools-balance/ETH-166-foes-and-loot-balance-pass.md) covers the balance observations below.

### Verification for Wave 11

Paired fresh solo seeds 1–20 on the default settings, comparing b9199e5 with 461b696. The later 31f2fe6 changes only two test fixtures.

| Measure | Old Delve | Underfold |
|---|---:|---:|
| Wins / wipes | 19 / 1 → 19 / 1 | 12 / 8 → 10 / 10 |
| Mean depth | 10.55 → 10.50 | 17.95 → 16.15 |
| Deaths on floors 1–3 | 0 → 0 | 0 → 0 |
| Stuck events (runs affected) | 6 (4) → 13 (5) | 35 (13) → 41 (14) |
| Stalls, turn caps, floor safety net activations | 0 → 0 | 0 → 0 |
| All mire toad spawns | 25 → 57 | 96 → 126 |
| All dustcap spawns | 2 → 5 | 32 → 36 |
| All lantern cap spawns | 15 → 23 | 0 → 12 |
| Initial room mire toads on floors 1 / 2 / 3 | 0 / 0 / 0 → 15 / 12 / 5 | 0 / 0 / 0 → 7 / 14 / 5 |
| Initial room dustcaps on floor 3 | 0 → 3 | 0 → 4 |
| Initial room lantern caps on floor 3 | 0 → 6 | 0 → 11 |

All-run counts include guards, respawns and the return trip. The initial room count uses `planFloor`, excluding patrols, boss groups and cache guards. The three species above cover every registered caster with a minimum Danger below 4.

- T0 changed all 20 hashes in each dungeon as expected. The new blueprint changes the weighted draw for ordinary rooms from the first floor. All 40 replays matched the new harness hashes. Initial floor 4 spawn plans matched the base in all 40 comparisons.
- The `fell` events put the Old Delve wipe at Foreman Dunmarrow on floor 6 before and floor 8 after. All ten Underfold wipes after the change were on floors 9–11, eight to Kilnmaster Orsolt, one to burning and one to a cavern brute. Seeds 1, 6, 14 and 17 switched to wipes, while 12 and 15 switched to victories. Revisit the Kilns and stuck-event counts in ETH-166. This sample is too small to establish a lasting change in win rate.
- T1–T3 remain with the capstone. Extended 200-seed runs are on hold.
