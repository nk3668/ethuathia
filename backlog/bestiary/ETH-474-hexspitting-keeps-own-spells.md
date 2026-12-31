---
id: ETH-474
title: Let a Hexspitting monster keep using its own support spells
type: bug
status: done
priority: P2
milestone: M6.1
epic: bestiary
size: S
depends_on: []
created: 2026-12-30
updated: 2026-12-30
---

## Summary
The Hexspitting trait makes a monster fight as a caster by replacing its whole rule list, so a monster with a support spell of its own never casts it again.

## Why
`monsterRules` (`src/content/monsters.ts`) returns `ROLE_RULES[role]` whenever a template changes the role. The caster rules have no row for healing, spurring on, warding, cleansing, laying a zone or hatching. Found in ETH-348, where every Vow-keeper that had an ally to cleanse and didn't was Hexspitting.

Ten monsters are affected: Moss tender, Gloomchanter, Grave cantor and Gran Hollowmoss (heal, spur on), Dipper and Vigil lector (ward), Thurifer (smoke), Husk nurse (hatch), Orchard drover (spur on) and Vow-keeper (cleanse).

## Acceptance criteria
- [x] Each of the ten, made Hexspitting, still has a rule for each support spell it owns, ahead of the caster rules.
- [x] In a fixed-seed fight on a hand-built map, a Hexspitting Vow-keeper casts the Rite of absolution on an afflicted ally, and spits its hex when there is nobody to absolve. The test fails without the fix.
- [x] The same for one monster that follows its role's rules (a healer or a warder).
- [x] A Hexspitting monster with no support spell has exactly the caster rules, as now, and so does every monster without a role-changing trait keep its own.
- [x] A guard over all monsters and all role-changing templates fails if a future one loses a support spell this way.
- [x] The trait's Codex text says that it keeps its own spells.

## Spec (approved by Nate, 2026-12-30)
**In short:** a monster whose trait changes its role uses its own support spells first, then fights as the new role does.

**The change:** in `monsterRules`, when the role changes, take the monster's old rules (`def.rules`, or its old role's), keep the rows that cast a support spell the monster has and that the new role's rules lack, in their order and with their parameters, and put them before the new role's rules. The support actions are `act.mend_ally`, `act.bolster_ally`, `act.ward_ally`, `act.absolve_ally`, `act.lay_zone` and `act.hatch`.

**Only spells carry over.** Movement and fighting come from the new role. A Hexspitting Hanging side still doesn't hang still, as now.

**Text:** the Hexspitting description gains a short clause saying it keeps its own spells. Update the lines on role overrides in `docs/ARCHITECTURE.md`.

**Unchanged:** spell costs, cooldowns, MP, trait odds, threat, random draws, and how players' tactics classify the monster.

**Saves:** no `STATE_VERSION` bump. A monster already alive in a saved run keeps the rules it was saved with. If an invariant or load check compares them with fresh ones, stop and report it.

**Not chosen:** fixing only the Vow-keeper.

**Measured** (throwaway prototype on 5c81cef2's game code, seeds 1 to 20 per row; stuck events / deaths / mean depth / wins):

| Setup | Now | This fix |
|---|---|---|
| Mixed party, Old Delve | 0 / 5 / 10.70 / 20 | 0 / 7 / 10.70 / 20 |
| Mixed party, Underfold | 5 / 80 / 11.30 / 0 | 3 / 78 / 12.10 / 1 |
| Four Tanks, Old Delve | 10 / 25 / 10.70 / 17 | 8 / 23 / 10.70 / 17 |
| Four Tanks, Underfold | 2 / 80 / 8.25 / 0 | 2 / 80 / 8.15 / 0 |

23 of the 80 runs changed. In a staged Hollow Court (`tools/measure-court-rite.ts forced_control 1 20 2500 12`), chances to absolve that weren't taken went from 9 to 0.

**Runs:** the same four setups and the staged Court on the finished commit. They should match the table.

## Notes
- Settings: mixed party `--classes vanguard,lorekeeper,reaver,outrider --preset progressed`; four Tanks `--party 4 --role tank`.
- Peer review: High (AI rules). Nate waived it on 2026-12-30, so a fresh `eth-reviewer` reads it.

## Log
- 2026-12-30: Filed from the [M6.1 closing summary](../M6.1-SUMMARY.md). Nate wants it fixed in M6.1, for all ten monsters, and approved the spec above. Built by Claude in M6.1 wave 7, on `eth-474` (worktree `.claude/worktrees/eth-474`), cut from `m61-wave-7`.
- 2026-12-30: Built in 35c80efa, [PR #501](https://github.com/nk3668/ethuathia/pull/501) into `m61-wave-7`. Scope and evidence checked: only the files the spec calls for, and the four setups match the table above, with 23 of 80 runs changed. The staged Court has no missed chances to absolve.
- 2026-12-30: A fresh Claude reviewer read it at 35c80efa and found nothing blocking. The guard test missed a support spell cast by an unlisted action, the trait text read awkwardly, the heal check was duplicated and one doc line was too broad. All four are fixed in 2b138324 (text, a UI helper, a doc and a test, so nothing that affects a run), read by the orchestrator. Typecheck, lint and 6,798 tests pass on 2b138324. No browser check: the only thing players see is the trait's text.
