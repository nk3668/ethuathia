---
id: ETH-068
title: Persistent roster, graveyard and Graveyard tab
type: feature
status: done
priority: P2
milestone: M7
epic: lineage
size: M
depends_on: [ETH-034, ETH-062, ETH-064, ETH-119, ETH-120, ETH-122]
created: 2026-11-17
updated: 2027-01-01
---

## Spec at a glance
**Approved by Nate 2027-01-01, who gave the go-ahead to build the same day.**

- **What changes for the player:** survivors come back. A party slot can hold a named adventurer from the roster, with their own tactics and talents. The Graveyard shows each fallen adventurer's epitaph and best item.
- **What stays the same:** levels reset to 1 each run, recruits still fill open slots, and no run ever waits for a roster decision.
- **Biggest risks:** old saves with many unused survivors, and the two places a build is kept today (the slot and the record).
- **Saves:** the `adventurers` slice goes to version 4, the remembered party choice gains an optional adventurer, and `STATE_VERSION` goes up by one for the best item.
- **Decisions:** all settled, see below.

## Summary
Adventurers persist between runs. Survivors return to the roster with their history, title and build. The fallen go to the graveyard with an epitaph and their best item.

## Why
See `CLAUDE.md` §7 (Roster, Graveyard tab) and principle 4 (Attachment). Every later M7 item builds on it. Today `startRun` reuses a survivor's record only for a Rematch, so every other run is made up of strangers.

## Acceptance criteria
- [x] **Roster tab** on Prepare, beside the Graveyard: each adventurer's name, title, class, race, peak level, traits and history, and a count out of `ROSTER_SIZE` (50). It can be sorted and it reads well with 50 entries
- [x] **Party slots** can hold a named adventurer. Their class and race are fixed, they bring their own tactics and talents, and edits are saved to them. Nobody can be in two slots. A slot whose adventurer is gone falls back to a recruit of the same class and race
- [x] **After a run**, survivors return, and the fallen leave their slot and the roster. This works for a victory, a retreat, a wipe, a Rematch and auto-restart
- [x] **Graveyard** entries show a generated epitaph and the best item the adventurer wore. Both are stored once made. Older entries gain an epitaph and say that the best item was not recorded
- [x] **A full roster** and **old saves** follow the decisions below, and the player is told who left
- [x] **Tests:** the roster round trip for each way a run ends, a save from before this change, a save with more than 50 survivors, and a stale adventurer in a remembered slot

## Decisions (Nate, 2027-01-01)
1. **Slots after a run:** a survivor stays in their slot. A fallen adventurer's slot goes back to a recruit of the same class and race.
2. **Full roster:** the run goes ahead. Afterwards the adventurer with the fewest survived runs who is not in a party slot leaves, and the run summary names them. The player can mark adventurers to keep.
3. **Old saves:** keep the 50 with the most survived runs, then the highest peak level. The rest leave, with one notice on first load.
4. **Dismissing:** allowed between runs, with a confirmation. The adventurer leaves for good and doesn't go to the graveyard.
5. **Titles:** earned on surviving the fifth run.
6. **Best item:** the most valuable gear worn at death, without starting kit.
7. **Quitting mid-run:** unchanged. ETH-410 stays in `later`.
8. **Locked class or race:** a survivor whose class or race isn't unlocked joins the roster with a padlock naming the unlock, and can't be picked until it is bought. Their slot stays Random. The same goes for a class or race that a respec locks again.

**Approved with the build plan**
- A Random slot whose *new* recruit dies stays Random. Only the slot of an adventurer already on the roster falls back to their class and race.
- A Rematch replays the last party, so it can still bring a locked-class survivor back, as it did before.
- At most 46 adventurers can be marked to keep (`ROSTER_SIZE` less `MAX_PARTY_SIZE`), so someone can always leave a full roster.
- Ties over who leaves go to the lower peak level, then the newer recruit. Old saves use the same order.
- Veterans who already have five survived runs get their title when the save is upgraded.
- Tactics changed during a run still last for that run only. Edits on Prepare are saved to the adventurer.

## Notes
**Details (approved)**
- **Title:** an adventurer earns one title from `grammar.title` when they survive their fifth run. It doesn't change any number.
- **Best item:** the most valuable piece of gear they were wearing when they fell, by `unitValue`. Starting kit doesn't count. This item stores its name and id for show. ETH-069 stores the real item under the heirloom rules from ETH-482.
- **Forge Stamp** stays with the slot, as it marks the kit and not the person.

**Edge cases**
- `startRun` issues a record before the run begins, so an abandoned or reloaded run leaves an active record with no runs. Those are not roster members. The next `startRun` clears them, except for anyone in the party.
- Closing the game mid-run still drops the run (ETH-410, `later`), so it also undoes a death. That matters more once deaths are permanent. This item doesn't change it.
- A saved party loadout names classes, not people. Applying one keeps a named adventurer whose class matches and otherwise sets the slot to a recruit.
- The death record's `cause` is a phrase ("was slain by a slate hound"), but `grammar.epitaph` expects a noun ("poison"). The grammar or the recorded cause has to change, so that no epitaph reads wrongly.
- Two adventurers may share a name over time. Everything goes by record id.

**Build design**

*Sim*
- `src/sim/run/trackers.ts`: `FallenRecord` gains `best?: { def, name } | null` (`null`: nothing worn but starting kit; absent: not recorded). `DEATHS_TRACKER` fills it in `afterStep` from the worn gear, by `unitValue`, skipping `isKitItem`. Gear stays on a fallen member's body, and a revival already removes the entry. It stays out of the `fell` event, so an unidentified item's name can't leak into the log or the live UI.
- `STATE_VERSION` goes up by one, with a migration. ETH-123 (Codex) bumps it too: whoever merges second keeps both.
- `grammar.epitaph` takes the recorded phrase ("was slain by a slate hound") instead of the noun `cause` and the `killer`. Every `deathPredicate` form has to read correctly.

*Meta*
- `RecruitPick.recordId?` in `src/meta/prepare/party.ts`, with `classId` and `raceId` kept beside it, so a slot whose adventurer is gone is already a recruit of that class and race.
- New `src/meta/roster.ts` holds the rules: `rosterRecords` (active, at least one run), `canGo`, `resolveSlots`, `storePartyChoice`, `settleRoster`, `setKeep`, `dismiss`.
- The record is the one source of a named adventurer's build. `resolveSlots` fills the slot's tactics and talents from it. `storePartyChoice` moves edits to the record, strips them from the slot and drops a second use of the same adventurer. Panels keep reading and writing `RecruitPick`.
- `withoutBuild` also drops `recordId`, or changing a slot's class would erase the named adventurer's build.
- `fillParty` uses the named adventurer, and no recruit takes a name already in the party. `startRun` stores a class-picked recruit's build on their new record, and clears active records with no runs unless they are in the party.
- `applyRunResult` calls `settleRoster` after the slices, beside `unlockMilestones`, because it needs the slots and the records. It updates the slots, then applies the limit.
- `adventurers` slice version 4: `title?`, `epitaph?`, `best?` and `keep?` on a record, and `notice?` (who left and why) on the slice. Text comes from `textRng`, seeded by record id. The migration adds epitaphs and titles, clears records with no runs, trims to 50 and sets the notice. Malformed data passes through to the schema.
- `keepIdsUnused` in `src/meta/save.ts` also counts ids in party slots, or a fresh roster could put a stranger in a remembered slot.

*UI*
- The slot picker in `HeroSetup.tsx`: a recruit or a named adventurer. Anyone in another slot or locked is disabled, with the reason in text. The class pickers in `PrepareScreen.tsx`, `TacticsPanel.tsx` and `TalentsPanel.tsx` are fixed for a named slot. `HeroRow.tsx` and `hubSummary.ts` show names.
- `loadoutApply.ts` keeps a named adventurer whose class matches, and otherwise sets a recruit.
- A Roster tab before the Graveyard: the count, sorting, title, history, traits, slot, padlock, Keep and Dismiss.
- `GraveyardPanel.tsx`: the epitaph and best item. The run summary names who left and who earned a title. The old-save notice shows once on Prepare.

**Checks:** `npm run check`, plus the 20-seed identity check. State hashes will differ because the death tracker grows, so the check compares run results and accounts for every hash difference. In the browser: finish a run with a survivor and a death, start a normal new run, reload, and confirm both the roster and the graveyard.

**Out of scope:** graves in the dungeon and heirlooms (ETH-069), quirks (ETH-104), retirement (ETH-124), kin (ETH-126), career statistics (ETH-271).

**Ideas to add later, if Nate likes them**
- A line in the log as a veteran sets out: "Mira descends for the eighth time."
- The graveyard marks the anniversary run of a fallen veteran.

## Log
- 2026-11-17: Created as part of the backlog fan-out plan.
- 2026-11-18: Rare dungeon recruits (ETH-089) join the roster if they survive.
- 2026-11-19: Added ETH-119 (adventurer records), ETH-120 (run chronicle), ETH-122 (seeded text generator) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M5 to M7 in the backlog reorganization by theme.
- 2026-11-24: Progression discussion with Nate: levels reset each run; survivors return with history, traits and titles only.
- 2027-01-01: M7 planning with Nate. Wave 1, Claude lane. Nothing but a Rematch reuses a survivor's record today, so old saves may hold more than 50 active records: the spec must handle them. The Graveyard tab itself exists since ETH-384 and lacks epitaphs and best items.
- 2027-01-01: Claimed by Claude for M7 wave 1 (branch `eth-068`, worktree `.claude/worktrees/eth-068`, cut from `m7-wave-1` at 44638695). Spec drafted; waiting for Nate's answers and approval.
- 2027-01-01: Nate answered the four questions, choosing the recommended option each time. Waiting for approval of the whole spec.
- 2027-01-01: Nate approved the spec, with titles on the fifth survived run, the most valuable worn item as best item, and ETH-410 left in `later`. Nate asked to hold the build until they say go.
- 2027-01-01: Nate gave the go-ahead to build, decided the locked-class rule (decision 8) and approved the build plan with the choices listed under it. Peer review: High (saves, `STATE_VERSION`), in the wave PR.
- 2027-01-01: Built by an `eth-builder` agent, PR [#520](https://github.com/nk3668/ethuathia/pull/520) into `m7-wave-1`. Scope, evidence and browser checks are clean (two wording fixes went back to the builder). T0: no metric changed in either dungeon, and every hash difference comes from `STATE_VERSION` and `best`. The full test run had timeouts on this machine: 12 of 7034 failed and passed when rerun alone. The base times out in its full run too, and the slow files take the same time on both.
- 2027-01-01: If a respec locks a named adventurer's class, their slot shows a recruit, and a party edit made then saves it as one. They stay on the roster.
- 2027-01-01: Closed. The High peer review comes with the wave 1 PR, which waits for ETH-123 and ETH-108.
