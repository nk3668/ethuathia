---
id: ETH-217
title: Talent builds without class defaults - a new slot starts blank and keeps its build, random recruits roll one
type: feature
status: ready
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
  - It picks a random tree and races to its capstone: each point goes to a random node, among those that can take a point, in the **deepest row open** in that tree. A row 4 node beats a row 3 node, and only gates hold it back. Ranked nodes can take several points.
  - Pick-one rows: the first pick decides, chosen at random.
  - Once the capstone is taken, it starts a new random tree the same way, until the points run out. (40 points allow only one capstone.)
  - The roll uses the run's seeded RNG at Prepare time (never `Math.random()`), so Rematch repeats it. A recruit who survives joins the roster with that build.
- **A lost adventurer found in the dungeon** (ETH-089, M7): one random tree **in full, capstone included**, whatever the guild's Mastery (their class may be locked). This item builds and tests the helper; ETH-089 calls it.
- **No preset or suggested build** per class (Nate). Saved named builds already cover reuse.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate), covering at least the open questions below
- [ ] `defaultTalentBuild`, `TALENT_DEFAULTS`, `classTalentOrder` and the Vanguard sample's default order are removed, or reduced to what tests need. The content check that a default order is legal goes with them
- [ ] A seeded random-build function in `src/content/` (pure, so the sim, meta and harness share it) with tests: it never exceeds the budget, always gives a legal build (`talentBuildProblems` is empty), reaches the capstone exactly when the budget allows it (21 points in a tree that needs 20 plus 1), prefers the deepest open row, respects pick-one rows, starts a second tree only after a capstone, and returns the same build for the same seed
- [ ] The full-tree helper for ETH-089, with tests (legal, capstone included, one side of each pick-one)
- [ ] `src/meta/prepare/party.ts` and `effectiveSlotTalents` (`src/meta/talents.ts`): random recruits roll, chosen-class slots and roster adventurers without their own build get `{}`
- [ ] Carry-over, tested: a chosen-class slot keeps its talents across runs (Descend, Rematch, auto-restart and a save/load) while its class stays, and switching class clears them (already done by the class-switch helper in `party.ts`; keep it). New Mastery points stay unspent, and the slot shows how many are unspent
- [ ] Prepare and Talents panel text: no more "class default build" (`TalentsPanel.tsx`, `TacticsPanel.tsx`). Random slots say their talents are rolled from the guild's Mastery; Reset goes back to blank. Note that `TacticsPanel.tsx`'s "default build" means the class default *tactics*, which stay: only fix the wording
- [ ] The run summary or the party card shows a random recruit's build (which tree, how many points), so the player can see what was rolled
- [ ] Harness: `--talents random[:N]` (rolled per member from the run seed) replaces `--talents default[:N]`, and `none` stays. Update `tools/headless/talents.ts`, its tests and the docs that cite `default:40`
- [ ] T0 identity check: with Training Grounds unowned, every state hash matches main. Smoke runs: `--upgrades upgrade.training_grounds --talents random:40` and `random:10` with mixed classes
- [ ] `npm run check` passes

## Decided (Nate, 2026-12-05)
1. **Existing saves are migrated.** A save migration writes the old class default build into every roster adventurer record, and every chosen-class Prepare slot, that has no build of its own but played the default until now. Do it once, before `defaultTalentBuild` is removed, so nobody silently loses talents. After that, everything follows the carry-over rule.
2. **The roll happens at Descend** (and at each auto-restart), since the recruit doesn't exist before then. The party card or run summary shows what was rolled.
3. **Trees are equally likely.** Each of the class's three trees has the same chance, with no weighting towards the default tactics.

The spec gate still applies: the implementation spec goes to Nate before building, with these three points settled.

## Notes
- Every tree item (ETH-200 to ETH-204) now smoke-tests with `--talents random:40` instead of a default build, so this item should land before their smoke runs, or they use `--talents` with explicit builds until it does.
- ETH-146 (the M4 capstone) runs compositions over seeded random builds and reports the spread across builds.
- Pairs with CLAUDE.md §4 (Builds) and §7 (Found in the dungeon), updated with this item's creation.

## Log
- 2026-12-05: Nate answered the three spec questions: migrate existing saves, roll at Descend, all trees equally likely. Title reworded for the carry-over rule.
- 2026-12-05: Nate's follow-up: the blank slate is only for a class newly put in a slot; a slot that keeps its class keeps the last run's talents; new Mastery points stay unspent for the player to use.
- 2026-12-05: Created from Nate's Stage 2 answers on the M4 class design page (question 5 and its follow-ups: the capstone is included for found adventurers, random builds spend only the guild's Mastery points, capstone first, no preset builds).
