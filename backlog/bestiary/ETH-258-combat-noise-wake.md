---
id: ETH-258
title: Roll sleeper noise checks for missed strikes and abilities
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4
epic: bestiary
size: M
depends_on: [ETH-097, ETH-037]
created: 2026-12-11
updated: 2026-12-11
---

## Summary
Apply the ETH-097 noise rule consistently to strikes and abilities.

## Why
A missed strike returns before makeNoise runs. Spells without a strike bypass that call entirely, so nearby sleepers miss their wake roll.

## Acceptance criteria
- [ ] A missed strike and a non-strike spell each trigger the expected noise check for nearby sleepers.
- [ ] A strike ability produces one noise check per eligible sleeper, including when it misses. An area cast does not multiply checks by target count.
- [ ] Use seeded tests with proximity excluded to cover hits, misses, direct and area spells, the noise radius boundary and a different floor.
- [ ] Preserve deterministic replay and avoid drawing noise RNG when no sleeper qualifies.

## Notes
Trace src/sim/combat/strike.ts, sleep.ts and src/sim/abilities/cast.ts. Document the noise origin for each cast type. Separate noise rolls from the direct group wake in ETH-259.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 1 on m54 (ETH-257 and ETH-258). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-11: Codex claimed M5.4 Wave 1 (ETH-257 and ETH-258) for reproduction and spec review on m54-eth-258 in ../m54-eth-258, targeting m54. Implementation awaits Nate’s spec approval.
