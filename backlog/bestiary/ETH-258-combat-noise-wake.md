---
id: ETH-258
title: Roll sleeper noise checks for missed strikes and abilities
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4
epic: bestiary
size: M
depends_on: [ETH-097, ETH-037]
created: 2026-12-11
updated: 2026-12-12
---

## Summary
Apply the ETH-097 noise rule consistently to strikes and abilities.

## Why
A missed strike returns before makeNoise runs. Spells without a strike bypass that call entirely, so nearby sleepers miss their wake roll.

## Acceptance criteria
- [x] A missed strike and a non-strike spell each trigger the expected noise check for nearby sleepers.
- [x] A strike ability produces one noise check per eligible sleeper, including when it misses. An area cast does not multiply checks by target count.
- [x] Use seeded tests with proximity excluded to cover hits, misses, direct and area spells, the noise radius boundary and a different floor.
- [x] Preserve deterministic replay and avoid drawing noise RNG when no sleeper qualifies.

## Notes
Trace src/sim/combat/strike.ts, sleep.ts and src/sim/abilities/cast.ts. Document the noise origin for each cast type. Separate noise rolls from the direct group wake in ETH-259.

## Approved spec

Each resolved strike or active cast by either faction gives each eligible sleeper one noise check. Keep hits and add misses at the struck tile. Strike abilities delegate to strike. For other casts capture the origin before movement or death and check once after resolution, including support and empty tile casts. Exclude rejected casts, passives and later zone ticks. ETH-259 handles guaranteed group wake separately.

### Decisions

- Use the selected actor or tile for targeted casts and the caster for self and untargeted areas. This matches strike impacts. Caster-only shifts the audible area and using both ends expands it.
- Keep the live 25% within eight tiles on the same floor. Using the ETH-097 draft value of 35% would retune existing hits. Preserve ID order, skip already awakened groups and draw no noise RNG when none qualify.

### Verification

Fixed-seed maps outside proximity range cover normal and ability hits and misses, direct and support spells, multi-target and tile areas, distances eight and nine, another floor and no eligible sleepers. Compare combat RNG, wake cause, group skipping and replay. Run npm run check, T0 with sleep disabled and a short enabled smoke. Seed outcomes may change where checks are restored. No save, event or UI changes.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 1 on m54 (ETH-257 and ETH-258). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-11: Codex claimed M5.4 Wave 1 (ETH-257 and ETH-258) for reproduction and spec review on m54-eth-258 in ../m54-eth-258, targeting m54. Implementation awaits Nate’s spec approval.
- 2026-12-11: Nate approved GPT-6.3 Astra for medium items. Lorekeeper at x=1, awake rat at x=2 and sleeper at x=9 versus x=20. Seed 2 showed identical combat RNG for a miss and separately for Mend across placements. Seed 1 hit drew once more in range. Spec awaits Nate's approval.
- 2026-12-12: Nate approved the spec, including impact-centered noise and the existing flat 25% chance.
- 2026-12-12: Implemented missed strike and cast noise. Focused combatNoise and sleep suites passed (29 tests), and changed files passed ESLint. Headless runSeeds(1, 20) with DEFAULT_SLEEP_CHANCE set to zero in memory gave identical full results and state hashes before and after the patch on eaff58e. Enabled smoke gave 18 done and 2 early (seeds 1 and 4). Extended 200-seed runs remain on hold.
- 2026-12-12: [PR #233](https://github.com/nk3668/ethuathia/pull/233) targets m54. npm run check passed on e8b4ec5 (3,110 tests). Awaiting independent review. Wave 2 (ETH-256 and ETH-259) stays unclaimed until Wave 1 closes and context resets.
- 2026-12-12: PR #233 review follow-up added seed 3 for two independent sleepers. The first roll fails and the second wakes only the second ID. Checked exactly two combat draws and identical replay, retaining the separate group test. All 30 focused tests and changed-file ESLint passed. No simulation changes.
- 2026-12-12: Codex signed off 67f5c39 after feedback. Nate directed Codex approval and merge for Wave 1 in place of separate independent review. PR #233 into m54. Full check passed (3111 tests). Extended 200-seed checks remain deferred. Next after context reset is Wave 2, ETH-256 and ETH-259.
