---
id: ETH-326
title: Let caster monsters spawn on Danger 1 to 3 floors
type: feature
status: idea
priority: P1
milestone: M5.5
epic: bestiary
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-16
---

## Summary
Monsters spawn through squad blueprints (`src/content/squads.ts`), and no blueprint with a `caster` slot is allowed below Danger 4 (`squad.shield_and_bolt` minDanger 4, `squad.deep_warband` 7). So a caster can never spawn naturally on a Danger 1 to 3 floor in either dungeon. Let casters appear there and measure what changes.

## Why
Found in ETH-138 (Wave 6): the Threadlurker (a caster at Danger 2 to 7) spawned 0 times in 20 Underfold seeds, and so did the mire toad (a caster at Danger 1 to 5, the Warren's Cisterns foreshadow edge spawn). The dustcap and lantern cap barely appear outside guards for the same reason. ETH-138 made the Threadlurker a skirmisher with its own rules to work around it. Nate (2026-12-16): "let casters spawn earlier and see what happens." Design: `docs/DIFFICULTY_PHILOSOPHY.md` (Danger bands, squads), `CLAUDE.md` §1 (readable risk).

## Acceptance criteria
- [ ] Caster-role monsters with Danger reaching 1 to 3 can spawn on those floors in both dungeons: for example `squad.shield_and_bolt` down to minDanger 2 or 3, or a new small "lone caster" or "caster with escort" blueprint from Danger 1. The spec picks one and says why.
- [ ] Spawn counts measured before and after for the affected monsters (mire toad, dustcap, lantern cap, and any other caster whose window starts below 4), on the Old Delve and the Underfold.
- [ ] This changes the Old Delve on purpose: T0 is expected to fail; record the hash diffs, the spawn changes and a short smoke on both dungeons (wins, wipes, early-floor deaths) for Nate to judge. Party at level 1 against a ranged caster on floor 1 is the risk to watch.
- [ ] Codex, tooltip and log text need no change unless a new blueprint name is shown somewhere.

## Notes
- If it lands, ETH-138's mire toad edge spawn starts working without a change.
- The Threadlurker stays a skirmisher (its own rules); revisit only if Nate wants it back as a caster.
- Placement: Wave 11, the free lane beside ETH-321 (or earlier if Nate wants the result sooner).

## Log
- 2026-12-16: Created on Nate's word from the ETH-138 Threadlurker finding.
