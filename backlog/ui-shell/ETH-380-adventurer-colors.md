---
id: ETH-380
title: Color-code the adventurers so it is easy to tell who is who
type: feature
status: idea
priority: P2
milestone: M5.6
epic: ui-shell
size: M
depends_on: []
created: 2026-12-22
updated: 2026-12-23
---

## Summary
Give each adventurer in the party one color and use it everywhere they appear, so the player can match a name in the log to a card and to a figure on the map at a glance.

## Why
Nate asked for it (2026-12-22): it should be easy to discern who is who. Today only the map does this. Each party slot has its own hue there (`PARTY_HUES` in `src/ui/map/glyphs.ts`), plus a small slot number, and the edge markers use the same hue. Party cards, the log and the other panels show every name the same way.

## Acceptance criteria
- [ ] Each party member has one color, the same on the map, their party card and their name in the log
- [ ] Other places that list party members use it too (candidates: Tactics, Prepare, the possessed strip, the run summary)
- [ ] Every member of a full party has a different color
- [ ] Color is never the only sign: the slot number or name is always there too (`CLAUDE.md` §8)
- [ ] The colors read clearly on every background they appear on, and stay distinct for common kinds of color blindness
- [ ] The colors don't read as something else, such as a log category, a danger warning or the selected and possessed states
- [ ] `docs/VISUAL-DESIGN.md` describes the colors and where they are used

## Notes
- UI only: no sim change, so no balance run.
- Start from the map's four hues. Two of them match other colors in use: `#f2c14e` is also gold's, and `#5cc2c7` is also the log's Discovery color. They repeat from the fifth slot on, so check them against `MAX_PARTY_SIZE`.
- Move the colors to one shared place, so the map and the rest of the UI can't drift apart.
- Open for the spec: whether a color belongs to the party slot or stays with the adventurer from run to run, whether the player can choose it, and how strongly cards and log names show it (colored text, a stripe or a small badge with the slot number).

## Log
- 2026-12-22: Created at Nate's request during Wave 13. For M5.6, whenever there is room; not placed in a wave yet.
- 2026-12-23: Placed in M5.6 Wave 16 with ETH-381 by Claude (Nate left the choice).
