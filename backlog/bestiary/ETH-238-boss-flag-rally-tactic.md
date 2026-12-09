---
id: ETH-238
title: A boss flag on mini-bosses and uniques, and a party tactic that groups up to take them on
type: feature
status: idea
priority: P1
milestone: M5
epic: bestiary
size: M
depends_on: [ETH-041, ETH-054, ETH-151]
created: 2026-12-09
updated: 2026-12-09
---

## Summary
Mark mini-bosses and uniques with an explicit boss flag, and add a party tactic that makes the party
gather before it engages a boss (or another known tough foe) instead of trickling into the fight one
at a time.

## Why
Nate, 2026-12-09: the boss flag belongs in M5, with a tactic built around it so the party groups up
to tackle difficult foes. Today ETH-054's `cond.tough_foe_sighted` guesses at "known fights" from
Danger, templates, `handPlaced` and HP. A real flag makes that test exact and gives the tactics
something readable to key on. See `CLAUDE.md` §5.2 (tactics) and §6 (elites and mini-bosses).

## Acceptance criteria
- [ ] Monster defs (or the unique / mini-boss placement from ETH-041) carry a boss flag, validated at
      load time, shown in the Codex and on hover.
- [ ] `cond.tough_foe_sighted` (ETH-054) counts a boss as tough first, by the flag, before its other tests.
- [ ] A new party tactic option (axis to settle in the spec: a formation, a stance or a habit) that,
      on sighting a boss, has the party hold back out of its reach, gather within a tight radius and then
      engage together. It names itself in the trace and log ("Rallying on Foreman Dunmarrow:
      waiting for Mira").
- [ ] The gathering can't stall a run: it gives up after a turn limit, and never while an adventurer
      is already in melee or being shot.
- [ ] Tooltip, Codex text and a log line for the tactic; sim tests on a hand-built map with a fixed seed.
- [ ] T0 identity (20 seeds) with the option unused; smoke run with it on.

## Notes
- Open: which axis holds it. A formation option ("Rally on bosses") fits "how far the party may
  drift" best; a habit would make it per-adventurer, which doesn't fit a party-wide gather.
- Open: whether Library unlocks it or it is in the free starter set.
- Elites (ETH-052) may also count as "known tough foes" for the tactic; decide when ETH-052 lands.

## Log
- 2026-12-09: Created from the ETH-054 follow-ups (Nate: do it in M5, with a group-up tactic).
