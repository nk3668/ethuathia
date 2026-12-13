---
id: ETH-273
title: "Clamp surviving party vitals when a max-HP or max-MP aura bearer falls"
type: bug
status: idea
priority: P1
milestone: M5.4.1
epic: characters
size: S
depends_on: [ETH-200, ETH-221]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Re-clamp surviving party members' HP and MP via clampVitals whenever an adventurer falls so losing a party aura never leaves hp > maxHp.

## Why
Party-aura talents such as `TALENT_VANGUARD_LONG_CAMPAIGN` (+1 to +5 max HP) and `TALENT_RUNEWARD_AEGIS_VOW` (+2 max HP) only apply while the bearer is alive (`src/sim/stats/talents.ts:37-49`). When the bearer drops to `<= 0` HP, neither `killActor` nor combat/effect death paths call `clampVitals` on surviving allies, so healthy allies near full HP immediately have `a.hp > maxHp` and fail the `core.actors` invariant (`src/sim/invariants.ts:189-203`).

## Acceptance criteria
- [ ] Call `clampVitals(state, member)` for every party member whenever a party member falls (`hp <= 0`) without healing anyone.
- [ ] Add `checkInvariants(state)` assertions to the `Long Campaign` and `Aegis Vow` aura-loss tests when the bearer dies while an ally is at full HP.

## Notes
Source: PR #181 (`ETH-200`) and PR #184 (`ETH-221`), finding `S3-01`.
- Files: `src/sim/stats/talents.ts:37-49`, `src/content/vanguardWarlord.ts:38-50`, `src/content/runewardTalents.ts:122-128`, `src/sim/combat/death.ts:90-115`, `src/sim/combat/strike.ts:170-173`, `src/sim/stats/effects.ts:65-75`, `src/sim/run/end.ts:166-181`, `src/sim/stats/getStat.ts:127-134`, `src/sim/invariants.ts:189-203`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
