# ETH-348 Spike Report: Rite of Absolution in Hollow Court Encounters

- **Revision measured:** `b5695310cf44f0698a07aea58d50453f4adc2e47` (`origin/m61-swarm-b`)
- **Tool:** [`tools/measure-court-rite.ts`](../../tools/measure-court-rite.ts) (offline, deterministic, `<= 20` seeds per invocation)
- **Scope:** measurement only — no gameplay, monster, ability, or balance changes.

## Commands

```bash
tsx tools/measure-court-rite.ts ordinary 1 20 25000
tsx tools/measure-court-rite.ts ordinary 20 1 25000          # diagnostic rerun for seed 20 templates/source/entry levels
tsx tools/measure-court-rite.ts forced_ordinary 1 20 2500 12
tsx tools/measure-court-rite.ts forced_control 1 20 2500 12
```

## Sample Setups & Core Counts

All three samples use `dungeon.underfold`, `contracts: ['contract.recover_relic']`, and all live floor features enabled (`traps`, `bountyEncounters`, `cursedModifiers`, `sporeBeds`, `legendaries`, `prompts`). Each sample uses seeds `1..20` (`<= 20` seeds).

| Metric | Sample 1: `ordinary` | Sample 2: `forced_ordinary` | Sample 3: `forced_control` |
|---|---|---|---|
| Seed range | `1..20` | `1..20` | `1..20` |
| Party (Human) | Vanguard, Outrider, Lorekeeper, Reaver (no talents) | Vanguard, Outrider, Lorekeeper, Reaver (no talents) | Vanguard (`taunt`, `sunder`), Outrider (`pinning_shot`, `hamstring`), Lorekeeper (`frailty`), Mistcaller (`kindle`, `grasping_tide`) |
| Entry mode | Full run from floor 1 (cap 25,000 steps) | Placed at `courtSpan.from` at level 12 (cap 2,500 steps) | Placed at `courtSpan.from` at level 12 (cap 2,500 steps) |
| Runs reaching Hollow Court | **1 / 20** (seed 20, victory at depth 25; 19 wiped at depths 4–17) | 20 / 20 (20 wipes) | 20 / 20 (20 wipes) |
| Court floors entered | 4 (`d22`–`d25`, seed 20; entry mean lvl 12: `[15, 6, 20, 7]`) | 20 | 20 |
| Vow-keepers spawned on Court | 47 | 189 | 189 |
| Vow-keepers seen / engaged | 40 / 40 | 27 / 26 | 26 / 25 |
| Vow-keepers killed (total / no Rite cast / MP>=2 / no cast & MP>=2) | 46 / 23 / 34 / 17 | 8 / 3 / 8 / 3 | 14 / 3 / 13 / 3 |
| Vow-keeper decisions (all / engaged) | 25,602 / 1,026 | 34,076 / 730 | 21,683 / 629 |
| Harmful afflictions applied to Court allies (while a keeper alive) | 900 (`burning`: 900) | 135 (`stunned`: 73, `burning`: 43, `hobbled`: 19) | 491 (`burning`: 119, `rooted`: 97, `exposed`: 85, `weakened`: 57, `stunned`: 47, `chilled`: 30, `bleeding`: 28, `hobbled`: 18, `taunted`: 10) |
| Harmful afflictions applied to Vow-keeper itself | 149 | 4 | 62 |
| `ability.m_rite_of_absolution` casts | **81** (23 distinct keepers) | **14** (8 distinct keepers) | **56** (19 distinct keepers) |
| `ability.m_warding_rite` casts (total / by Vow-keeper) | **0 / 0** | **0 / 0** | **0 / 0** |
| Rite casts removing >= 1 harmful status | **81 / 81 (100%)** | **14 / 14 (100%)** | **56 / 56 (100%)** |
| Total harmful statuses cleansed | **81** (`burning`: 81) | **14** (`stunned`: 7, `hobbled`: 5, `burning`: 2) | **97** (`exposed`: 21, `rooted`: 18, `bleeding`: 16, `weakened`: 14, `burning`: 12, `chilled`: 9, `hobbled`: 5, `stunned`: 1, `taunted`: 1) |
| Statuses cleansed per cast | 1.00 | 1.00 | 1.73 |

Note: `ability.m_warding_rite` is held only by `monster.vigil_lector` (not `monster.vow_keeper`), and no Vigil lector spawned or cast it in the Hollow Court across any sample.

## Limiting Factors on Engaged Decisions

When a Vow-keeper sees an enemy (`cond.enemy_visible` true), each decision falls into one primary bucket:

| Limit / outcome (engaged decisions) | `ordinary` (n=1,026) | `forced_ordinary` (n=730) | `forced_control` (n=629) |
|---|---:|---:|---:|
| `eligible_cast` | 81 (7.9%) | 14 (1.9%) | 56 (8.9%) |
| `no_afflicted_ally` | 510 (49.7%) | 694 (95.1%) | 362 (57.6%) |
| `only_self_afflicted` (`notSelf: true`) | 142 (13.8%) | 3 (0.4%) | 72 (11.4%) |
| `only_asleep_ally_afflicted` | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| `cooldown` (5 turns) | 253 (24.7%) | 12 (1.6%) | 85 (13.5%) |
| `no_mp` (< 2 MP) | 14 (1.4%) | 0 (0.0%) | 0 (0.0%) |
| `out_of_range` (> 4 tiles) | 1 (0.1%) | 7 (1.0%) | 41 (6.5%) |
| `no_los` | 0 (0.0%) | 0 (0.0%) | 4 (0.6%) |
| `silenced` | 0 (0.0%) | 0 (0.0%) | 0 (0.0%) |
| `eligible_not_chosen` | **25 (2.4%)** | 0 (0.0%) | **9 (1.4%)** |

Per-target limits on engaged decisions (counting every awake afflicted ally when the keeper acts):
- `ordinary`: cooldown 253, no MP 14, out of range 1, no LOS 0, silenced 0, cast target 81, other eligible target 3.
- `forced_ordinary`: cooldown 12, no MP 0, out of range 7, no LOS 0, silenced 0, cast target 14, other eligible target 1.
- `forced_control`: cooldown 105, no MP 0, out of range 50, no LOS 4, silenced 0, cast target 56, other eligible target 12.

Across non-engaged decisions (when an afflicted ally existed on the floor, typically a burn ticking after combat or across rooms), `enemy_not_visible` accounted for 5,029 (`ordinary`), 2,146 (`forced_ordinary`), and 6,164 (`forced_control`) decisions.

## Key Findings

1. **The mechanic fires reliably and cleanly once a party reaches the Court.** In every sample, **100% of Rite casts** cleansed at least one harmful status (81/81, 14/14, 56/56). Against a control/debuff party, each cast stripped an average of **1.73 harmful statuses** across 9 distinct affliction types.
2. **Absent targets and cooldown — not MP or silence — are the main limits.**
   - Most engaged decisions simply have no afflicted ally (`49.7%`–`95.1%`) or only the keeper itself afflicted (`notSelf: true`, `0.4%`–`13.8%`).
   - When an ally *is* afflicted, the **5-turn cooldown** dominates (`253` engaged decisions in seed 20, `85` in `forced_control`), while `no_mp` happened only `14` times in the entire 20-seed ordinary sample (`0` in both forced samples).
   - **MP=10 rarely runs dry** before a keeper dies: 34 of 46 killed keepers in seed 20 (and 17 of 23 that never cast Rite), 8 of 8 in `forced_ordinary`, and 13 of 14 in `forced_control` died holding `>= 2 MP`.
   - Positioning (`out_of_range` / `no_los`) is minor: 0.1%–6.5% range-limited, 0.0%–0.6% LOS-limited.
   - `silenced` was 0 across all samples.
3. **Real structural finding: `template.hexspitting` strips `act.absolve_ally`.**
   - Across the 20-seed floor pool, 8 of 189 Vow-keepers (4.2%) rolled `template.hexspitting` (and 2 of 47 in seed 20).
   - **100% of `eligible_not_chosen` engaged decisions** came from `template.hexspitting` keepers (`25` in seed 20: 11 `template.hexspitting`, 14 `template.hexspitting+template.ironclad`; `9` in `forced_control`: 9 `template.hexspitting`).
   - Cause: `template.hexspitting` sets `role: 'caster'` (`src/content/monsterTemplates.ts:248`), and `monsterRules()` (`src/content/monsters.ts:344-347`) replaces the monster's custom `def.rules` with `ROLE_RULES[role]` whenever `role !== def.role`. Those keepers therefore cast `ability.m_sour_hex` instead of ever casting `ability.m_rite_of_absolution`.
4. **Low ordinary sample reach is an Underfold survivability signal, not a Rite bug.** Only 1 of 20 untalented Underfold runs (seed 20, equipped with a burning source on the party) reached the Hollow Court; the other 19 wiped at depths 4–17. Note also that seed 20's `forced_ordinary` burn count (43) came from floor loot / burning weapons picked up during the run.

## Recommendation for ETH-166

- **No urgent Rite-specific tuning change is required before ETH-166:** Rite of absolution already fires frequently, cleanses 100% of the time it is cast, and strips multiple stacked debuffs against control parties.
- **Inputs for ETH-166 to evaluate:**
  1. **MP pool vs. cooldown:** If Vow-keepers are intended to "run dry" during a fight (`src/content/courtMonsters.ts:87-91`), 10 MP (5 casts) with a 5-turn cooldown rarely runs out before the keeper dies. ETH-166 can evaluate whether `mp: 10` / `cooldown: 5` feels right once the Underfold balance sweep runs.
  2. **Follow-up bug/design check (optional):** Decide whether `template.hexspitting` (or role-changing templates in general) should replace a monster's signature custom rules (`act.absolve_ally`) or keep custom signature rules ahead of `ROLE_RULES[role]`. File as a separate idea/bug if desired rather than folding into ETH-166 tuning.
  3. **Ordinary Underfold reach:** Untalented 4-class parties reached the Court only 1/20 times; Underfold depth/survivability belongs to ETH-166's full balance pass.
