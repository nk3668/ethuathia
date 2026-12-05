---
id: ETH-205
title: Starting abilities for the Vanguard, Outrider, Reaver and Lorekeeper
type: content
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-208]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
Each of the four existing classes starts every run with 1–2 abilities from the ability engine (ETH-037), including its minor heal. The Mistcaller's starting abilities come with the class (ETH-198).

## Why
Nate (2026-12-04): every class starts with 1–2 abilities before any talents, and every class has a heal. The Lorekeeper is the best healer, with a heal that reaches every ally in range. This fills M3's gaps: the Healer can finally heal an ally. The Back line's basic ranged attack is a weapon (ETH-208); these abilities add stronger shots and spells on top.

## Acceptance criteria
- [ ] The abilities and numbers from stage 1 of the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)), as Nate approved them on 2026-12-04:
  - Vanguard: a self heal (*Second Wind*) and a 1-turn stun (*Shield Bash*), so the Lorekeeper isn't the only control source
  - Outrider: a small ally heal (*Field Bandage*) and a stronger shot with its kit bow (*Aimed Shot*; the bow itself is ETH-208)
  - Reaver: only *Blood Tithe*, a heal on a kill (it already wins most; its trees add the rest)
  - Lorekeeper: a single-ally heal (*Mend*) and a heal for all allies within a range (*Mending Circle*)
- [ ] Each ability declares its tags and a use-when condition, so the tactics and the baseline AI use it with no new AI code. If one can't be expressed in ETH-037's condition vocabulary, extend the vocabulary rather than adding per-ability code.
- [ ] Only existing statuses are used (e.g. Regenerating), so this item doesn't wait for ETH-199. Abilities that need new statuses go into the talent trees.
- [ ] The Lorekeeper's supplies and the class default tactics are rechecked against the new abilities. Retunes wait for ETH-038 and the capstone (ETH-146); note anything that looks off.
- [ ] Codex, tooltip and log text for each ability.
- [ ] Sim tests with a fixed seed and a hand-built map for each ability's use-when condition. T0 identity check with the abilities switched off, plus a 20-seed smoke run with them on, compared with main (record the class spread: the M2 baseline at party size 3 was Outrider 57%, Reaver 54.5%, Vanguard 39.5%, Lorekeeper 36.5%).

## Notes
- The Outrider's heal stays a direct heal, so heals over time remain the Mistcaller's specialty.
- The Reaver's heal is a trigger (on a kill or hit), not a cast. If ETH-037 has no trigger-based abilities, build it as a bundle trigger and say so in the Codex.

## Log
- 2026-12-04: Created when ETH-037 was split (M4 plan with Nate).
- 2026-12-04: Depends on ETH-208 (ranged weapons): the Outrider's Quick Shot became Aimed Shot, which uses its kit bow.
- 2026-12-04: Nate approved the starting abilities on the design page, including Shield Bash for the Vanguard and one ability for the Reaver.
- 2026-12-04: Started (wave 3 of M4, now that ETH-037 is merged), branch `eth-205-starting-abilities`. No separate spec gate: the abilities and numbers are the approved design page; content judgment calls are listed in the PR.
- 2026-12-04: Built to the design page: seven abilities in `src/content/classAbilities.ts`, listed on the four classes; tests in `test/sim/classAbilities.test.ts`. Tests now run with class starting abilities off (`test/setup/noClassAbilities.ts`) unless a file turns them on. T0 (abilities emptied) 0 hash diffs on 20 seeds. PR open; pending review.
- 2026-12-04: Review fixes. The global test strip is gone: real abilities are on in every test, and 16 sim test files that test one rule with a blank-slate hero call `withoutClassAbilities()` (strip in `beforeAll`, restore in `afterAll`); `useClassAbilities()` is removed. Lorekeeper stalemate: `act.hang_back` waited ahead of `act.cast_ability` and `act.shoot`; it now yields to a shot or a castable ability (all-Lorekeeper party-3, seeds 1-20: turn-cap runs 7 to 0, stuck events 201 to 16). New `isSelf` use-when clause so Field Bandage heals the Outrider itself below 30%. Codex: Aimed Shot shows its strike bonuses and no empty Effects row. Shield Bash caster test asserts its target. T0 (abilities emptied) 0 hash diffs on 20 seeds default party; an all-Lorekeeper party differs only through the hang_back fix (identical with it reverted).
- 2026-12-04: Review fixes verified by Claude: `npm run check` green; T0 with abilities emptied gives all 20 seeds identical to main; three-Lorekeeper party over 20 seeds: 0 turn-cap runs, stuck events 29 on main to 16. Follow-ups filed: ETH-213 (hold range yields to a ready ability) and ETH-214 (seed 12 stuck events). Merged (PR #164) on Nate's go-ahead. Done.
