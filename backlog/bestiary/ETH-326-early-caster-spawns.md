---
id: ETH-326
title: Let caster monsters spawn on Danger 1 to 3 floors
type: feature
status: in-progress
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
- [ ] Caster-role monsters with Danger reaching 1 to 3 can spawn on those floors in both dungeons: for example `squad.shield_and_bolt` down to minDanger 2 or 3, or a new small "lone caster" or "caster with escort" blueprint from Danger 1. The spec picks one and says why.
- [ ] Spawn counts measured before and after for the affected monsters (mire toad, dustcap, lantern cap, and any other caster whose window starts below 4), on the Old Delve and the Underfold.
- [ ] This changes the Old Delve on purpose: T0 is expected to fail; record the hash diffs, the spawn changes and a short smoke on both dungeons (wins, wipes, early-floor deaths) for Nate to judge. Party at level 1 against a ranged caster on floor 1 is the risk to watch.
- [ ] Codex, tooltip and log text need no change unless a new blueprint name is shown somewhere.

## Notes
- If it lands, ETH-138's mire toad edge spawn starts working without a change.
- The Threadlurker stays a skirmisher (its own rules); revisit only if Nate wants it back as a caster.
- ETH-321 shipped in Wave 8 (#284). ETH-326 is the only Wave 11 item.

## Log
- 2026-12-16: Created on Nate's word from the ETH-138 Threadlurker finding.
- 2026-12-17: Nate assigned M5.5 Wave 11 (ETH-326 only) to Codex. Started `eth-326-early-caster-spawns` in `.claude/worktrees/eth-326` from `m55-wave-11` at b9199e5. No dependencies or competing claims.
- 2026-12-17: Nate approved the implementation plan and confirmed Lone Caster at Danger 1 to 3, weight 1. High review priority for shared encounter generation and changed seeded outcomes. Nate waived independent review for the item and wave PRs because no peer AI is available, authorizing merge after self-review and verification.
