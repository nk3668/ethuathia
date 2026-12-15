---
id: ETH-295
title: Show expected dungeon difficulty in Prepare
type: feature
status: done
priority: P2
milestone: M5.5
epic: ui-shell
size: S
depends_on: [ETH-230]
created: 2026-12-14
updated: 2026-12-15
---

## Summary
Show expected dungeon difficulty in Prepare.

## Why
Help a player compare the two descents before choosing a dungeon.

## Acceptance criteria
- [x] Extend the ETH-230 picker with a relative difficulty label and a short explanation using public depth ranges, Danger and the length of the return trip.
- [x] Distinguish the Underfold's similar opening from its much harder deep floors. Keep rolled depths, unseen encounters and undiscovered strata hidden.
- [x] Verify readable, accessible text for both dungeons and locked states. Avoid suggesting a personal win probability. Recheck the labels against ETH-166.

## Notes
Coordinate with the M5.5 capstone (ETH-166). Details remain open for spec review.

## Spec

**Status:** approved by Nate 2026-12-14 (Q1 A, Q2 B, Q3 A, Q4 A).

Size stays S: one pure helper in `src/meta/prepare/`, one component change, tests and a few doc lines. No sim, content-schema or save change.

### Player-visible behavior
- Each row in the Prepare Dungeon panel gains a **difficulty label** (a word plus a pip scale such as "2 of 4", so meaning never rests on color), one **summary line** and a **tooltip** with the same facts. They sit under the existing depth, floor type and Danger line, in the same `choiceText` stack.
- Label scale (4 tiers from one table of bands, see Question 4): **Moderate**, **Hard**, **Severe**, **Brutal**. The tier comes from the Danger of the bottom floor of the *shortest* possible dungeon (`danger.start + (depth.min - 1) * perFloor`), the guaranteed reach of how hard a run can get. The Old Delve (bottom Danger 9 to 12) lands in Moderate; the Underfold (21 to 25) in Brutal.
- Summary line, built from data (draft wording in Question 1):
  - opening Danger and the bottom Danger range ("Danger 1 at the top, 9 to 12 at the bottom");
  - in the Severe and Brutal tiers, a steepness clause ("the first floors are gentle, the last are far harder"). This is what separates the Underfold's similar opening from its deep floors, and it never names another dungeon;
  - the return trip: "The climb home is the same length as the way down (9 to 12 floors)" and, only if the dungeon has a surge profile, "the way up is harder than the way down".
- Tooltip (reachable by keyboard focus like the other `Explain` tooltips): "How hard a descent can get. It uses the Danger of the bottom floor of the shortest route and is not a chance of winning: your party, tactics and Omens change how a run goes. Floor counts are ranges; the exact depth and what lives in each band are found by going down."
- No win probability, no "recommended for", no comparison to the player's roster. The text is identical for every profile, party and seed.
- **Locked states.** Locked by an upgrade (padlock row): same label and summary (they are the public facts the row already prints) plus the existing "locked" note. Locked by a milestone (the Underfold before the first victory): stays out of the picker, as ETH-230 decided; Question 2 offers an optional teaser.

### Where the numbers come from
- Read only `DungeonDef.depth`, `DungeonDef.danger` and whether `DungeonDef.encounters?.surge` exists, plus the floor type name the row already shows. These are content definitions: validated at load, identical in every save, and already printed by the panel and the Codex dungeon entry (`src/ui/codex/renderers/dungeon.tsx`). No `RunState`, snapshot, event, seed or Codex-discovery state is read.
- One pure function `dungeonDifficulty(def: DungeonDef): DungeonDifficulty` in a new `src/meta/prepare/difficulty.ts` (`meta` imports only `core` and `content`). Its signature takes nothing else, so it cannot see a rolled depth or an unvisited stratum. It returns `{ tier, tierCount, label, summary, detail }`.
- The tier cut points are one exported constant, `DIFFICULTY_BANDS` (upper bound of bottom Danger per tier), beside the function. Retuning depth or the Danger curve in ETH-166 moves the labels by itself; different cut points are one edit in one table. No label string is stored per dungeon, so a later dungeon (ETH-210, the Cartographer's) gets a label for free.
- **Never shown:** stratum count, names or lengths, the rolled depth, per-stratum encounter budgets, `dangerCap`, sleep or out-of-depth numbers, bonus sections, boss or elite counts. The ranges that are shown (depth, bottom Danger) are the ones the picker prints today.

### Accessibility
- The label is text ("Hard") plus a pip scale with a text alternative ("Difficulty: Hard, 2 of 4"); color may reinforce, never carries meaning. The tooltip repeats what the visible summary says, so keyboard and touch users lose nothing.
- The row stays a labelled radio, so its accessible name gains the label and summary; one short sentence per fact. The lines wrap at tablet width. No animation, so `prefers-reduced-motion` needs nothing. Existing panel tokens only; no new tokens.

### Edge cases
- Fixed depth (`min === max`): "9 floors", Danger as one number, not a range.
- `perFloor === 0`: bottom Danger equals the start; the steepness clause is skipped.
- Fractional `perFloor` (the philosophy doc mentions 1.2): bottom Danger rounded down for display; a range collapses if both ends round the same.
- No `encounters.surge`: the "way up is harder" half-sentence is left out; the return-trip length is always shown.
- A dungeon without `strata` is unaffected; strata are never read.
- Bottom Danger above the last band: top tier. `danger.start` is positive in the schema, so Danger below 1 cannot occur.
- A stale chosen dungeon id: `chosenDungeon` already falls back; the label follows the row, not the choice.
- The Underfold's placeholder `dangerCap` (12) makes real monsters weaker than the nominal Danger on deep floors until the theme items land. The label uses the nominal curve, the design target (Question 3).

### Affected files
- New `src/meta/prepare/difficulty.ts`, exported from `src/meta/index.ts`.
- `src/ui/prepare/components/DungeonPanel.tsx` (label, pips, summary, tooltip) and `src/ui/prepare/panels.module.css` (a small pip style, only if `.note` is not enough).
- In scope (Nate, 2026-12-15): a "Difficulty" field on the Codex dungeon page in `src/ui/codex/renderers/dungeon.tsx`, with a test in `test/ui/codex.test.tsx`.
- `docs/VISUAL-DESIGN.md` section 6.1 (one sentence on the Dungeon panel) and `docs/DIFFICULTY_PHILOSOPHY.md` section 3.2 (one line: `DIFFICULTY_BANDS` is what ETH-166 rechecks).
- Tests: new `test/meta/difficulty.test.ts`; extend `test/ui/prepare.test.tsx` (its Underfold test keeps its `21–25 floors` and `Danger 1, +1 per floor` checks).

### Save impact
None. No profile, run or settings field is added, `STATE_VERSION` (58) is untouched and no migration is needed. I will ask before any change that would touch it.

### Tests
- Unit, per registered dungeon: the tier follows the bands; band edges (bottom Danger exactly on a boundary); fixed-depth, zero-slope and fractional-slope fixtures as plain `DungeonDef` objects; surge present and absent.
- **Leak guard (the main one).**
  1. The preview text is the same across profiles whose Codex has discovered every stratum, some, or none, and across two run seeds that roll different depths (start both runs, assert the rolled depths differ, assert the preview strings are equal).
  2. Text scan: for each dungeon, the rendered preview contains no stratum name or id (loop `STRATA.all()` and `def.strata`), no stratum-count wording, and every integer in it is in the allowlist {`depth.min`, `depth.max`, Danger at floor 1, bottom Danger min and max, tier numbers}.
  3. Import guard: `difficulty.ts` imports nothing from `src/sim` (a grep-style test in the spirit of `test/lint-rules.test.ts`).
- **Wording guard:** the strings contain none of "chance", "probability", "%", "recommended", "you will", and no win-rate number.
- UI: both dungeons show label, summary and a keyboard-reachable tooltip; an upgrade-locked test dungeon shows label plus padlock; the milestone-locked Underfold stays absent (existing test), with the teaser line only if Question 2 says so; the radio's accessible name includes the label.
- Add the rule "the preview reads only `DungeonDef`" to the contract guards in `docs/ARCHITECTURE.md` section 11.6.
- `npm run check` before calling it done.

### Sim and the Old Delve
No file under `src/sim/` or `src/content/` changes, no RNG stream is touched, so this UI-only change needs no T0 (CLAUDE.md section 9). The PR will show `git diff --stat` proving it. If a content change turns out to be needed, I stop and run the T0 identity check first.

### Peer-review priority
High, as Nate set it: it prints difficulty text on a screen with strict hidden-state rules. It reads only content definitions, so the review is about the leak guards and the wording.

## Questions

**Answered by Nate, 2026-12-14, all recommendations:** Q1 A (four tiers Moderate / Hard / Severe / Brutal, pips, summary lines as drafted); Q2 B (one faint teaser line under the Dungeon list while some dungeon is milestone-locked, hidden once all are open); Q3 A (nominal curve, `dangerCap` ignored); Q4 A (exported `DIFFICULTY_BANDS` in `src/meta/prepare/difficulty.ts`: bottom Danger up to 12, 20, 30, above; changed 2026-12-15 to 12, 16, 20, above, so the Underfold reads Brutal 4 of 4 as drafted).

### Thematic ideas (pitches, not scope)
- (Codex dungeon page: now in scope, see Affected files.) "You reached Danger N of 9 to 12" in the run summary (public after the fact).
- A small "Danger ruler" under the row: a line from 1 to the bottom range with the opening marked, so the shape of the climb is visible (needs a text alternative).
- A short in-world line per tier, like a guild warning-board note ("Pack more than you think you need"), as Codex copy only.
- A "Return trip" chip near the Contracts panel so the cost of a deep run is visible when picking contracts.

### Surprises noted while reading
- The panel already prints the exact depth range and the Danger line, so the new public facts are the label, the opening-versus-bottom sentence and the return trip. ETH-230's spec said "about 21 to 25 floors" and "ends far deeper"; the built panel prints "21–25 floors" and "Danger 1, +1 per floor", and an existing test asserts those strings.
- The Underfold's placeholder `dangerCap` (Question 3).

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Dependencies reviewed in the M5.5 split; unchanged. ETH-166 now depends on this item.
- 2026-12-14: Started in M5.5 Wave 2 on `m55-wave-2`, lane B fill-in after ETH-250. Branch `eth-295-difficulty-preview`, worktree `.claude/worktrees/eth-295`. Size S confirmed. Spec drafted with 4 open questions; waiting for Nate. Peer-review priority High.
- 2026-12-14: Spec approved by Nate (Q1 A, Q2 B, Q3 A, Q4 A). Building. Thematic pitches stay out of scope.
- 2026-12-14: Built. Note: with the approved cut points (12, 20, 30) the Underfold (bottom Danger 21 to 25) lands in Severe, 3 of 4, not Brutal as the Question 1 draft said; the table is one edit if Nate wants Brutal. Also added a Difficulty field to the Codex dungeon page.
- 2026-12-15: Nate's decisions: `DIFFICULTY_BANDS` changed to [12, 16, 20] so the Underfold (bottom Danger 21 to 25) reads Brutal, 4 of 4, as drafted; the Old Delve stays Moderate, 1 of 4. ETH-166 retunes the table later (line added there). The Codex dungeon page's Difficulty row stays and is now in scope, with a test.
- 2026-12-15: Done. Finished from the earlier uncommitted build: bands retuned, Codex row test added. No file under `src/sim` or `src/content` changed (no T0 needed). `npm run check` green.
- 2026-12-15: Review fixes. The Codex dungeon list now hides a dungeon behind a milestone (new `visible` predicate on Codex renderers, `src/ui/codex/renderers/dungeon.tsx`), so the Underfold's name, depth and Danger no longer show to a fresh profile: this fixes a leak present since ETH-230 that this item's Difficulty row made worse. The Prepare teaser is now generic ("A deeper descent is still locked.") since `unlock` can be any milestone kind. The pips are `aria-hidden` (their `role="img"` label is dropped) so a screen reader says the tier once, from the visible word; the tooltip still gives "N of 4". Two leak-test names now say what they check. Spec wording fixed (bottom of the shortest route).
