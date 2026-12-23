---
id: ETH-396
title: Keep routine AI reasoning out of the default log
type: feature
status: in-progress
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
- [ ] All hides routine decision lines (`ruleFired`, and other lines that only explain a choice). The AI filter still shows every one of them.
- [ ] All still shows AI lines the player needs: stuck, answers to the player’s own orders (given, dropped, redirected), possession, and tactic changes.
- [ ] The player can tell that lines are hidden and how to see them.
- [ ] No log line, card or tooltip shows a rule’s number. A line from a tactic or the player still says so.
- [ ] Repeat folding, the adventurer filter, highlights, the collapsed one-line log and auto-scroll behave as before.
- [ ] Tests cover which events All shows and hides, so a new AI event has to choose. `docs/VISUAL-DESIGN.md` matches.

## Notes
- The `ai` category mixes routine decisions with answers to the player’s orders, so filtering by category alone would hide too much. Mark the routine kinds in the log text records.
- The sim’s own trace keeps its rule indexes: the balance tools use them.

## Log
- 2026-12-23: Filed from Nate’s approved UI idea 2. Started in Wave UI-1.
