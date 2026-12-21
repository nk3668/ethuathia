# ETH-166 handover for Gemini

**Closed 2026-12-21 (Nate).** The Underfold pass is on `main` and M5.5 is done. The remaining acceptance checks are in [ETH-360](tools-balance/ETH-360-dungeon-acceptance-sweep.md). Everything below is history.

**Updated 2026-12-21 · M5.5 Wave 13 · Underfold balance pass complete on `eth166-underfold` @ `e16fb50`, awaiting Nate's review**

The Underfold pass is implemented and verified on local branch **`eth166-underfold`** (gameplay commit **`e16fb50`**, branched from `main` @ `2a946d3`). **Do NOT merge or open a PR without Nate's approval.**

- **Official 100-seed CLI gate (`e16fb50`, 0 turn caps across 480 runs):**
  - `uf_fresh_1` (20s, solo Vanguard): **0.0%** win, mean depth **4.0** (F3+ 85%).
  - `uf_prog_sweep` (40s×4, mono-Vanguard, 0 tal): **0%** win, strict level progression `3.88 < 7.28 < 8.05 < 9.30` (`member mean 3.88 < 6.80 < 7.53 < 8.09`).
  - `uf_mixed` (100s, 4p, 0 tal): **2.0%** win, mean depth **13.6** (0.67× Renown/hr, 0.83× Trophies/hr vs OD).
  - `uf_ready_3` (100s, 3p `van,lore,out`, T1 + 25 random tal): **42.0%** win, return loss **4.5%** (1+1/44), 1.32× Renown/hr, 1.42× Trophies/hr.
  - `uf_ready` (100s, 4p `van,lore,reav,out`, T1 + 25 random tal): **40.0%** win (40v/5r/55w), return loss **15.2%** (2+5/46), **9,602 Renown/hr (1.38× OD)**, **14,776 Trophies/hr (1.50× OD)**, GH T3 band alone **6.7 runs**. Boss falls: `old_ironbole:13`, `unsworn_castellan:10`, `tidemarshal:9`, `reliquarian:8` (`deepmaw:8`).
  - `uf_stuck_by_rule` (20s): 91 stuck events in 19 runs; 55/91 (60.4%) are `act.pick_up` + `act.drop_lowest` (tracked in [ETH-337](adventurer-ai/ETH-337-underfold-party-pickup-stalls.md)).
- **Verification:** `npm run check` (`304/304` files, `3,812` tests), `validate:content` (0 problems), **Old Delve T0 identity 20/20 identical** on fresh solo & progressed mixed-4 vs `main`.
- **Local report:** `C:\Users\NatePC\ethania\.sim-compare\eth166-underfold\ETH-166-underfold-tuned.html` (gitignored, includes before/after telemetry, 100-seed gate, bosses, ETH-315 Black Fathoms, deep loot audit, pacing & stuck-by-rule).
- **Follow-ups filed:** [ETH-351](combat-items/ETH-351-unique-legendary-effects.md) (Unique-effect legendaries beyond stat bundles) and [ETH-352](tools-balance/ETH-352-speed-up-sim-gate-cohorts.md) (M6.1 headless sim gate speedup).
- **Next step:** Nate reviews the tuned report & metrics, then approves PR/merge to `main`. Deferred 200-seed T3 acceptance suites stay on hold until `ETH-352` speeds up deep-floor runs.

---

*(Prior 2026-12-21 Old Delve merge note archived below for reference.)*

**Updated 2026-12-21 · M5.5 Wave 13 · Old Delve pass & ETH-350 merged in [#308](https://github.com/nk3668/ethuathia/pull/308)**

The Old Delve armor/monster/XP/Runeward/Pyrecaster slice (`eth166-gemini-armor`, commits `d4732d5`, `2152ab0`, `5cf715b` on top of `eth166-codex-balancing` @ `573d9e4`) merged into `main` via PR [#308](https://github.com/nk3668/ethuathia/pull/308) with Nate's explicit independent-review waiver (2026-12-21). **ETH-350** is now `done`. **ETH-166** stays `in-progress` for the remaining Underfold pass, deferred 200-seed acceptance suites, and follow-up unique legendary item effects. The three Wave 13 worktrees (`eth166-gemini-armor`, `eth166-codex-balancing`, `eth350-mistcaller`) were cleaned up after merge; local evidence remains under `C:\Users\NatePC\ethania\.sim-compare\eth166-gemini-armor\` (HTML report `ETH-166-gemini-armor.html`, 3,320 runs) and `C:\Users\NatePC\ethania\.sim-compare\eth350\`.

**Next actions:** Set Underfold target bands with Nate, run a dedicated Underfold monster balance pass, revisit 200-seed acceptance criteria in [ETH-166](tools-balance/ETH-166-foes-and-loot-balance-pass.md#acceptance-criteria), and scope a follow-up item for truly unique legendary/artifact effects (e.g., 1/run fatal-blow revival at 75% HP/MP via `selfWouldFall` + `intercept`).

---

*(Prior 2026-12-19 handover archived below for reference.)*

**Updated 2026-12-19 · M5.5 Wave 13 · Old Delve tuning in progress**

Resume in the existing **`eth166-codex-balancing`** worktree. The latest gameplay change is `016d8cd`. The first results record is `0517ae6`. Later documentation commits are expected. The experimental branches are local to Nate's PC. No balance PR has been opened. Only the earlier AI fix has merged into `main`.

**First decision for Nate.** The next candidate is a minimum damage rule for heavily armored party members. It kept the weaker classes' observed win counts steady in a small trial. It still left every relic carrier alive on the return. Recheck the middle boss and the climb separately before proposing a permanent change. No armor or enemy-stat change has been approved.

## Resume safely

Run in PowerShell on Nate's machine. If you have only a remote checkout, ask for the local branch or a Git bundle. The experiments are absent from remote `main`.

```powershell
Set-Location -LiteralPath 'C:\Users\NatePC\ethania\.claude\worktrees\eth166-codex-balancing'
git status -sb
git worktree list
git log --oneline 06f757b..HEAD
git diff --stat 06f757b...HEAD
```

Read [the ticket and acceptance criteria](tools-balance/ETH-166-foes-and-loot-balance-pass.md), [ETH-350](characters/ETH-350-mistcaller-damage-balance.md), [difficulty targets and measurement rules](../docs/DIFFICULTY_PHILOSOPHY.md) §§2 and 9, [project guidance](../CLAUDE.md) §9 and [the wave workflow](WORKFLOW.md). Coordinate ownership with Nate before starting. Use the existing branch for the combined experiment. Leave both worktrees intact while active. Their `node_modules` entries are junctions into the main checkout.

## What is already done

| Commit | Scope | Where to look |
| --- | --- | --- |
| `06f757b` on main | [ETH-349](adventurer-ai/ETH-349-pursuit-floor-budget.md) merged through [PR #307](https://github.com/nk3668/ethuathia/pull/307). Charge and Finisher yield to the existing floor safety rule when stairs are reachable. | `test/sim/floorNet.test.ts`. Reaver seed 35 and mixed four-habit seed 11 now win. Only these two hashes changed in 60 matched runs. |
| `e429972` | Old Delve adds 10% to rolled return-wave size on average. A separate seeded roll handles fractions. Explicit counts, depth shifts and the Underfold keep their old behavior. | `src/content/dungeons.ts`, `src/sim/combat/encounterSurge.ts`, `test/sim/returnTrip.test.ts` |
| `0836ff8` | Runeward starts with one Thunderpod, giving Aegis a control action. | `src/content/classes.ts`, `test/tools/tactics.test.ts` |
| `016d8cd` | Mistcaller with Damage gets +1 MP recovery. Base combat interval drops from 8 to 7 own turns. Calm recovery stays at 3. Tideweaver remains the default. | `src/content/tactics.ts`, `src/content/tacticFit.ts`, `test/sim/tacticsFit.test.ts` |
| `0517ae6` | Ticket logs, design notes and measurements for the above work. | [ETH-166](tools-balance/ETH-166-foes-and-loot-balance-pass.md) and [ETH-350](characters/ETH-350-mistcaller-damage-balance.md) |

The sibling `eth350-mistcaller` worktree at `dfd6910` preserves the isolated Mistcaller comparison against `06f757b`. Its gameplay changes are already included in the combined branch. **Do not apply the worker commit again.** Terra handled the Runeward kit and Sol investigated Mistcaller. Codex integrated and tested the changes.

## Decisions and boundaries

- Nate approved the three experiments above on a separate branch. Keep them separate from main pending independent review. The review waiver for #307 applied only to ETH-349. Follow [PR-FINISH.md](PR-FINISH.md) when publication or merge is requested.
- Hold XP and Vanguard changes. Aim for finishes around level 8–9 with room for stronger runs to go higher. Tripling costs after 6 reduced Mistcaller to 1/20 wins in the earlier trial. The unimplemented curve `13L(L−1) + 80 max(0,L−6)²` preserves levels 1–6. It projects a 9.06 mean on 47 historical Vanguard wins with fixed earned XP. A new simulation is required to measure survival.
- Leave loot and healing until class and defensive tuning settle. Keep the intentionally fragile 3 HP spore puffs. Finish the Old Delve before setting Underfold targets with Nate. The 200-seed acceptance and extended soak suites are on hold. Keep the regular built-in soak.
- Preserve seeded determinism and offline operation. Use ESLint, keep LF endings and avoid Prettier writes. Do not run Claude unless Nate explicitly requests it for the task.

## Findings that matter for the next decision

The return already uses an enemy pool near bottom Danger. A ten-floor run draws Danger 8–10 even near the exit, subject to ecology and fallback. Across 20 seeds each for fresh solo Vanguard, progressed four Vanguards and a progressed mixed four, surge spawns rose from 2,615 to 2,886. All 59 relic-bearing parties escaped in each group.

| Group | New pursuers killed in one hit | Incoming surge strikes reduced to one damage |
| --- | ---: | ---: |
| Fresh solo Vanguard | 72/394 | 671/673 |
| Progressed four Vanguards | 80/848 | 1,560/1,663 |
| Progressed mixed four | 270/867 | 419/681 |

Count only newly spawned pursuers. One shot means the first HP loss killed a full-health monster. Incoming strike damage is measured after armor and before wards or remaining-HP limits. Total armor includes equipment, Grit and tactics. The data do not isolate gear alone.

- **Monster stats.** +25% base HP for pursuers cut solo one-shots to 12/393, but all 19 relic carriers still escaped. With +1 base damage instead, 626/660 landed blows still dealt one. Swarms and choirs accounted for 60 of 72 baseline solo one-shots. Giants and cavern brutes survived the opening hit and still dealt one on all 85 hits combined.
- **Armor.** D is incoming strike power and A is total party armor. In whole-run trials, replacing flat subtraction with `max(1, round(5D/(5+A)))` cut solo Vanguard wins from 19 to 14 and Runeward from 6 to 2 out of 20. The gentler `max(1, D−A, round(D/3))` gave 17 Vanguard, 6 Runeward, 5 Tideweaver and 20 mixed wins. It cut solo Vanguard one-damage surge hits to 55.6%. All remaining relic carriers still escaped. Both formulas exist only in local experiments.
- **Runeward.** Aegis used the pod in 50/50 fresh solo runs. Wins stayed at 16/50, with three gains and three losses. Foreman deaths fell from 17 to 13. The pod enables the role, but overall survival is still an open question.
- **Mistcaller.** Original Damage won 9/40, Tideweaver 14/40. With the approved bonus and larger surge, Damage won 15/40 and Tideweaver 14/40. Damage still had 17 Foreman deaths versus 9. This one-win difference is too small to establish superiority. The isolated three-person mixed test won 20/20 with and without the bonus.

## Verification and reruns

Typecheck, lint, content validation and 3,802 tests across 304 files passed. These commands run from the combined worktree. The first comparison stops deliberately during descent. All 20 hashes matched there. At full length the 19 returning runs changed as expected, while the seed 14 wipe matched. On the isolated Mistcaller branch all 20 full-length Vanguard hashes matched.

```powershell
$env:VITEST_MAX_WORKERS='3'
npm.cmd run check
npm.cmd run validate:content
npm.cmd run sim -- --seeds 20 --jobs 2 --cap 1400 --compare 06f757b
npm.cmd run sim -- --seeds 20 --jobs 3 --compare 06f757b
npm.cmd run sim -- --class runeward --seeds 50 --jobs 3
npm.cmd run sim -- --class mistcaller --seeds 40 --jobs 3
npm.cmd run sim -- --class mistcaller --role damage --seeds 40 --jobs 3
npm.cmd run sim -- --preset progressed --party 4 --seeds 20 --jobs 3
npm.cmd run sim -- --preset progressed --classes vanguard,lorekeeper,reaver,outrider --seeds 20 --jobs 3
```

**Local evidence.** These files are ignored by Git. Paths below start at `C:\Users\NatePC\ethania`. Preserve the original cohorts.

| Location | Contents |
| --- | --- |
| `.sim-compare/eth166-c68a8e0/` | Pre-fix baseline, `ETH-166.html`, configuration CSV, per-seed traces and AI loop replays |
| `.sim-compare/eth166-trial-51677e4/` | AI-fixed XP and surge trials, `ETH-166-trials.html` and `trials.csv` |
| `.sim-compare/eth166-codex/` | Combat observations and prototype variants in `measure.mjs` and per-seed JSON. Modes `live`, `hp`, `damage`, `curve` (surge only), `all` (whole run percentage), `limit` (whole run minimum). |
| `.claude/worktrees/eth350-mistcaller/.sim-compare/eth350/` | Mistcaller role prototypes and mixed party scripts and results |
| `.claude/worktrees/eth166-codex-balancing/` | Integrated headless reports `mist-default.local` and `mist-damage.local` |

The local measurement scripts cache compiled simulator bundles and skip existing JSON. They use source substitutions for prototypes. Use a new results directory for a new build, verify each hook and compare untreated hashes to the actual CLI before interpreting changes. The standard CLI does not expose per-hit armor or one-shot attribution.

## Next session

1. Check branch status and Nate's latest decisions. Confirm any new combat spec before editing gameplay. Start with held-out seeds 21–40 for armor, recording deaths by floor and foe, relic acquisition, return wipes and floor 3 reach. Keep the original 1–20 comparison.
2. Investigate Foreman Dunmarrow and his guards separately from the return. Check whether the Runeward uses its one control item too early. Compare Damage and Tideweaver on new seeds before considering another buff.
3. Revisit XP, then loot and healing. The open [ETH-166 checklist](tools-balance/ETH-166-foes-and-loot-balance-pass.md#acceptance-criteria) still governs party-size ordering, composition, rewards, Underfold and acceptance. Short trials cannot close it.

**Maintenance.** Update this file alongside ETH-166 changes and after material experiments or decisions. Refresh the date, last relevant code commit, approved scope, verification, local evidence and next action. Keep the ticket logs authoritative and record any handoff or change of owner there.
