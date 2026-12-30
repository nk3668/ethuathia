---
id: ETH-336
title: Align Under fire and Rush the caster with damaging zone casters
type: bug
status: done
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-251, ETH-139]
assignee: codex
created: 2026-12-17
updated: 2026-12-30
---

## Summary
The Thornsower and Cinder-flue count as ranged casters for focus, yet Under fire ignores both even when they can place a damaging patch on the adventurer.

## Why
`src/sim/combat/monsterPowers.ts:57–89` filters offensive reach to bolts, blasts and hexes. `src/sim/combat/roles.ts:302–324` uses that filter for a condition described as covering attacks from a distance. Both monsters had a zone in range at three tiles and failed `reachesWithOffence`.

## Acceptance criteria
- [x] Agree how damaging zone casts, cooldowns, silence and depleted MP should affect Under fire and Rush the caster. Match the condition, action and help text.
- [x] Exercise both monsters on a fixed map in and out of range. Keep zone escape, personal tactics and attack priority intact.
- [x] Keep support-only smoke distinct and cover any effect on the shared flee logic and existing bolt, blast and hex users.

## Approved spec

- **Under fire.** A visible Thornsower or Cinder-flue counts if it is unsilenced, can pay for another patch and has a legal placement covering the adventurer. Include cooldowns so pursuit can continue between casts. Range alone would keep chasing a spent caster. Requiring a ready spell would interrupt pursuit just after a cast.
- **Coverage.** Use the zone targeting rules, including caster sight, valid tiles and actual spread. Both spells cost 3 MP and reach 5 tiles plus radius 1. A sixth tile counts only where the patch can reach it. Include direct zone damage and Burning. Exclude the Thurifer's support smoke. No prediction of which target the monster will choose.
- **Rush the caster.** Keep the nearest eligible foe, existing flight exclusions, personal tactics, attacks and zone escape in their current order. When only the zone qualifies the target, use normal path costs to favor a detour, then the existing zone hold on a dangerous move or swap. Wait at the edge until safe or the existing 12-wait limit, subject to the usual exceptions for leaving, fleeing, adjacent combat or already standing in danger. This avoids charging straight through a patch or adding an unlimited wait.
- **Flight.** Use that same reach test for faster chasers, repeated rushes and pinned holds. Keep all counters, thresholds and other-foe handling unchanged. Excluding zones from flight would leave the existing loop safeguards blind to newly eligible rushes.
- **Compatibility.** Preserve the original bolt, blast and hex check including its treatment of MP and cooldowns. A qualifying direct attack takes precedence. No new bolt, monster behavior, threat score, focus, save or rule ID changes. Update condition and action help and decision explanations. Limit gameplay edits to monsterPowers.ts, roles.ts and threat.ts.
- **Proof after approval.** Fixed maps for both casters at 3, 5, 6 and 7 tiles, blocked placement, cooldown, silence, 2 vs 3 MP, smoke, mixed threats, patch detours and bounded holds, escape and attack priority, personal tactics, all three flight paths and unchanged direct spells. Run npm run check and verify the final behavior against the measured runs.

### Before approval, Underfold seeds 1-20

Fresh baseline Vanguards on e39d7162 and an isolated simulation of the proposal, normal bonus sections, stuck events by rule. No run hit the turn cap.

| Party | Stuck events | Deaths | Mean depth | Seeds with stuck events |
|---|---:|---:|---:|---:|
| Solo | 4 to 2 | 20 to 20 | 4.05 to 4.00 | 1 to 1 |
| Four | 7 to 8 | 80 to 80 | 8.75 to 8.65 | 5 to 5 |

Solo seed 8 lost one floor and two stuck events. For four adventurers, seeds 2 and 3 lost one event each. The new events were flee-cycle recovery against a Thurifer on seed 4 (turns 7188 and 7190, last zone rush at 5359) and a Gloomchanter on seed 10 (turn 3856, previous zone rush at 3686). Neither replay showed a zone rush loop at those events. The longest consecutive patch wait observed was three turns. Only Cinder-flues triggered zone rushes in this sample. Test Thornsowers separately. All parties wiped, so the sample gives little information about survival.

## Notes
ETH-331 concerns speed effects and pursuit. This issue concerns which foes the rules recognize in the first place. Avoid granting a direct bolt attack to a zone caster.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#269](https://github.com/nk3668/ethuathia/pull/269), [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-28: Planned for M6.1 wave 5, Codex's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Codex claimed eth-336 in .claude/worktrees/eth-336 from origin/m61-wave-5 (e39d7162). Nate requested a measured revision preserving existing direct spells after approving the initial proposal. Awaiting revised approval.
- 2026-12-30: Nate approved the measured revision above. Synced the item with wave 5 at 2a8f3929 before building.
- 2026-12-30: Opened [#495](https://github.com/nk3668/ethuathia/pull/495) into m61-wave-5. High peer-review priority for AI rules. On d380f00f, npm run check passed typecheck, lint and 6,771 tests in 494 files. All 24 new cases passed, 14 failed against 2a8f3929. Headless Edge boot and rule checks passed with a clean console.
- 2026-12-30: Old Delve solo matched all 20 wave state hashes. Underfold seeds 1-20 against 2a8f3929, solo stuck events 4 to 2, deaths 20 unchanged, mean depth 4.05 to 4.00. Four Vanguards, stuck events 6 to 3, deaths 80 unchanged, mean depth 8.50 to 8.40. No turn caps. Extended runs deferred.
- 2026-12-30: Codex checked the published scope, evidence and review threads at d380f00f against 2a8f3929. No findings, comments, unresolved threads or configured CI checks. Gameplay edits confined to the three approved combat files. No save changes.
- 2026-12-30: Nate approved merging [#495](https://github.com/nk3668/ethuathia/pull/495) into m61-wave-5. All criteria met. High-priority peer review follows on the wave PR into m61.
- 2026-12-30: Gemini approved [#496](https://github.com/nk3668/ethuathia/pull/496#issuecomment-8234232954) at bc6bee02. Its suggestion, a hold test for the Burning-only Cinders patch, is done in 06164c54 (6,772 tests pass). It also showed that neither patch caster can appear in the Old Delve, so parties there are unaffected.
