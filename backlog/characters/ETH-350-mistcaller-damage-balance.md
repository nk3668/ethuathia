---
id: ETH-350
title: Improve the Mistcaller's Damage role
type: content
status: done
priority: P1
milestone: M5.5
epic: characters
size: S
depends_on: [ETH-198, ETH-204, ETH-349]
assignee: codex
created: 2026-12-18
updated: 2026-12-21
---

## Summary
Investigate the fresh solo Mistcaller's weaker results with Damage selected in [ETH-166](../tools-balance/ETH-166-foes-and-loot-balance-pass.md) and give that role a modest casting advantage while retaining Tideweaver's support behavior.

## Findings
- The original Mistcaller design ([ETH-198](ETH-198-elemental-caster-class.md), [ETH-204](ETH-204-mistcaller-talent-trees.md)) has distinct healing, fire and water builds. Fresh runs have no talent investment, so Ember Bolt and Spring Rain carry all of its magic.
- Damage uses the standard combat AI and prefers damage and accuracy in gear comparisons. Tideweaver prioritizes self-healing under 50% HP and tending wounded allies under 80%, keeps back behind allies and prefers MP and HP in gear comparisons. It also grants the Mistcaller +2 maximum MP. The baseline already casts heals before damage, so changing to Damage alone does not make it prefer Ember Bolt to Spring Rain.
- Ember Bolt costs 2 MP and only fires automatically while at least 3 MP remain for Spring Rain. In a fight, an adventurer ordinarily recovers 1 MP every 8 own turns. When the reserve is reached, a caster without sustained MP recovery must use its sling or staff until enough MP returns. This makes a small combat MP recovery bonus a natural fit for Damage.
- In the original 20-seed trials, Damage suffered 11 deaths from Foreman Dunmarrow, compared with 6 for Tideweaver. The loss of the MP bonus is a plausible contributor and warrants an isolated test.

## Spec (approved by Nate, 2026-12-18)
- Add a Mistcaller-only good-fit bonus to Damage in `src/content/tactics.ts`: `{ stat: 'mpRecovery', op: 'add', value: 1 }`. The combat MP interval becomes 7 own turns while the bonus is active, still bounded by the engine's existing minimum of 2. Preserve the calm interval of 3 turns, the spell costs, cooldowns, heal reserve, class stats, gear weights, talents and class default role. The player earns the bonus immediately on selecting Damage, and loses it on switching away. No new tactic, AI rule, save field or migration.
- Use the existing fit engine and Codex/tooltip rendering. Add a plain-language label for MP recovery to the fit bonus text and update the relevant Mistcaller tactics note in [the M4 class design](../../docs/design/m4-classes.html).
- Alternative A: add +2 maximum MP to Damage, which gives the same burst capacity as Tideweaver but duplicates that role's bonus. Alternative B: change the damage or cost of Ember Bolt for all Mistcaller builds. This affects healing-oriented and control-oriented builds as well and needs separate class-wide balance evidence.

## Investigation
Fresh solo Mistcaller, Old Delve, no talents or Omens, Back line / Casters, unchanged XP and return surge. The first cohort is from the ETH-166 trial at `51677e4` (only the ETH-349 AI fix, before the merge at `06f757b`). A second matched cohort was run at `06f757b` with the existing fit bonus mechanism instrumented in a local ignored simulator bundle. All runs ended naturally within the 12,000-step cap.

| Seeds | Role | Victories | Mean depth | Foreman deaths | Ember Bolt / 1k turns | Spring Rain / 1k turns |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1–20 | Tideweaver | 5/20 | 8.00 | 6 | 74.98 | 6.14 |
| 1–20 | Damage | 3/20 | 7.45 | 11 | 70.66 | 5.32 |
| 1–20 | Damage +1 MP recovery | 6/20 | 8.05 | 10 | 75.02 | 6.13 |
| 21–40 | Tideweaver | 9/20 | 9.00 | 3 | 82.75 | 5.79 |
| 21–40 | Damage | 6/20 | 8.25 | 9 | 77.13 | 5.28 |
| 21–40 | Damage +2 maximum MP | 8/20 | 8.85 | 7 | 81.02 | 6.11 |
| 21–40 | Damage +1 MP recovery | 9/20 | 8.70 | 7 | 81.23 | 5.92 |
| 1–40 | Tideweaver | 14/40 | 8.50 | 9 | 79.08 | 5.95 |
| 1–40 | Damage | 9/40 | 7.85 | 20 | 74.06 | 5.30 |
| 1–40 | Damage +1 MP recovery | 15/40 | 8.38 | 17 | 78.25 | 6.02 |

Across all 40 matched seeds, the recovery prototype converts seven Damage wipes to victories and loses one existing victory (six net additional wins). Ember Bolt casts rise by about 5.7% per 1,000 turns compared with current Damage, and Spring Rain casts rise by about 13.6%. Every relic carrier escapes. Foreman fatalities remain more frequent than Tideweaver, so there is still a survivability tradeoff. The +2 maximum MP alternative improves the fresh cohort to 8/20. The recovery bonus offers a distinct casting advantage and the strongest observed victory rate. This is directional evidence from paired short runs. Longer acceptance suites remain on hold. Cast frequency is total casts divided by total turns across the cohort.

## Acceptance criteria
- [x] Nate approves the scope and tuning. Mistcaller Damage receives +1 MP recovery through the existing good-fit system.
- [x] Fixed tests cover the presence and loss of the bonus on role switches, other classes, disabled fit bonuses, and actual combat and calm MP recovery.
- [x] Player-facing tactics and Codex descriptions explain the small bonus. The role still uses the existing baseline action and gear selection rules.
- [x] Verify `npm run check`, content validation, 20-seed T0 identity on default fresh Vanguard, and matched Mistcaller default/Damage smoke runs. Include a mixed party with a Damage Mistcaller to check party performance and record changes in wins, depth, cause of death and cast rates. Keep the 200-seed suites deferred.

## Log
- 2026-12-18: Created at Nate's request during ETH-166 Wave 13. Read class, role and combat ability logic. Ran scoped prototypes on `eth350-mistcaller` from `06f757b`. Implementation awaited spec approval.
- 2026-12-18: Completed 100 additional local prototype runs (four configurations on seeds 21–40 and the recovery prototype on seeds 1–20). Combined the paired cohorts with 40 prior ETH-166 trials, confirmed 15/40 recovery victories, 9/40 Damage victories and 14/40 Tideweaver victories. No cap failures. Recommend the +1 MP recovery fit bonus for approval.
- 2026-12-18: Nate approved the +1 MP recovery fit bonus on the experimental ETH-166 branch. Started implementation.
- 2026-12-18: Implemented the class-fit content bonus, fit text label and M4 design note. All 37 focused tactics fit tests passed, including the four new tests (no-fit mode, live role swaps, combat and calm MP recovery).
- 2026-12-18: Content validation passed (0 problems, 46 tactics). Matched mixed-party smoke, progressed Vanguard (Bulwark), Mistcaller (Damage) and Outrider (Skirmisher), no talents or Omens, seeds 1–20, at 06f757b with the implemented bonus compared against the isolated baseline: both 20/20 victories, all relic carriers escaped, zero deaths and zero caps. Mean depth remained 10.70, mean turns 2724.10 → 2720.55, and six runs had stuck detections in each group. Mistcaller Ember Bolt casts per 1,000 party turns 57.89 → 58.19, Spring Rain 1.36 → 1.34. Sixteen state hashes matched. Integrated branch checks and solo smokes are pending.
- 2026-12-19: On the isolated Mistcaller change all 20 fresh Vanguard hashes matched 06f757b. With the ETH-166 surge enabled on eth166-codex-balancing, fresh solo seeds 1–40 gave Damage 15 victories, mean depth 8.38 and 17 Foreman deaths. Tideweaver had 14 victories, mean depth 8.50 and 9 Foreman deaths. No caps or return wipes. Verify the Foreman gap on other seeds before drawing conclusions. Content validation, typechecking, lint and 3,802 tests passed. Independent review is pending.
- 2026-12-21: Following the ETH-166 armor/monster/XP pass, generic `Damage` Mistcaller fell to 4/40 (20 Foreman deaths) vs. Tideweaver 10/40 (14 Foreman deaths). Per Nate's direction, added Mistcaller's dedicated offensive role `ROLE_PYRECASTER` (`tactic.pyrecaster`, `mpRecovery +3`, `cond.shot_clear` cast/shoot-before-step rows, `CASTER_DAMAGE_GEAR_WEIGHTS`), leaving `ROLE_TIDEWEAVER` and universal `ROLE_DAMAGE` untouched. Seeds 1–40 gave Pyrecaster 11/40 (27.5%, 14 Foreman deaths, wLvl 10.00, 100.3 hits/run, 0.0 fallbacks/run); 80-seed read-only probe gave 20/80 (25.0%), matching Tideweaver's 20/80. Verified `npm run check` (`304/304` files, `3,807` tests), `validate:content` (`47` tactics, 0 problems), and `4/4` CLI state-hash match. Shipped in [#308](https://github.com/nk3668/ethuathia/pull/308) with Nate's explicit independent-review waiver (2026-12-21). Closed as `done`.
