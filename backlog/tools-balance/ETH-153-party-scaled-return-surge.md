---
id: ETH-153
title: Scale the return-trip surge with party size
type: chore
status: done
priority: P2
milestone: M5
epic: tools-balance
size: M
depends_on: [ETH-080]
created: 2026-11-24
updated: 2026-12-09
---

## Summary
The return-trip deep surge (ETH-136) is the same size for every party. Make it grow with party
size, the same way the floor threat budget grows per extra adventurer (`PARTY_SIZE_BUDGET_STEP`,
ETH-145). Then climbing out with the relic is dangerous for a party of 4 too, not just for a lone
adventurer.

## Why
- **The surge only scares solo.** In ETH-080 (T3, 200 seeds at `c2e645e`), the return trip killed
  about 20% of fresh solo relic runs but only about 6–8% of party-of-4 relic runs.
- **The 2× rule needs a follow-up.** The ETH-080 review found that on progressed seeds 201–400,
  party 4 won 1.84× as often as solo (50.5% vs 27.5%). That is under the 2× rule, which seeds
  1–200 met at 2.06×. Nate accepted this for M1.5 (2026-11-24) and asked for a follow-up.
  Scaling the surge by party size is the lever expected to move this ratio.
- **Nate's call** (2026-11-24): "The return trip for larger parties should also be larger
  (proportionally to the size of the party as we did for the initial difficulty tuning)."

## Acceptance criteria
- [x] **Scaling:** the surge (`surge.countMul` and/or `templateBonus` in `src/content/dungeons.ts`)
      grows for each living adventurer after the first. The step is a named shared balance constant
      next to `PARTY_SIZE_BUDGET_STEP` (or reuses it). It changes headcount and templates only, never
      stats.
- [x] **Text:** the floor tooltip and the Codex surge text say that the climb out grows with party
      size, and show the figure for the current party.
- [x] **Sim test:** on a fixed seed, a party of 4 gets a larger surge than solo.
- [ ] **Lethality, T3 check and 9.2:** moved to ETH-166 (Nate, 2026-12-09): the party sweeps on two
      seed sets, the 2x rule, the lethality target and the `docs/DIFFICULTY_PHILOSOPHY.md` 9.2 update run in the capstone.
- [x] **T0 / smoke:** solo is identical to main (T0, 20 seeds) and a party-of-4 smoke run works.

## Notes
- ETH-080 tuned the surge flat: `templateBonus` went from 0.15 to 0.10, and `countMul` stayed 1.1.
  Raising `countMul` alone to 1.2–1.4 only hurt parties, so per-party scaling should be the main
  lever here.
- Filed from ETH-080's out-of-scope ideas (Nate approved filing, 2026-11-24).

## Spec
Phase 1 spec (2026-12-09). Scope follows the current policy: T1-T3 balance suites run only in the
milestone capstone (ETH-166), so this item builds the mechanism and a first-guess step.

- **What scales:** the return-trip surge in `surgeFloor` (`src/sim/combat/encounterSurge.ts`).
  Headcount (`countMul`) and template chance (`templateBonus`) only, never stats, danger window,
  patrols or monster picks. `PARTY_SIZE_BUDGET_STEP` ships at 0 (off since ETH-080), so reusing it
  would do nothing. The surge gets its own named constants next to it in
  `src/sim/combat/encounters.ts`:
  - `RETURN_SURGE_PARTY_COUNT_STEP` (first guess 0.2): `countMul` is multiplied by
    `1 + step * (living - 1)`, so party 4 gets x1.6 the solo surge count.
  - `RETURN_SURGE_PARTY_TEMPLATE_STEP` (first guess 0.03): `templateBonus` gains
    `step * (living - 1)` (party 4 +0.09).
  - A helper `returnSurgeParty(living)` returns both figures, used by the sim, the tooltip and the Codex.
- **Which count:** living adventurers (party entities with hp above 0) **at the moment each floor's
  surge spawns**, counting the whole party including a temporary companion. `surgeFloor` runs once per
  floor on the first post-contract re-entry, so a party that loses members on the way up gets smaller
  surges on the floors still ahead. Solo (living = 1) is exactly the current behaviour (T0 identity).
- **Stacking:** the factor multiplies after the dungeon profile and after the Deep Surge Omen
  boost (`surgeEffect`); Deep Surge's template bonus adds to it. No change to `depthShift` waves
  (`respawnFloor`, constant respawn): only the return-trip surge scales.
- **Text:** the floor tooltip in `src/ui/shell/TopBar.tsx` gets a line once the party is above 1
  ("The climb out grows with the party: x1.6 monsters and +9% variants for your party of 4"), and the
  Dungeons Codex renderer (`src/ui/codex/renderers/dungeon.tsx`) gets a "Climb out" field describing
  the per-adventurer step and the figure for a party of 4. The figure uses the living count in the tooltip.
- **Save compatibility:** no new state. The factor is derived from existing entities at spawn time, so
  `STATE_VERSION` (53) does not change.
- **ETH-052 interaction:** ETH-052 makes elites, surge elites included, carry gear, and a higher
  `templateBonus` per party raises how many surge monsters roll templates, so it also raises loot on
  the way out for bigger parties. The template step is kept small for that reason, and the capstone
  should check loot as well as lethality.
- **Tests (fixed seeds, hand-built `ascendAfterRelic` harness in `test/sim/returnTrip.test.ts`):**
  party of 4 surges more monsters than solo on the same seed; living count is read at spawn (a dead
  member does not count); solo surge is identical to the pre-change count; the helper's figures;
  step 0 is a no-op. Content-reachability and the existing surge tests stay green.
- **Verification:** `npm run check`, T0 identity (20 seeds, solo, byte-identical report vs main),
  plus a short smoke run at party 4.

## Questions
1. **Move the T3 acceptance criteria to ETH-166?** The 200-seed party sweeps on both seed sets, the
   2x rule, the lethality target and the DIFFICULTY_PHILOSOPHY section 9.2 update cannot run in a work
   item under the current policy. Recommendation: yes. This item ships the mechanism and a first-guess
   step, and ETH-166 tunes the two step constants and records the baseline.
2. **Scale templates as well as count?** Recommendation: yes, but small (0.03 per member), because the
   ticket names both and the template step feeds ETH-052 loot. If you prefer count only, the template
   constant ships at 0.
3. **First-guess steps 0.2 (count) and 0.03 (templates)?** Recommendation: yes. Party 4 gets about
   1.6 times the solo surge, which is below the proportional 4x, since the 4-party also has more
   damage and healing.
4. **Count companions and living members only at spawn time?** Recommendation: yes (as in the spec).
   The alternative, the party size at run start, would punish a party that already lost members.

## Log
- 2026-11-24: Created from the ETH-080 review (Nate approved). It also carries the 2× follow-up.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-09: Started. Spec and questions written; waiting on review before building.
- 2026-12-09: Nate approved the four recommendations: T3 ACs move to ETH-166; scale count and templates; steps 0.2 / 0.03; living count read when each floor's surge spawns. Built the two step constants, `returnSurgeParty` and `livingPartyCount` in `encounterSurge.ts`, the floor tooltip and Dungeons Codex text, and tests in `test/sim/returnTrip.test.ts`. No STATE_VERSION change.
- 2026-12-09: Done. Reworded the tooltip and Codex text (variants can be stronger). T0 (20 seeds, solo) identical to before; party-4 smoke clean. T3 criteria carried by ETH-166.
