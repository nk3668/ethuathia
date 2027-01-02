---
id: ETH-068
title: Persistent roster, graveyard and Graveyard tab
type: feature
status: in-progress
priority: P2
milestone: M7
epic: lineage
size: M
depends_on: [ETH-034, ETH-062, ETH-064, ETH-119, ETH-120, ETH-122]
created: 2026-11-17
updated: 2027-01-01
---

## Spec at a glance
**Draft for Nate's approval. Nothing is built yet.**

- **What changes for the player:** survivors come back. A party slot can hold a named adventurer from the roster, with their own tactics and talents. The Graveyard shows each fallen adventurer's epitaph and best item.
- **What stays the same:** levels reset to 1 each run, recruits still fill open slots, and no run ever waits for a roster decision.
- **Biggest risks:** old saves with many unused survivors, and the two places a build is kept today (the slot and the record).
- **Saves:** the `adventurers` slice goes to version 4, the remembered party choice gains an optional adventurer, and `STATE_VERSION` goes up by one for the best item.
- **Decisions needed:** the four under Open questions.

## Summary
Adventurers persist between runs. Survivors return to the roster with their history, title and build. The fallen go to the graveyard with an epitaph and their best item.

## Why
See `CLAUDE.md` §7 (Roster, Graveyard tab) and principle 4 (Attachment). Every later M7 item builds on it. Today `startRun` reuses a survivor's record only for a Rematch, so every other run is made up of strangers.

## Acceptance criteria
- [ ] **Roster tab** on Prepare, beside the Graveyard: each adventurer's name, title, class, race, peak level, traits and history, and a count out of `ROSTER_SIZE` (50). It can be sorted and it reads well with 50 entries
- [ ] **Party slots** can hold a named adventurer. Their class and race are fixed, they bring their own tactics and talents, and edits are saved to them. Nobody can be in two slots. A slot whose adventurer is gone falls back to a recruit of the same class and race
- [ ] **After a run**, survivors return, and the fallen leave their slot and the roster. This works for a victory, a retreat, a wipe, a Rematch and auto-restart
- [ ] **Graveyard** entries show a generated epitaph and the best item the adventurer wore. Both are stored once made. Older entries gain an epitaph and say that the best item was not recorded
- [ ] **A full roster** and **old saves** follow Nate's answers below, and the player is told who left
- [ ] **Tests:** the roster round trip for each way a run ends, a save from before this change, a save with more than 50 survivors, and a stale adventurer in a remembered slot

## Open questions
1. **Who fills a slot after a run?**
   - **A (recommended):** a survivor stays in the slot. A fallen adventurer's slot goes back to a recruit of the same class and race. Idle players build up veterans without doing anything.
   - **B:** every slot goes back to a recruit, and the player picks veterans each time.
   - **C:** as A, but the best-fitting rested adventurer on the roster takes a fallen one's place before a recruit does.
2. **What happens when the roster is full?**
   - **A (recommended):** the run goes ahead. Afterwards the adventurer with the fewest survived runs who is not in a party slot leaves, and the run summary names them. The player can mark adventurers to keep.
   - **B:** no new recruits until the player makes room. This can stop auto-restart.
   - **C:** the new survivor is the one who leaves.
3. **What about the survivors already in old saves?**
   - **A (recommended):** keep the 50 with the most survived runs, then the highest peak level. The rest leave quietly, with one notice on first load.
   - **B:** start with an empty roster. The graveyard is kept.
4. **Can the player dismiss someone?**
   - **A (recommended):** yes, between runs, with a confirmation. They leave for good and don't go to the graveyard.
   - **B:** no. They leave only by dying, retiring (ETH-124) or a full roster.

## Notes
**Assumed unless Nate objects**
- **Title:** an adventurer earns one title from `grammar.title` when they survive their fifth run. It doesn't change any number.
- **Best item:** the most valuable piece of gear they were wearing when they fell, by `unitValue`. Starting kit doesn't count. This item stores its name and id for show. ETH-069 stores the real item under the heirloom rules from ETH-482.
- **Forge Stamp** stays with the slot, as it marks the kit and not the person.

**Edge cases**
- `startRun` issues a record before the run begins, so an abandoned or reloaded run leaves an active record with no runs. Those are not roster members. The next `startRun` clears them, except for anyone in the party.
- Closing the game mid-run still drops the run (ETH-410, `later`), so it also undoes a death. That matters more once deaths are permanent. This item doesn't change it.
- A saved party loadout names classes, not people. Applying one keeps a named adventurer whose class matches and otherwise sets the slot to a recruit.
- The death record's `cause` is a phrase ("was slain by a slate hound"), but `grammar.epitaph` expects a noun ("poison"). The grammar or the recorded cause has to change, so that no epitaph reads wrongly.
- Two adventurers may share a name over time. Everything goes by record id.

**Code**
- `src/meta/prepare/party.ts`: `RecruitPick` gains an optional `recordId`; `fillParty` uses it
- `src/meta/prepare/build.ts`: `startRun` reuses the chosen record, with the record as the one source of its build
- `src/meta/slices/adventurers.ts`: version 4, the epitaph, best item and title in `recordRun`, and the roster limit
- The death tracker in `src/sim/run/`: the best item at the moment of death, before the gear drops
- `src/ui/prepare/`: the slot picker in `HeroRow.tsx` and `PartyPanel.tsx`, and the Roster tab
- `src/ui/stats/GraveyardPanel.tsx`: the epitaph and best item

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
