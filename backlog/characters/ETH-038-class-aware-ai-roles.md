---
id: ETH-038
title: Class fit for tactics - class-only options and bonuses for a good fit
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-162, ETH-193, ETH-205]
created: 2026-11-17
updated: 2026-12-05
---

## Summary
M3 gives every class a default tactics build, and lets any adventurer take any role, range, focus or habit (`CLAUDE.md` §5.2). This item makes class matter in those choices:
- options can be class-only (`requires`)
- options that fit the class give a bonus (`favors`)
- default builds are retuned around the M4 signature abilities

## Why
Without this the AI wastes class depth. See `CLAUDE.md` §5.2 and §5.3.

## Acceptance criteria
- [x] The `requires` and `favors` fields on tactic defs (validated since ETH-162) take effect. The tactics panel shows why an option is unavailable or favored.
- [x] At least one class-only option per M4 class, e.g. a signature-ability role.
- [x] Class default builds are retuned with the starting abilities (ETH-205).
- [x] The trace names the option and the class fit behind a decision.
- [x] Sim tests with hand-built maps cover each class-only option.

## Notes
- Talent nodes can unlock tactic options too (ETH-088).
- The Outrider's default build is neutral because the Scout role and Close support cost wins in M3. Once it carries a bow (ETH-208), check whether Back line suits it better.
- Nothing reads `requires` or `favors` today: not `picksProblems` (`src/content/tactics.ts`), `isTacticAvailable` (`src/meta/prepare/tacticPicks.ts`) or `applyAdventurerBuild` (`src/meta/loadouts.ts`). `checkUpgradeTrees` already forbids locking a tactic that a class default build uses; keep that guard working with class-only options.

## Spec
Written 2026-12-05 for Nate's review. Nate answered it on 2026-12-05; the answers and what was built are in "As built" at the end of this section. Where the two differ, "As built" wins.

### 1. What `requires` and `favors` do
- **`requires: { classes }`** means class-only. An adventurer of another class can't take the option.
- **`favors: { classes, bonus }`** means a good fit. Anyone can take it. An adventurer of a listed class who has it picked gets a small stat bonus. `bonus` is new: a list of `{ stat, amount }` (at most two entries, flat, small; stat ids from `STAT_IDS`).
- A class-only option may also carry `favors`, but the plan has none do: being class-only is its reward.

**Where `requires` is enforced** (one helper, `tacticFitProblem(def, classId)`, in `src/content/tactics.ts`; every place below calls it):

| Place | What happens to a class-only pick for the wrong class |
|---|---|
| Prepare pickers and the in-run picker | Option is listed, disabled and labelled "Reaver only" (never hidden, so the player learns it exists). |
| `setTactics` and `createRun` (`tacticPickProblems`, `picksProblems` get the class) | Rejected with a message ("Berserker is for Reavers"). Stale or hand-edited picks never reach the sim. |
| `applyAdventurerBuild`, loadouts, saved builds | Skipped with the existing `wrongClass` reason (it already exists for talents). The slot keeps its current playable pick, as for a locked option. The skip summary reads "Berserker (Reaver only)". |
| `playablePicks` (roster record at run start) | Dropped, so the class default applies. Never blocks a run starting. |
| Class changes in a slot | Same as above: the class-only pick falls back to the new class's default on that axis. A note says so on the Prepare screen. |
| Random recruits | Use the class default build, which may use that class's own options. Never another class's. |
| Found-in-the-dungeon companions (M7) | Take their class's default. No new rule. |

- A pick can only be class-only **or** unlockable by the Library, never needed by a default build while locked. `checkUpgradeTrees` already refuses to lock a default build's pick. It stays as is. The four signature options below are **free** (no Library node), so they can be defaults.
- New content check: a class's default build may only use options that class can take (`picksProblems` takes the class).
- `requires` and `favors` class ids are already ref-checked.

**What a "favor" bonus is.** While the option is picked, the adventurer gets its `bonus` as a stat modifier from the source "Good fit: <option>". It uses the existing bundle and modifier system, so the stat tooltip lists it by name. The sim applies it from the picks (on `createRun` and on `applyTactics`), so a mid-run swap adds or removes it at once. It is derived from the picks, never stored. Amounts are flat and tiny (+1 accuracy, +1 evasion, +1 armor, +1 damage, +2 MP). At most one favored pick per axis counts, so the most any adventurer gets is a handful of +1s.

### 2. Class-only options (one per class, all on the Role axis)
Each is a **role** with rule rows, built only from existing conditions and actions plus at most one new condition. Rows name ability *tags*, never a spell. Each says in the trace what it did and, with nothing of the tag, "no <tag> ability, fighting normally".

| Class | Option | Requires | Rows (in order) | Idea |
|---|---|---|---|---|
| Vanguard | **Bulwark** | Vanguard | Tank's `cond.ally_ahead -> act.guard_front`, then `cond.control_target -> act.disable_foe { tag: control }` limited to a foe next to it | Tank that also puts its best `control` ability on the biggest adjacent threat first (Shield Bash today). Signature: the stun. |
| Outrider | **Skirmisher** | Outrider | new `cond.shot_clear` (a foe in range of the wielded ranged weapon, none adjacent) `-> act.use_ability { tag: ranged }` | Shoots with its best `ranged` ability whenever it has a clear shot, ahead of the plain baseline attack (Aimed Shot today). Pairs with Back line. |
| Reaver | **Berserker** | Reaver | `cond.reckless_charge -> act.charge` (the Reckless stance's own guarded charge, for this adventurer only) | Walks at the nearest foe instead of waiting for it. Never while fleeing, needing healing or overloaded (same guard as Reckless). Pays off through Blood Tithe on kills. |
| Lorekeeper | **Warden** | Lorekeeper | Healer's rows, then `cond.control_target -> act.disable_foe { tag: control }` | Healer that also throws what it carries that controls (Thunderpod) at the biggest threat when nobody needs healing. Signature: the supplies. |

- Why all Role: one axis is the simplest to build and read, and Role is where rows live. Range and focus have no rows, and a class-only habit would compete for habit slots. Later options may sit on other axes.
- **Mistcaller (ETH-198)** adds its own the same way: one `defineTactic` with `requires: { classes: ['class.mistcaller'] }` and rows by tag (for example `heal` + `damage` spells), and a class default build. No engine change.
- New code: `cond.shot_clear`, `tacticFitProblem`, the fit bonus applier, and `disable_foe` limited to adjacent foes for Bulwark (a param `{ within: 1 }`, if it isn't there already).

### 3. Favored picks (good fit, with bonus)
| Class | Favored options | Bonus each |
|---|---|---|
| Vanguard | Tank (role) | +1 armor |
| | Protect allies (focus) | +1 accuracy |
| Outrider | Back line (range) | +1 accuracy |
| | Keep away (range) | +1 evasion |
| Reaver | Front line (range) | +1 damage |
| | Finisher (habit) | +1 accuracy |
| Lorekeeper | Healer (role) | +2 MP |
| | Back line (range) | +1 evasion |

Good-fit amounts are a first guess. The balance numbers belong to ETH-146, so this item ships them small.

### 4. Class default tactics (retuned)
| Class | Today | Proposed | Reason |
|---|---|---|---|
| Vanguard | Tank, Front line, Protect allies | **Bulwark**, Front line, Protect allies | Same plan, and the stun goes on the right foe first. Falls back to Tank if the smoke run is worse. |
| Outrider | neutral (Damage, Front line, Weakest) | **Skirmisher**, **Back line**, Weakest | Aimed Shot needs the bow in hand, and the bow is wielded on Back line. Back line is also a favored pick. (Scout role and Close support lost wins in M3; this one is measured, see section 7.) |
| Reaver | neutral (the control group) | **Berserker**, Front line, Weakest | Blood Tithe pays on kills, so it should seek them. Kept neutral if it loses wins. |
| Lorekeeper | Healer, Back line, Casters | **Warden**, Back line, Casters | It already carries a Thunderpod and Tar that nothing uses by default. |

The Outrider's default Range is settled as **Back line** (not Keep away: Keep away steps back from foes other allies fight and has no good-fit gain beyond evasion). If Back line costs wins at party 3, the fallback is neutral with the Skirmisher role only. Then the player picks Back line.

### 5. UI
- **Option label** in every select: "Berserker (Reaver only)" when unavailable (disabled), and "Back line (good fit: +1 accuracy)" when favored for the adventurer's class. Locked-by-Library keeps its padlock text. The class state is always text, never colour alone, and the existing locked/blocked styles are reused.
- **Tooltip** (`OptionTooltip`): a "Class" line. Examples: "Only Reavers can take this." / "Good fit for Outriders: +1 accuracy.". There is no "bad fit" text: a poor fit has no penalty. It also shows the hit count.
- **Option summary under the select** shows the same line once.
- **Skips** from loadouts and class changes use `formatSkippedOptions`: "Berserker (Reaver only)".
- **Party card line** names the class in the intent when a fit option acts: "Skirmisher: shooting the Goblin archer with Aimed Shot".
- **Codex:** the tactics entries get a "For" line (class-only or favored classes, plus bonus).
- **Log:** a fit option's actions already log as `tactic`; the first line of the trace names the option, and a good-fit bonus is logged once at run start: "Rook gets +1 accuracy (good fit: Back line)." It is a normal log entry of the "AI" kind.

### 6. Tests, guards, saves
- **Hand-built maps, fixed seed, one test file per class option** (`test/sim/tacticsFit.test.ts`):
  - Bulwark: ally ahead and an adjacent caster: guards, then bashes; with no `control` ability it says so and plays as Tank.
  - Skirmisher: foe in range and none adjacent: Aimed Shot; foe adjacent: no shot row, plain fight; no ranged weapon wielded: says so.
  - Berserker: calm room with a foe in sight: charges; fleeing or low HP: doesn't; with a healing item and low HP: heals first.
  - Warden: ally at 40% HP: heals first; nobody hurt, big foe in range: Thunderpod; no supplies: says so.
  - Fit rules: `setTactics`, `createRun`, `applyAdventurerBuild`, `playablePicks`, class change; the fit bonus appears and goes away on a swap; stat tooltip names its source; the skip text.
  - Defaults: each class's default build is valid for the class (content check).
- **§11.6 guards:** extend `checkGame`/content checks so (a) every `requires`/`favors` class exists, (b) every class-only option's rows are legal, (c) a class default only uses options its class may take, (d) every class has at least one class-only option, (e) the `core.tactics` invariant also checks that the fit bonuses on an adventurer match their picks, (f) property test: any combination of picks the validators accept never leaves an adventurer with a class-only option of another class.
- **Saves:** roster records store pick ids only, so no migration. Off-class ids already stored (none exist today: nothing is class-only yet) would be dropped at run start. The fit bonus is derived, so `STATE_VERSION` does not change. Rule rows change for adventurers with new picks, so state hashes for runs that use the new defaults differ on purpose.
- **Text:** description and hint for every new option, Codex "For" line, tooltip lines, log lines (above), trace text for each new row.

### 7. T0 and balance plan
- Default-pick changes change outcomes on purpose, so they go in **their own commit** and are measured apart:
  1. **T0 identity** (`npm run sim -- --seeds 20`, origin/main vs the branch) with the four class defaults **reverted to today's** and the fit bonuses switched off by having no one pick a favored option (all defaults are neutral or already today's). Must be identical in turns, depth and wins.
  2. **Smoke run with the new defaults on**, 20 seeds at party 3 (a mix of the four classes) per class change, one at a time (Vanguard, Outrider, Reaver, Lorekeeper), against today's defaults. A default that loses more than 2 wins in 20, as Scout and Close support did, is dropped for that class (neutral or today's pick) and the Log says so. This is a smoke check only. The big composition pass is ETH-146.
  3. A class-only option's own hit rate is checked with `--role ID` for the four roles.

### 8. Open questions for Nate
1. **Bonus type.** Favored picks give flat stat bonuses (+1 accuracy and so on). Alternative: no bonus at all, only the class-only options. **Recommend flat +1 bonuses**, because that is what makes `favors` mean something, and ETH-146 can tune them.
2. **Class-only options all on Role.** Fine for now? **Recommend yes**, with other axes later.
3. **A class-only pick on a class that can't take it** (loadout, saved build, class change): drop it and fall back to the class default, with a note. Alternative: block the loadout. **Recommend drop and note**, as for locked options.
4. **Signature options are free, never behind the Library.** They are defaults, and the guard forbids locking defaults. **Recommend free.**
5. **Outrider default is Skirmisher, Back line, Weakest**, with a neutral fallback if it loses wins. OK? **Recommend yes.**
6. **Reaver stays the control group?** M3 kept it neutral on purpose. **Recommend Berserker default** if the smoke run is no worse; else neutral.
7. **Vanguard and Lorekeeper defaults change** (Bulwark, Warden), also measured. **Recommend yes**, falling back to today's if worse.

### As built
Nate answered the spec on 2026-12-05 (folded in here): good fit gives flat bonuses (ETH-146 tunes them); the four class-only roles are approved, on Role, free, as each class's base option; a class may have several class-only options (the guard stays "at least one"); a talent can grant a tactic option; ship all four new defaults whatever the smoke shows; a wrong-class pick from a loadout, saved build or class change is dropped with a note.

- **Class-only (`requires`)** is enforced by `tacticFitProblem` and `fitChecker` (`src/content/tacticFit.ts`) in `picksProblems`, `createRun`, `setTactics`, the `core.tactics` invariant, `playablePicks`, `fillParty`, `applyAdventurerBuild`, loadouts and the pickers (listed, disabled, "Reaver only").
- **Talent-gated options.** A talent grant `{ kind: 'tactic', tactic }` (rank 1 only, ref-checked) gates the option. There is no `requires.talent` field: the grant is the single source, it mirrors the Library's unlock grants, and a talent tree belongs to one class. An option is talent-gated if any talent grants it, and an adventurer needs a rank in one of those talents. It acts like a wrong-class pick everywhere: listed, disabled, "needs the X talent", dropped with a note from loadouts and builds, and dropped again when a rebuild removes the node. Tested with one test-only option and one test-only node. A class default may never use a talent-gated option (content check).
- **`favors` is an array** of `{ classes, bonus }`, because Back line favors Outrider (+1 accuracy) and Lorekeeper (+1 evasion) with different bonuses. Bonuses are flat `add` modifiers, at most 2 per entry, each at most 3. The bonus is derived live from the picks (`SOURCE_FIT`, "Good fit: <option>"), one favored pick per axis, so a swap adds or removes it at once and nothing is stored (`STATE_VERSION` is unchanged). The start-of-run log line from the spec was dropped: the stat tooltip names the source, and the option tooltip and label show the bonus.
- **Favors added beyond the table:** Bulwark (Vanguard armor +1) and Warden (Lorekeeper MP +2), for parity with Tank and Healer, whose fit they replace as defaults.
- **Roles.** Bulwark and Warden use a new `cond.control_ready` (like `cond.control_target` but it yields to healing, overload and harmful zones) so they never throw or bash ahead of something urgent. `act.disable_foe` needed no `within` param: it works on threats within 5 tiles, and Shield Bash lands on whoever is chosen. Berserker reuses `cond.reckless_charge -> act.charge`.
- **Skirmisher.** `act.use_ability { tag }` only reaches self-targeted sources and does honour an ability's `useWhen`, so it cannot carry Aimed Shot. A bare `act.shoot` row alone would also be redundant: the baseline already shoots. Its real job is to shoot instead of the baseline's `act.hold_range` stepping back behind allies, so the new `cond.shot_clear` (can shoot now, not fleeing, nothing adjacent) gates `act.cast_ability` (Aimed Shot first) and then `act.shoot`, both ahead of any stepping.
- **Defaults.** Vanguard Bulwark, Front line, Protect allies; Outrider Skirmisher, Back line, Weakest; Reaver Berserker, Front line, Weakest; Lorekeeper Warden, Back line, Casters. The four roles are free (starter tactics 14 to 18). Tests that used the Reaver or Outrider as a neutral actor now use `NEUTRAL_REAVER` (`test/setup/neutralClass.ts`) or explicit picks.
- **Balance.** T0 (`--tactics none`, party 3, 20 seeds, vs origin/main): identical, all 20 state hashes the same. Smoke at party 3, one class at a time against origin/main (main to branch): see the PR for the numbers. No class lost wins except the Lorekeeper (95 to 85, two turn-cap runs that the Healer role also shows on the new Back line default). All four roles fire (hits over 20 seeds, mixed party of four: Bulwark 1382, Skirmisher 2011, Warden 1114, Berserker 3399). ETH-146 does the real composition pass.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-11-25: Rewritten for the tactics design (Nate, 2026-11-25). Roles themselves ship in M3 (ETH-193); M4 adds class fit, and off-class picks stay allowed.
- 2026-12-04: Depends on ETH-205 (the starting abilities, split out of ETH-037) for the default-build retune.
- 2026-12-05: Started (wave 2); spec written for Nate.
- 2026-12-05: Nate answered the spec (class-only roles approved, talent-gated options, flat bonuses, ship all defaults). Built and done: class-only and talent-gated options enforced everywhere, favors, four class roles and defaults.
