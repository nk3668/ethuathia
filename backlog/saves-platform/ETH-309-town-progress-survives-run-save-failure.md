---
id: ETH-309
title: Keep town progress when a run's save can't be loaded
type: spike
status: done
priority: P2
milestone: later
epic: saves-platform
size: M
depends_on: []
created: 2026-12-14
updated: 2026-12-24
---

## Summary
Find out what happens today when the in-progress run can't be loaded (a corrupt or too-old run state, a failed migration, a crash mid-write), and make sure town progress (currencies, trees, roster, Mastery, Codex) still loads even when the run is lost.

## Why
Nate (2026-12-14): resuming a run is low priority, but progression must carry over. Bonus sections and expanded floors (M5.6) make run state bigger, so a run save that fails to load gets more likely, and it must never cost the player their town.

## Acceptance criteria
- [x] Experiment: break a saved run in a few ways (corrupt floor data, an unknown content id, a failed migration) and record what the game does now.
- [x] If a failure can lose town progress, propose the fix: for example save the profile and the run separately, or load the profile first and drop only the run.
- [x] Decide what happens to the lost run's at-risk currency (lost, or banked as on a retreat or a wipe) and tell the player in a message. **Moved to ETH-410:** runs are never saved today, so there is none to settle.
- [x] A save that can't be loaded opens a window at startup, and nothing is written until the player chooses.
- [x] With one section damaged, the player can keep the other twelve, after being told what would be lost. Not offered for a newer version's save or text that isn't a save.
- [x] The damaged original is kept aside before the first write, survives a reload and can be exported.

## Findings (2026-12-24)
**A lost run can't cost the town, because runs are never saved.** The save holds only the 13 town sections, and nothing in the app calls the sim's `deserialize`. So there is no broken run to load, and no at-risk currency to settle after one. Both come back only if ETH-410 adds run saves.

**The town save has its own weak spot.** Each section of a fresh save was broken in turn and read with `decodeSave`:

| What is wrong | Result |
|---|---|
| A section is missing | Loads; that section starts fresh, with a note |
| Any one section is damaged or holds one invalid value, even `settings` or `goal` | The whole save fails to load |
| Any one section is from a newer version | The whole save fails to load |
| The file is cut short or empty | The whole save fails to load |

From reading the code (not tried in the app):
- After a failed load the player gets a new, empty town. The stored save isn't overwritten, but nothing they play from then on is saved either.
- The only place that says so is the Save section of Options, so a player can miss it and lose the session too.
- A crash mid-write is covered on desktop: the save goes to a temporary file that then replaces the old one. No older copy is kept.

## Spec (approved by Nate, 2026-12-24)
1. **Say so at once.** When the save can't be loaded, a window opens at startup. It says why, that the old save is untouched, and that nothing is saved until the player chooses: load what can be read, import a backup, or start over. An export of the stored save is offered too.
2. **Load what can be read.** The healthy sections load and the damaged ones start fresh. The window names what would be lost, in the player's words, before they agree. It is never automatic, and isn't offered for a save from a newer game version or for text that isn't a save.
3. **Keep the damaged original.** Before the first write after that choice, the stored text is copied aside, and the Save section can export it.

**Decided during the build (Nate, 2026-12-24):**
- A save that can't be read at all can't be copied. It may still be replaced, but only after a second confirmation that the old file is lost for good.
- No "Play without saving". The builder had added it; Nate had it removed, so the window stays until a choice has gone ahead. Because that was the only way on when a copy failed, a failed copy now asks the same second question (Claude's choice, told to Nate).
- One kept copy is enough. A later failed save replaces it.

**Not in this item:** a rolling copy of the last good save (touches the Rust shell); run saves and their at-risk currency (ETH-410).

**Checks:** each section damaged alone, with the other twelve intact; the newer-version refusal; nothing written before a choice; the copy survives a reload; the window in the browser.

## Notes
Tabled until after M5.5 and M5.6 (Nate, 2026-12-14).

### How a choice treats the stored save
The stored save is read again when the player chooses to load, import or start over. If it has changed since launch, or was unreadable then and loads now, nothing is changed and the player is asked to reopen the game. After a choice the game writes as usual, without checking again. **Accepted trade-off:** a file repaired by hand after a choice whose write failed can be overwritten.

### Beyond the spec
- An import from Options now ends the run in progress without banking, in healthy games too. Before, the old run's result could mark an imported adventurer as fallen.
- A roster that starts fresh uses ids the run history doesn't name.

### Not verified
The desktop app. Its kept copy is in the webview's IndexedDB, which should survive a relaunch. No Tauri build was run.

## Log
- 2026-12-14: Created from the M5.5 review with Nate.
- 2026-12-24: Started by Claude (branch `eth-309-town-progress`, worktree `../ethania-eth-309`). Experiment done; fix drafted for Nate.
- 2026-12-24: Nate approved the warning and recovery, without the rolling last-good copy. The at-risk currency question goes with run saves to ETH-410.
- 2026-12-24: Built by a Sonnet agent and reviewed by Claude, then by a separate Opus agent in three rounds. Round 1 found three ways to lose or damage a town, or to hide what would be lost. Round 2 found that the fix could stop saving for good, so the check before each write was removed. Round 3 found nothing to stop the merge.
- 2026-12-24: Checks on db5e6df3: typecheck and lint pass; full suite 416 files, 5245 tests pass. No sim run: `src/sim` is unchanged. The minor findings left over are ETH-412.
- 2026-12-24: PR https://github.com/nk3668/ethuathia/pull/398 opened, peer-review priority High. Waiting for a peer review (or Nate's waiver) and Nate's go-ahead.
- 2026-12-24: Nate had "Play without saving" removed and said to merge once Claude was happy with it, which waives the peer review. The separate review agent passed 48e0e114. Checks on it: typecheck and lint pass; full suite 416 files, 5252 tests pass. In the browser, nothing behind the window could be clicked, tabbed to or reached by a key, and loading what could be read kept the damaged original. Done.
