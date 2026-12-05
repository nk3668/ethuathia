---
id: ETH-217
title: Talent builds without class defaults - a new slot starts blank and keeps its build, random recruits roll one
type: feature
status: done
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-088]
created: 2026-12-05
updated: 2026-12-05
---

## Summary
Replace the per-class default talent build with three rules (Nate, M4 Stage 2, 2026-12-05). An adventurer the player sets up before the run starts with a blank build when the class first goes into the slot, and keeps it from run to run after that. A random recruit rolls a build within the guild's Mastery points, racing to a capstone first. A lost adventurer found in the dungeon (ETH-089, M7) gets one random tree in full.

## Why
Nate's answer to Stage 2 question 5 on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html), "Stage 2: decided"): a hand-written build per class shouldn't decide how recruits play. The player picks talents for the adventurers they set up. Recruits that nobody can set up still play with talents, but never with more points than the guild has earned in that class. ETH-088 built the opposite: every random recruit and every untouched slot gets `defaultTalentBuild` (`src/content/talentBuild.ts`), from `TALENT_DEFAULTS` (`src/content/talents.ts`).

## The rules
- **The player sets them up before the run:** the build is blank **only when the class first goes into a slot** (a new roster adventurer, or a slot switched to a new class). The player fills it on the Prepare screen. After that it **carries over**: a slot that keeps the same class from run to run keeps the previous run's talents, and a roster adventurer keeps theirs. Nate (2026-12-05): picking talents before every run would be tedious, and loadouts will cover more later.
  - **New Mastery points are not spent for the player.** A level earned last run shows up as unspent points, and it's up to the player to spend them. The Prepare screen should make unspent points easy to see (for example a count on the slot's Talents tab), without nagging.
  - Untouched means 0 points spent, not the default.
- **A random recruit** (an empty slot filled on Descend, on every auto-restart and in the harness) gets a **random build**:
  - It spends **exactly the guild's Mastery points for the class** (`talentBudget`, at most 40), never more. At Mastery 5 that's 5 points.
  - It picks a random tree and races to its capstone. The RNG only **selects nodes**: it picks a random node, among those that can take a point, in the **deepest row open** in that tree, and that node then gets points until it is at max rank or the budget runs out (Nate, 2026-12-05). Only then is the next node picked. A row 4 node beats a row 3 node, and only gates hold it back.
  - Pick-one rows: the first pick decides, chosen at random.
  - Once the capstone is taken, it starts a new random tree the same way, until the points run out. (40 points allow only one capstone.)
  - The roll uses the run's seeded RNG at Prepare time (never `Math.random()`), so Rematch repeats it. A recruit who survives joins the roster with that build.
- **A lost adventurer found in the dungeon** (ETH-089, M7): one random tree **in full, capstone included**, whatever the guild's Mastery (their class may be locked). This item builds and tests the helper; ETH-089 calls it.
- **No preset or suggested build** per class (Nate). Saved named builds already cover reuse.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate), covering at least the open questions below
- [ ] `defaultTalentBuild`, `TALENT_DEFAULTS`, `classTalentOrder` and the Vanguard sample's default order are removed, or reduced to what tests need. The content check that a default order is legal goes with them
- [ ] A seeded random-build function in `src/content/` (pure, so the sim, meta and harness share it) with tests: it never exceeds the budget, always gives a legal build (`talentBuildProblems` is empty), reaches the capstone exactly when the budget allows it (23 points always, 21 when the gate points land exactly on 20, since a picked node is filled to max rank first), prefers the deepest open row, respects pick-one rows, starts a second tree only after a capstone, and returns the same build for the same seed
- [ ] The full-tree helper for ETH-089, with tests (legal, capstone included, one side of each pick-one)
- [ ] `src/meta/prepare/party.ts` and `effectiveSlotTalents` (`src/meta/talents.ts`): random recruits roll, chosen-class slots and roster adventurers without their own build get `{}`
- [ ] Carry-over, tested: a chosen-class slot keeps its talents across runs (Descend, Rematch, auto-restart and a save/load) while its class stays, and switching class clears them (already done by the class-switch helper in `party.ts`; keep it). New Mastery points stay unspent, and the slot shows how many are unspent
- [ ] Prepare and Talents panel text: no more "class default build" (`TalentsPanel.tsx`, `TacticsPanel.tsx`). Random slots say their talents are rolled from the guild's Mastery; Reset goes back to blank. Note that `TacticsPanel.tsx`'s "default build" means the class default *tactics*, which stay: only fix the wording
- [ ] The run summary or the party card shows a random recruit's build (which tree, how many points), so the player can see what was rolled
- [ ] Harness: `--talents random[:N]` (rolled per member from the run seed) replaces `--talents default[:N]`, and `none` stays. Update `tools/headless/talents.ts`, its tests and the docs that cite `default:40`
- [ ] T0 identity check: with Training Grounds unowned, every state hash matches main. Smoke runs: `--upgrades upgrade.training_grounds --talents random:40` and `random:10` with mixed classes
- [ ] `npm run check` passes

## Decided (Nate, 2026-12-05)
1. **Existing saves are not migrated:** old saves start blank (Nate, 2026-12-05, reversing the earlier answer). Chosen-class slots and roster records keep only the builds they already store, and new Mastery points show as unspent.
2. **The roll happens at Descend** (and at each auto-restart), since the recruit doesn't exist before then. The party card or run summary shows what was rolled.
3. **Trees are equally likely.** Each of the class's three trees has the same chance, with no weighting towards the default tactics.

The spec gate still applies: the implementation spec goes to Nate before building, with these three points settled.

## Spec
**Random build** (`src/content/talentRoll.ts`, pure, exported from `src/content/index.ts`; `Rng` is from `core`):
`rollRecruitBuild(classId: string, budget: number, rng: Rng): Record<string, number>`.
1. `limit = clamp(floor(budget), 0, MASTERY_TALENT_CAP)`; `build = {}`; `open` = the class's tree ids (`classTalentTrees`), each equally likely.
2. While `pointsSpent(build) < limit` and `open` is not empty: `tree = rng.pick(open)`, remove it from `open`, then race it.
3. Racing a tree: stop if any capstone (`kind: 'capstone'`) of the tree has a rank, or the budget is spent. Candidates are the tree's nodes where `canSpendPoint(classId, build, id, limit).ok` (this already enforces rank, gates, `requires` and pick-one). None: stop (stuck, move on to a new tree). Keep only the candidates in the deepest row; if any of them is on a capstone's `requires` chain, keep only those (a filter only). `rng.pick` one node, then `spendPoint` on it until it is at max rank or the budget is spent. Then pick the next node. The first pick in a pick-one row decides the side, so it is random.
4. A second tree starts only after the first has its capstone or is stuck. With a 40 budget only one capstone fits (20 gate points + 1 capstone + the rest).

**RNG:** `fillParty` (`src/meta/prepare/party.ts`) rolls with `Rng.seeded(seed, 'recruit-talents/' + slot)`, a stream of its own per slot. It is NOT drawn from the `prepare` stream, so class, race and name draws are unchanged. `fillParty` runs inside `buildRunConfig`, which Descend, Start next run, Rematch (same seed) and auto-restart (new seed) all call, so Rematch repeats the roll and it happens at Descend. Budget is `masteryOf(profile, classId).points` when the roll happens. A roll happens only for a random recruit (a slot with no class, or a class the profile no longer allows) when `ownsTalentTrees(profile)` and budget > 0; otherwise nothing, so T0 hashes with Training Grounds unowned don't move.

**Full-tree helper** (same file, for ETH-089): `fullTreeBuild(classId: string, rng: Rng, treeId?: string): Record<string, number>`. It picks a random tree of the class (or `treeId`), picks one side of every `exclusiveGroup` with `rng.pick`, and sets every other node of the tree to its max rank. Capstone included, ignores the guild's Mastery. If the result spends more than 40 or fails `talentBuildProblems`, it throws (a content bug the test also catches for the sample tree).

**Removed:** `defaultTalentBuild`, `classTalentOrder`, `TALENT_DEFAULTS`, `defineTalentDefault` and `checkTalentsWithDefaults` (its default-order legality checks; the rest of `checkTalents` stays), `VANGUARD_DEFAULT_TALENTS` (sample trees stay, nothing else in `vanguardSampleTalents.ts` changes), and their re-exports in `src/meta/talents.ts` and `src/meta/index.ts`. ARCHITECTURE.md §"Class talents" and the ETH-088 file's mentions are updated. Tests that used `defaultTalentBuild` use `rollRecruitBuild` or explicit builds.

**Data and state:** nothing new in run state, so `STATE_VERSION` does not change. `AdventurerConfig.talents` and `AdventurerRecord.talents` already exist. `startRun` stores a random recruit's rolled build on its new record with `setRecordTalents`, so a survivor joins the roster with it and Rematch (which keeps the record) sees the same build.
`effectiveSlotTalents` and `fillParty`: a chosen-class slot gets `playableTalents(pick.talents)` or `{}`, never a default; a random recruit gets the roll. `startRun`'s `withPicks` is unchanged (a record's build still applies when the slot has no explicit one).

**No save migration** (Nate, 2026-12-05): `SAVE_VERSION` and every slice version stay as they are, and there is no legacy defaults file. An old save's chosen-class slots and roster records keep only the builds they already store; the rest start blank, and the Mastery points show as unspent.

**Carry-over and unspent display:** a chosen-class slot's `pick.talents` already persists in the `prepare` slice and `withoutBuild` already clears it on class switch; no code change, only tests. `PartyPanel.tsx` slot summary (ETH-212 edits this file too, so touch only this line): chosen slot `Talents 12/17 (5 unspent)`, random slot `Talents rolled at Descend (all N points)`. The Talents panel slot tab for a chosen class with unspent points gets a plain count, `1 · Vanguard (5 unspent)`, with no badge, animation or modal.

**UI text:** `TalentsPanel.tsx` note becomes "Spend each class's Mastery points (up to 40) between runs. A new class starts blank and keeps its build from run to run; points you earn stay unspent until you spend them." Random slot note: "Random recruits roll a build from the guild's Mastery points for their class when you descend." The "Use default" button goes; "Reset build" stays (disabled when 0 spent, "Nothing spent."). `src/ui/tactics/TacticsPanel.tsx`/`src/ui/prepare/components/TacticsPanel.tsx`: only the wording that says a build is the class default talents is fixed; the class default *tactics* text stays. Codex: the Class Mastery entry/tooltip text drops the default-build sentence and says how recruits get theirs. Log: a one-line chronicle entry per random recruit at run start ("Mira rolled Bulwark talents: 12 points, capstone").

**Where the rolled build shows:** the run summary (`src/ui/shell/RunSummary.tsx`, `runSummaryText.ts`) lists each member's talents as "Talents: Bulwark 12, Vanguard 5" (tree names with points; members with none show nothing). It reads the party's final `talents` from the result, with no flag needed, and works for hand-built and rolled builds alike. There is no preview on the Prepare screen, because the roll happens at Descend.

**Harness:** `--talents random[:N]` replaces `default[:N]` in `tools/headless/tacticsArgs.ts` (parser), `tools/headless/talents.ts`, `args.ts` help; `N` is the Mastery level (budget `masteryPoints(N)`, overflow past 40 as before; bare `random` is 40). It rolls per member with `Rng.seeded(runSeed, 'recruit-talents/' + memberIndex)`, so the harness uses the same function and stream as `fillParty`. `none` and explicit lists are unchanged. Using `default` errors with "renamed to random". Docs citing `default:40` (ETH-088 file, ARCHITECTURE.md, DIFFICULTY_PHILOSOPHY.md if any, backlog tree items' smoke lines) are updated.

**Tests:**
- `test/content/talentRoll.test.ts`: budget never exceeded for 0..40 over many seeds; `talentBuildProblems` empty; 20 points never give the capstone, 23 always do (a node filled to rank 3 can overshoot the 20-point gate by 2), 21 do when the gate points land exactly; deepest open row preferred (every point was in the deepest candidate row at its time, checked by replaying); exactly one side of each pick-one; a second tree starts only after the capstone or a stuck first tree (budget 40 stays in one tree, the rest goes to a second tree when a tree can't take more); same seed same build, different seeds differ; trees are chosen about equally over many seeds; `fullTreeBuild` is legal, has the capstone, one side of each pick-one, each tree is reachable.
- `test/meta/talents.test.ts`: chosen slot without talents gets none; random recruit gets a roll that spends exactly the Mastery points; Training Grounds unowned gives none; Rematch (same seed) repeats it; a new seed rolls anew; the prepare stream draws (class, race, name) are unchanged with and without Training Grounds.
- Carry-over: slot talents survive Descend, Rematch, auto-restart and a save/load; class switch clears; new Mastery points stay unspent (budget up, build unchanged); `startRun` stores a recruit's roll on its record.
- `test/tools/talents.test.ts`: `random[:N]` parsing, per-member rolls, `default` rejected. Run summary and Talents panel text tests. The content-reachability and §11.6 guards updated for the removed content kinds.

**T0 and smoke plan:** T0 `npm run sim -- --seeds 20 --compare <main base>` with Training Grounds unowned expects 0 hash differences (the roll can't run; `STATE_VERSION` is unchanged). Smoke: `--upgrades upgrade.training_grounds --talents random:40` and `random:10` with mixed classes (`--classes vanguard,...`, 20 seeds), expecting no invariant errors, a legal build per member, and the run summary/trace line present.

**Open questions for Nate:** none left. Answered 2026-12-05: no migration; allocation per node; a surviving recruit keeps its rolled build and new points show as unspent.

## Notes
- Every tree item (ETH-200 to ETH-204) now smoke-tests with `--talents random:40` instead of a default build, so this item should land before their smoke runs, or they use `--talents` with explicit builds until it does.
- ETH-146 (the M4 capstone) runs compositions over seeded random builds and reports the spread across builds.
- Pairs with CLAUDE.md §4 (Builds) and §7 (Found in the dungeon), updated with this item's creation.

## Log
- 2026-12-05: Reviewed and verified by Claude (Opus), after merging main (ETH-212). `npm run check` green (2218 tests). T0 (20 seeds vs origin/main) gave identical state hashes on all 20 seeds. Dev-browser check of the Prepare screen with Training Grounds owned and Vanguard at Mastery 12: a chosen slot shows "Talents 0/12 (12 unspent)" and starts blank; random slots read "Talents rolled when you descend"; on Descend each random recruit rolled exactly 12 points, filling each node to max rank. The Tactics note now says "default tactics". Merged in PR #173; done.
- 2026-12-05: Built (branch eth-217-recruit-builds). `rollRecruitBuild` and `fullTreeBuild` in `src/content/talentRoll.ts`; default builds removed; random recruits roll at Descend from a `recruit-talents/<slot>` stream and the roll is stored on the new record; `--talents random[:N]` replaces `default[:N]`; Prepare/Talents text, unspent counts and a run summary talents line. No save migration, no `STATE_VERSION` change. T0 against d9bb368: 20/20 state hashes identical. Smoke (20 seeds, party of 4, Training Grounds): `random:40` 100% win, `random:10` 100% win with one stuck-detection run. `npm run check` passes (177 files, 2188 tests).
- 2026-12-05: Nate approved the spec with two changes: no save migration (reverses decided point 1), and the roll allocates per node (the RNG picks a node, which is filled to max rank before the next is picked).
- 2026-12-05: Started. Implementation spec written for Nate's review (spec gate); no code yet.
- 2026-12-05: Nate answered the three spec questions: migrate existing saves, roll at Descend, all trees equally likely. Title reworded for the carry-over rule.
- 2026-12-05: Nate's follow-up: the blank slate is only for a class newly put in a slot; a slot that keeps its class keeps the last run's talents; new Mastery points stay unspent for the player to use.
- 2026-12-05: Created from Nate's Stage 2 answers on the M4 class design page (question 5 and its follow-ups: the capstone is included for found adventurers, random builds spend only the guild's Mastery points, capstone first, no preset builds).
