---
id: ETH-165
title: Tactics balance pass (M3 capstone)
type: chore
status: done
priority: P1
milestone: M3
epic: tools-balance
size: M
depends_on: [ETH-162, ETH-163, ETH-164, ETH-071, ETH-151, ETH-154, ETH-189, ETH-193, ETH-194, ETH-195]
created: 2026-11-24
updated: 2026-12-04
---

## Summary
M3's balance check, in two stages:

- **Stage 1 (now):** teach the headless harness (`npm run sim`) everything M3 added, so tactics can be set, swept and measured from the command line.
- **Stage 2 (later; Nate starts it):** check three things:
  - class default builds play sensibly
  - good tactic choices beat the defaults by a visible margin with a set limit
  - no single build or stance dominates

  Stage 2 also settles the habit-slot count by experiment.

## Why
"Idle decisions matter" (`CLAUDE.md` §1): tactics must pay off without making the defaults useless. This is M3's milestone balance check (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1).

Nate (2026-12-03): "I don't want to bother with the tests/sweeps/experimenting quite yet however I do want you to enhance the harness runner for the changes we implemented in M3." Do Stage 1 only. Don't run T1–T3 sweeps, retune content or set targets until Nate starts Stage 2.

## Stage 1: harness for M3

Today the harness can only give the whole party one stance (`--stance`), one formation (`--formation`), one habit (`--habit`) or one role (`--role`). It can't field a loadout, mixed per-member picks, the plain baseline, more than one habit, a fixed class mix, or a tactics sweep, and it reports nothing about what the tactics did.

### Party setup flags
- **`--tactics none|defaults`.**
  - `none` gives every adventurer the neutral picks (`NEUTRAL_PICKS`, no habits): the plain baseline AI with no tactics.
  - `defaults` (the default) is each class's default build (`classTactics`), as today.
- **`--range ID` and `--focus ID`.** These complete the per-axis set beside `--role`. They accept ids with or without the `tactic.` prefix, like the existing flags, and reject an option from another axis with the list of valid ones.
- **`--habit ID,ID,...` takes a list,** and **`--habit-slots N`** (1 to `MAX_HABITS`) sets the slot count for the run. With it, a sweep can run 2–3 habits without buying the Guild Hall and Library slot nodes.
  - More habits than slots is an error.
  - An exclusive pair (`exclusiveWith`) is an error, with the content's own message.
- **`--loadout ID`** fields a shipped loadout (e.g. `bold` or `loadout.bold`): its stance, formation and slot *i* go to party member *i*. Rules:
  - Go through `applyPartyLoadout` (`src/meta/loadouts.ts`), the same path the Prepare screen uses, so the harness plays what a player would get.
  - Print any skipped options (`formatSkippedOptions`) above the report.
  - The per-axis flags override the loadout, so one pick can be varied at a time.
  - A party smaller than the loadout takes its first slots.
- **`--classes ID,ID,...`** fields a fixed mixed party: member *i* is class *i* (with or without the `class.` prefix).
  - The list's length is the party size. A conflicting `--party` is an error.
  - It can't be combined with `--class` or `--recruits`. `--race` still applies to every member.
  - The report's per-class breakdown (`tools/headless/mixed.ts`, today only for `--recruits`) shows for `--classes` too.
- Like `--stance` and `--omens` today, tactics named on the command line need not be unlocked in the Library, so a sweep can measure any option alone. Say so in the usage text.

### Tactics sweep
- **`--tactics-sweep`** runs, on the same seeds, preset and party, one line per configuration:
  - `--tactics none`
  - class defaults
  - each shipped loadout
  - each stance
  - each formation

  Each line shows win %, mean depth, deaths per run, stuck runs, turn-cap runs and return-trip deaths, plus the win-rate delta against class defaults.
- Combined with `--party-sweep`, it runs the configuration × party size 1–4 grid as one table.
- It follows `--party-sweep`'s limits: not with `--compare`, `--baseline` or `--json`.
- The configuration list comes from content (`tacticsOn('stance')`, `tacticsOn('formation')`, `LOADOUTS.all()`), so new options join the sweep automatically.

### Tactics metrics in the report
- **Hit counts per option:** for each tactic option in play (stance, formation, role, range, focus, habit), the decisions it caused per run. These are the numbers behind the ETH-196 tooltip hit counts, so compute them from the same AI trace. That counting lives in the UI today (`tallyOptionHits`, `src/ui/stores/optionHits.ts`, which reads `SimEvent`s). The harness shouldn't depend on UI code, so move it into `sim` or `meta` and have both the UI and the harness use it. Count the "no `<tag>` abilities, fighting normally" fallbacks separately, so an option that never does anything shows up.
- **Flee and escape (ETH-189, ETH-154):** flee starts, escapes, and catches (alongside the existing `fleeFails`), and returns to the fight.
- **Control (ETH-195):** stun, slow and blind effects the party lands, the turns of control they buy, and *Softens targets* debuffs.
- **Isolated deaths:** party members who died with no living ally within the formation's cohesion distance (`partyCohesionOf`). This is the formation metric.
- **Lone-survivor cap runs:** turn-cap runs that ended with one adventurer alive. Mark them in the problem-seed list; the M3 notes flag seeds 14, 4 and 95.
- Add each new field to the JSON report as optional, so `--baseline` still reads older reports. Show them in `--compare` before/after tables where they apply.

### `--compare` forwarding
- `tools/compare.ts` forwards every tactics flag to the base ref:
  - existing: `--contract`, `--stance`, `--formation`, `--habit`, `--role`
  - new: `--range`, `--focus`, `--habit-slots`, `--loadout`, `--tactics`, `--classes`
- When the base ref's harness doesn't know a flag, stop with a clear error, like the `--jobs` support check. Never drop the flag silently, which would compare two different setups.

### Constraints
- Tools-side work. If a metric needs a new sim event or trace field, the sim change must be behavior-neutral: T0 shows 0 hash diffs.
- Keep files small (`CLAUDE.md` §9; `docs/ARCHITECTURE.md` §10.1). `args.ts`, `config.ts`, `runner.ts` and `summary.ts` are already 285–356 lines. Put the tactics flags, sweep and metrics in new modules (e.g. `tools/headless/tactics.ts`, `tools/headless/tacticsSweep.ts`) rather than growing them past ~400 lines.
- Tests for every flag's parsing and errors, for the config each flag builds (picks per member, habit slots, loadout slots, class list), for the metric counters on a hand-built map with a fixed seed, and for the compare-flag forwarding.
- Update the usage text, the `docs/DIFFICULTY_PHILOSOPHY.md` §9 command examples (add a `--tactics-sweep` line), and the harness section of `docs/ARCHITECTURE.md` if it lists flags.

## Stage 2: the balance pass (moved to ETH-146)
**Folded into ETH-146, the M4 capstone (Nate, 2026-12-04).** The text below is kept for history; ETH-146 carries it forward.

Not before Nate says so. Then, using Stage 1's flags:
- The full §9.1 sweep at T3 (both presets × party 1–4, 200 seeds) against the M2 baseline (`4f1dcfd`). Explain every target that moved, and record the M3 row in §9.2.
- The tactics matrix (`--tactics-sweep --party-sweep`): T1 to explore, then T3 for acceptance.
- The habit-slot experiment (1, 2 and 3 slots).
- Retunes in content and shared constants, in the doc's lever order (AI faults first).

Open questions for Nate before Stage 2:
- The margin target. Starting proposal: +8 to +15 points of win rate for the best loadout over class defaults.
- The fixed party for the matrix. Proposal: Vanguard, Lorekeeper, Reaver and Outrider, with `--recruits` as a cross-check.
- Whether the two M2 misses (return-trip lethality 2.6%, progressed ×4 at 47.5%) wait for ETH-153 and M5. Proposal: re-measure and report them, don't fix them here.

Known suspects from the M3 work:
- A lone survivor can sit at a floor guard they can't beat until the turn cap (seeds 14, 4 and 95). There is no auto-retreat (retreat is the player's call).
- ETH-154 costs about 1 win in 20 at party 3.
- Scout, *Avoids combat* and *Bodyguard* are weak.
- *Spread out* has more stuck runs at party 4.
- Back line has no ranged attack yet.
- The Healer can't heal allies without an ally-reaching source.

## Acceptance criteria
Stage 1:
- [x] `--tactics none|defaults`, `--range`, `--focus`, `--habit` lists with `--habit-slots`, `--loadout` and `--classes` work as specified, with clear errors for bad input.
- [x] `--tactics-sweep` prints the configuration table, and the configuration × party-size grid when combined with `--party-sweep`.
- [x] The report and JSON carry per-option hit counts, flee and escape counts, control counts, isolated deaths and lone-survivor cap runs. Older reports still load with `--baseline`.
- [x] `--compare` forwards every tactics flag, or stops with a clear error when the base ref lacks one.
- [x] Docs and usage text updated. `npm run check` passes. T0 (`--seeds 20 --compare origin/main`) shows 0 hash diffs. A 20-seed smoke run of each new flag and of `--tactics-sweep` is recorded in the Log with the commit hash.

Stage 2 (moved to ETH-146; these boxes are tracked there):
- [ ] Target margins are written down in `docs/DIFFICULTY_PHILOSOPHY.md` and met: the best loadout beats class defaults by the agreed margin, and no loadout is best at every party size.
- [ ] A habit-slot experiment (1, 2 and 3 slots) is reported to Nate, with the cap and costs he picks.
- [ ] The Controller role is worth taking in at least one party shape.
- [ ] T3 acceptance sweep recorded in the Log and the M3 baseline in §9.2.

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-11-25: Retargeted to the tactics design (Nate, 2026-11-25). Added the habit-slot experiment and the new M3 items to `depends_on`.
- 2026-12-03: Split into two stages (Nate). Stage 1, the harness for M3, is specified above and is `ready`. Stage 2, the sweeps, experiments and retunes, waits until Nate starts it. Every dependency is done.
- 2026-12-03: Stage 1 started (Nate). Branch `eth-165-harness`, worktree `.claude/worktrees/eth-165`. A Sonnet subagent implements it; Claude (Opus) reviews and tests.
- 2026-12-03: Stage 1 built on `eth-165-harness` (commits 3bf0609, b5cfd65, 5aa6083, 0c8e12f). `npm run check` passes. T0 (`--seeds 20 --compare origin/main`): all 20 shared seeds end the same. 20-seed smoke runs of `--tactics none`, `--range`, `--focus`, `--habit` lists with `--habit-slots 2` and `3`, `--loadout bold --party 3`, `--loadout greedy --party 4 --stance delve` and `--classes vanguard,lorekeeper,reaver,outrider` ran with no crash or stall; `--tactics-sweep --party 3` (20 seeds) and `--tactics-sweep --party-sweep` (10 seeds, 269 s) printed their tables. No balance read made (Stage 2). Compare note: `--compare` used to drop `--contract`, `--stance`, `--formation`, `--habit` and `--role`; it now forwards them.
- 2026-12-03: Reviewed by Claude (Opus) at 53d929b. `npm run check` passes (159 files, 1,944 tests), and T0 shows all 20 seeds the same. Spot checks: `--classes` with `--loadout` and a 2-habit list ran cleanly. `--role controller --habit softens_targets` reads 0 control on Vanguards (they carry nothing with the `control` tag) and 3 stuns, 3 slows and 3 Softens debuffs a run on Lorekeepers, so the metric works. Notes for Stage 2: the Lorekeeper's supplies are the only control and debuff source, so the Controller check needs a party with one. Fallback counts are per decision, so they run into the hundreds per run. A solo Tank's role never fires. Stage 1 goes to Nate in one PR. The item stays `in-progress` because Stage 2 waits for Nate.
- 2026-12-04: Gemini reviewed PR #155 with 11 comments. A Sonnet subagent fixed them all in f423b81:
  - picks stay sparse, so `--compare` hashes match main
  - flag conflicts rejected: `--tactics none` with `--loadout`, `--rules cautious` with tactics flags, per-axis flags with `--tactics-sweep`
  - flee rests counted as episodes, mid-flight urgent rules neutral, charge and guard-front counted as fight actions, isolated deaths use in-step positions
  - honest party-sweep 2x wording, sweep header shows the setup, duplicate usage lines removed, the profile habit-slot test made real

  Claude (Opus) verified: `npm run check` passes (159 files, 1,953 tests), and T0 shows 0 hash diffs plain, with `--role controller` and with `--habit curious`.
- 2026-12-04: **Stage 2 tabled by Nate** ("I want to table stage 2 of ETH-165"). Stage 1 is merged with PR #155. Status `blocked` until Nate picks Stage 2 back up. Claude suggested folding it into the M4 capstone (ETH-146); that is not decided.
- 2026-12-04: **Stage 2 folded into ETH-146** (Nate: "Yes fold ETH-165 into ETH-146 please"). Stage 1 is done and merged (#155), so this item is `done`. Stage 2's checks, open questions and known suspects now live in ETH-146 and will be measured with M4's classes and abilities in place.
