---
id: ETH-396
title: Keep routine AI reasoning out of the default log
type: feature
status: done
priority: P2
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-384]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
The All filter hides routine AI decision lines. They stay under the AI filter, and rule numbers such as "baseline #48" no longer show.

## Why
In a sampled run 20 of the last 33 log lines were AI decisions such as "Explore: heading for unexplored ground (baseline #48)", which pushes fights and finds out of view. Every AI action must still be explainable (`CLAUDE.md` §1).

## Acceptance criteria
- [x] All hides routine decision lines (`ruleFired`, and other lines that only explain a choice). The AI filter still shows every one of them.
- [x] All still shows AI lines the player needs: stuck, answers to the player’s own orders (given, dropped, redirected), possession, and tactic changes.
- [x] The player can tell that lines are hidden and how to see them.
- [x] No log line, card or tooltip shows a rule’s number. A line from a tactic or the player still says so.
- [x] Repeat folding, the adventurer filter, highlights, the collapsed one-line log and auto-scroll behave as before.
- [x] Tests cover which events All shows and hides, so a new AI event has to choose. `docs/VISUAL-DESIGN.md` matches.

## Notes
- The `ai` category mixes routine decisions with answers to the player’s orders, so filtering by category alone would hide too much. Mark the routine kinds in the log text records.
- The sim’s own trace keeps its rule indexes: the balance tools use them.

## Log
- 2026-12-23: Filed from Nate’s approved UI idea 2. Started in Wave UI-1.
- 2026-12-23: Built. Each `ai` log entry now says whether it is `routine` (required by its type); All leaves routine lines out, and rule numbers are gone from log lines and cards (`(baseline)`, `(tactic)`, `(player)`). In one browser run (turns 134 to 739) All went from 511 lines to 280.
- 2026-12-23: Merged into `m56-ui-wave-1` in #373 on Nate's go-ahead, without an outside review. Checked together with ETH-395 in the browser.
