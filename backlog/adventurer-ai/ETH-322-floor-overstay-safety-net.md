---
id: ETH-322
title: Make the per-floor turn limit work while combat rules keep firing
type: bug
status: in-progress
priority: P2
milestone: M5.5
epic: adventurer-ai
size: M
depends_on: [ETH-320]
created: 2026-12-16
updated: 2026-12-16
---

## Summary
The per-floor turn limit (`cond.floor_overstayed -> act.descend`, 1000 turns) is the safety net of CLAUDE.md §5.3. It never fires while a rule above it in `BASELINE_RULES`, such as flee or `rush_caster`, fires every turn. Make the net hold even when a foe stays in sight.

## Why
The ETH-320 diagnosis (Wave 5) found that on Underfold seeds 3 and 10 the party spent over 14,000 turns on one floor. The 1000-turn net never triggered because a flee or chase rule won every decision while the kiter was visible. ETH-320 breaks that particular loop. Any other loop where a rule always fires would still defeat the net.

## Acceptance criteria
- [ ] On a fixed-seed hand-built map, a party held on a floor by a rule that fires every turn still leaves (or makes some other bounded change) once the floor's turn budget has run out by a stated margin. Retreating the run stays the player's call: the net may descend, but never send the party home.
- [ ] The change is readable: a log and trace line says the floor's turn budget ran out and what the party does instead.
- [ ] It never cuts a fight short in a way that strands a hurt adventurer. The spec decides whether the net waits for combat to end, or for N turns without a kill.
- [ ] T0: if Old Delve hashes move, explain each case and get Nate's OK.

## Notes
- Options: a hard override past budget x 1.5 that ranks above flee and rush; count turns without progress (kills, exploration) rather than raw turns; or route it through stuck detection.
- Depends on ETH-320 so the two flee changes don't collide.
- Raised by the ETH-320 spec agent (Wave 5); Nate approved it as an item on 2026-12-16. Wave placement is for Nate, and it should land before ETH-166.

## Log
- 2026-12-16: Created from a Wave 5 off-story idea (Nate approved).
- 2026-12-16: Placed in M5.5 Wave 8 beside ETH-324 (Nate: done before ETH-166).
- 2026-12-16: Started in M5.5 Wave 8 (branch `m55-wave-8`). Nate: standing go-ahead to merge once verified; at most two builders at a time.
