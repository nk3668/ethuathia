---
id: ETH-182
title: Revisit attributes and derived stats, starting with Grit
type: spike
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-177]
created: 2026-11-24
updated: 2026-12-04
---

## Summary
Look at the four attributes and the stats they drive as a whole, now that there are several classes. Grit is still the weakest attribute per point after ETH-177.

## Why
ETH-177 evened out Brawn and Finesse, but measured Grit at about 0 extra depth per point against +0.35 for Brawn. Fixing that needs Grit to do new work (armor, status resistance that matters, recovery), which is a new mechanic. Nate (2026-11-24): revisit the stats in general in M4.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): what each attribute should mean in play, measured per point with the harness (`--class`, `--recruits`)
- [x] Proposal for Grit's new job, and any other attribute changes, built (Grit gives armor above 14); the T2 balance check moves to ETH-146, the M4 balance pass, per `CLAUDE.md` section 9 (T0 and a 50-seed smoke run done here, see the Log)

## Decisions (Nate, 2026-12-04)
1. Grit's new job is armor: 0.125 a point above Grit 14, never below 0. The tooltip makes the rounding clear (1 armor at Grit 18, 2 at Grit 26). Status resistance stays at 2% a point.
2. Finesse waits: re-measure after ETH-208. Note for ETH-146: trim accuracy and evasion 0.3 to 0.25 if Finesse still leads.
3. Frail classes (Outrider, Lorekeeper) unchanged.
4. The ETH-199 seams (an `'avoid'` resist mode, armor sensitivity of Fortified and Exposed) go to the ETH-199 owner through Nate; this item does not touch statuses.

## Proposal (draft for Nate)

### 1. Measured per-point value today
Method as in ETH-177 (solo, fresh preset, Human, `--class`, +4 on one attribute for every adventurer), but at 100 seeds (seeds 1-100) and, for the Vanguard, also +8 to see past the noise. At 100 seeds one win rate is about +/-8 points, so only differences of about 10 or more mean anything. The harness cannot add attribute points, so a temporary local patch read an environment variable inside `collectAttribute` (`ETH_BONUS_ATTR`, `ETH_BONUS_N`). It was reverted and is not in this branch. Command per cell: `ETH_BONUS_ATTR=<attr> ETH_BONUS_N=<n> npm run sim -- --seeds 100 --class <class> --jobs 6`.

Win-rate change in points against the class's own base (mean depth change in brackets):

| Class (weapon) | Base win / depth | +4 Brawn | +4 Finesse | +4 Grit | +4 Wits |
|---|---|---|---|---|---|
| Vanguard (mace, Brawn) | 17% / 6.6 | +9 (+0.2) | +15 (+0.2) | +3 (+0.1) | +7 (0.0) |
| Outrider (dagger, Finesse) | 28% / 6.3 | +4 (+0.5) | +12 (+0.8) | +13 (+0.8) | +2 (+0.2) |
| Lorekeeper (staff, Wits) | 9% / 5.9 | +8 (+0.3) | +12 (+0.5) | +11 (+0.7) | +7 (+0.4) |

Vanguard at +8: Brawn +14 (+0.5), Finesse +27 (+0.5), Grit +10 (+0.2), Wits +8 (0.0).

Per point, in win-rate points, averaging the cells: Finesse about 3.5, Brawn about 2, Wits about 1.5 (within noise: trap spotting and Identify, plus MP nothing can spend yet), **Grit about 0.9 for the Vanguard but about 3 for the Outrider and Lorekeeper**.

**The premise holds only in part.** Grit is the weakest attribute for a class that already has a lot of it (Vanguard, Grit 14, 33 HP). For a class that starts with little (Outrider and Lorekeeper, Grit 9, 8-9 HP) a point is worth as much as a point of its weapon attribute, because HP has strongly diminishing returns: +4 Grit triples a 9 HP pool but adds only half to a 33 HP one. So Grit's problem is the already-tough classes, and the fix should help them without hurting the frail.
Finesse is the strongest point for every class, even a mace Vanguard (accuracy and evasion step by whole points after rounding), so ETH-177's "about the same" is not met by Finesse (about 1.75 times Brawn).

Death causes: poison deaths stay at 5-9 per 100 under every change, so no attribute moves them. Brawn and Finesse mostly cut `clinker_automaton` deaths (Vanguard 14 down to 4 and 12) and `cavern_brute`; Grit leaves those alone and shifts deaths later (`fetid_stalker` 12 to 16, `bone_gnawer` 6 to 14).

**What other levers are worth** (same method; a flat bonus to every adventurer; 100 seeds; win change against base):

| Lever | Vanguard | Outrider |
|---|---|---|
| +1 armor | +11 (depth +0.3) | +18 (+0.9) |
| +2 armor | +20 (+0.5) | +22 (+1.1) |
| Out-of-combat recovery every 9 turns (now 12) | +6 | +3 |
| Recovery every 6 turns | +7 | +7 |
| +50% status resistance | +3 | -1 |

One point of armor is worth about 4 points of Finesse; recovery and status resistance are within noise. Status resistance is worth about nothing today (few harmful statuses, and `resistedTurns` cannot shorten a 1-turn status). Armor is strong because every blow rolls 1-3 plus damage, armor comes off each one, and the floor is 1.

### 2. What each attribute should mean after M4
| Attribute | Meaning | Derived stats |
|---|---|---|
| Brawn | Melee force: heavy weapons and carrying | damage (mace, axe, fists), carry, force doors, 0.5 HP |
| Finesse | Precision: hitting and not being hit, light and ranged weapons (ETH-208) | accuracy, evasion, damage (sword, dagger, sling, bow), disarm, flee |
| Wits | Mind: how much magic and how strong (ETH-037) | max MP (1 a point), ability power (Mend 6 + Wits/2, Ember Bolt + Wits/4), staff damage, Identify, trap spotting |
| Grit | Toughness: how much punishment is shrugged off | max HP (4.5 a point above 8), **armor (new)**, status resistance (2% a point, stays) |

### 3. Grit's new job: options
| Option | Expected value per +4 Grit | Touches | Tooltip |
|---|---|---|---|
| **A. Armor**: 0.125 a point above 14, never below 0 (recommended) | +0.5 armor, about +5 to +9 win, on top of the HP's +3 (Vanguard) | a row in `ATTRIBUTE_FORMULAS`, a `min: 0` field on `AttributeFormula` and in the provider, the `from` wording in the tooltip generator | "Grit 18: Armor +0.5 (1 in combat): takes 1 off each hit" |
| B. Status resistance, higher rate | about 0 today (+3 / -1 at +50%); may rise after ETH-199 | one rate in the table | "Shrugs off N% of a harmful status's turns" |
| C. Faster recovery out of combat | +3 to +7 at -25% to -50% turns, within noise | `RECOVERY_INTERVAL` in `combat/index.ts` becomes per-actor | "Recovers 1 HP every N turns" |
| D. Minimum damage floor | not measured; behaves like armor against big hits | combat damage rule | "Hits never do less than X" |

**Recommendation: A.** Armor fits the idea of Grit (toughness), reads in one line, and pays most where HP pays least: it starts at Grit 14, so the Outrider and Lorekeeper are unchanged and the high-Grit classes (Vanguard, Stonekin Vanguard, later Reaver) gain. The `from` of 14 and a small rate are chosen because armor is so strong (one point is worth about +11 to +18 win) and Grit grows with level (the Vanguard gains about 1.5 a level, so about 23 at level 7, which is 1 armor): a rate of 0.2 would hand the Vanguard 2 armor for most of a run (about +20 win). Status resistance stays at 2% a point, its second job, and is re-measured once ETH-199 adds more harmful statuses.

### 4. Other formula changes (Human, level 1, attribute-only; kit gear adds on top)
| Class | Attributes (B/F/W/G) | HP | MP | Accuracy | Evasion | Damage | Armor from Grit (before / after) |
|---|---|---|---|---|---|---|---|
| Vanguard | 12/10/5/14 | 33 | 5 | 1.5 | 1.5 | 1.8 | 0 / 0 |
| Outrider | 9/15/8/9 | 9 | 8 | 3.0 | 3.0 | 2.4 | 0 / 0 |
| Lorekeeper | 6/9/13/9 | 7.5 | 13 | 1.2 | 1.2 | 2.0 (staff, Wits) | 0 / 0 |
| Reaver | 12/10/5/10 | 15 | 5 | 1.5 | 1.5 | 1.8 | 0 / 0 |

Every number is unchanged at level 1, so a run starts the same. (Correction when built: the Stonekin Vanguard starts at Grit 17, not 18, so it also starts at 0 armor and gets 1 from its first Grit point.) For the Human Vanguard the change shows from about level 4, when Grit reaches 18. (The design page's fifth class, the Mistcaller, is not in the content yet.) No other formula change is proposed. Finesse is still about 1.75 times Brawn per point; trimming accuracy and evasion from 0.3 to 0.25 would close most of that, but it waits for ETH-208, which gives Finesse a second job.

### 5. Seams
- **ETH-037 (abilities):** ability power (Mend 6 + Wits/2 and so on) lives in the ability defs, not in `ATTRIBUTE_FORMULAS`, and reads `attributeValue(entity, 'wits')`. This item adds no ability rows; Wits keeps 1 MP a point.
- **ETH-199 (statuses, Gemini):** keep every harmful status going through `applyStatus` so `statusResist` keeps working. Please expose a per-status resist mode on `StatusDef` (`'shorten'` as today, or `'avoid'`: a seeded chance equal to the resistance to shrug it off whole), since `resistedTurns` cannot touch a 1-turn Stunned, Rooted or Feared. Damage over time keeps its per-turn damage and only has its duration shortened. This item adds nothing here beyond keeping the 2% rate; if Nate prefers option B, it is one table row.
- **ETH-208 (ranged weapons):** a sling or bow sets `scalesWith: 'finesse'` and uses `src/sim/items/scaling.ts` as is; no row here. Re-measure Finesse after it lands.
- **Armor-sensitive M4 content:** one armor is worth +11 to +18 win, so Fortified (+2), Exposed (-2), Shield Wall and the banded shield need the same measuring when they land.

### 6. Balance plan
- Build: one table row, a `min` field, tooltip wording, and the tests that pin derived stats (the Stonekin example).
- **T0 identity (20 seeds):** the Outrider and Lorekeeper (Grit never reaches 14) and the Reaver (Grit 16 at level 7) should keep identical state hashes; the Vanguard and Stonekin will differ (from about level 4, and from turn 1), which is the point.
- **T2 (100 seeds per class with Human, per `docs/DIFFICULTY_PHILOSOPHY.md` section 9):** expect the Vanguard to gain about 5 to 10 points (18.5% now). If it leaves the 15-25% band, retune `budgetMul` (1.4) by 0.05 as ETH-177 did, or lower the rate to 0.1. Check the Stonekin and the other races too.
- Update the class note in `docs/DIFFICULTY_PHILOSOPHY.md` section 2 and the attribute paragraph in `docs/ARCHITECTURE.md`.

### 7. Open questions for Nate
1. **Is armor the right job for Grit?** Recommend yes (option A); status resistance stays at 2% a point and is revisited after ETH-199.
2. **How strong?** Recommend 0.125 a point above 14 (nothing at level 1). The alternative is a bigger rate with a compensating `budgetMul` cut, which makes Grit decisive but moves every class's balance.
3. **Finesse is the strongest point (about 1.75 times Brawn).** Trim it now, or wait for ETH-208? Recommend waiting.
4. **Frail classes:** Grit is already worth a weapon point to the Outrider and Lorekeeper, so nothing changes for them. OK?
5. **Armor is worth a lot** (+11 to +18 win a point). Should the M4 armor numbers (Fortified, Exposed, shields) be reviewed in the ETH-199 and ETH-205 specs? Recommend yes.

## Notes
- For ETH-146 (M4 balance pass): trim Finesse accuracy and evasion from 0.3 to 0.25 if Finesse still leads after ETH-208 lands. Also run the T2 check for the Grit armor row (100 seeds per class with Human, plus Stonekin), and measure armor-sensitive M4 content (Fortified, Exposed, shields): one armor was worth +11 to +18 win here.
- Related findings from ETH-177: accuracy and evasion clamp at 0, so Finesse below 5 has no penalty; damage and accuracy are fractional but used rounded (ETH-181 fixes the display).

## Log
- 2026-11-24: Created from the ETH-177 review; Nate put it in M4.
- 2026-12-04: Started (wave 1 of M4), branch `eth-182-attribute-revisit`. A Sonnet agent measures each attribute per point and writes a proposal for Nate's spec gate. ETH-037 (ability engine) starts once that spec is approved, since ability damage and healing scale from attributes.
- 2026-12-04: Measured per point (100 seeds, a temporary local patch, reverted) and wrote the proposal for Nate's spec gate. Grit is weakest only for high-Grit classes; the recommended job is armor.
- 2026-12-04: Nate approved option A (decisions above). Built: `ATTRIBUTE_FORMULAS` row Grit to armor, 0.125 a point above 14, with a new optional `min` on `AttributeFormula` (`formulaValue`, `attributeForPoints` helpers); the Codex and attribute tooltip text says "rounded in combat: 1 at 18, 2 at 26"; the Prepare preview uses the same helper; tests at Grit 14/17/18/25/26, Stonekin and the text. T0 (20 seeds, vs `origin/main`): Outrider, Lorekeeper and Reaver hashes identical; Vanguard and Stonekin Vanguard differ in all 20, as expected. Smoke (50 seeds, vs main on the same seeds): Vanguard/Human win 20% to 26%, depth 6.6 to 6.8; Vanguard/Stonekin 16% to 36%, depth 6.3 to 6.9 (above the 15-25% band, within noise of 50 seeds; ETH-146 decides on `budgetMul` or the rate). Status review.
- 2026-12-04: Reviewed (diff, `npm run check` 1957 tests green, T0 Outrider and Lorekeeper 20/20 identical) and approved for merge. The Stonekin, Finesse and armor follow-ups are carried into ETH-146. Status done.
