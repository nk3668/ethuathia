---
id: ETH-380
title: Color-code the adventurers so it is easy to tell who is who
type: feature
status: done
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
- [x] Each party member has one color, the same on the map, their party card and their name in the log
- [x] Other places that list party members use it too (candidates: Tactics, Prepare, the possessed strip, the run summary)
- [x] Every member of a full party has a different color
- [x] Color is never the only sign: the slot number or name is always there too (`CLAUDE.md` §8)
- [x] The colors read clearly on every background they appear on, and stay distinct for common kinds of color blindness
- [x] The colors don't read as something else, such as a log category, a danger warning or the selected and possessed states
- [x] `docs/VISUAL-DESIGN.md` describes the colors and where they are used

## Spec (approved by Nate, 2026-12-23)
- **Colors:** by slot, `#fff0a0`, `#5fa8ff`, `#e86fc0`, `#8edb5a`. By my calculation the closest pair is about four times further apart for red-weak vision than today, and each has at least 5:1 contrast on cards. Nate checks them in a screenshot.
- **One source:** move `PARTY_HUES` to a new `src/ui/partyColors.ts`, used by the map (`glyphs.ts`, `edgePips.ts`) and the rest of the UI.
- **Where:** a numbered badge on party cards, the in-run Tactics panel, the possessed strip, This run stats and the run summary. A colored, slightly bolder name in log lines, highlights and the Chronicle toast.
- **Log names:** add a "member" kind to `LogPart` and split names out centrally in `describe` and `momentLine` (`src/ui/shell/text.ts`), so no event wording changes. Plain text, filters and repeat folding stay the same.
- **Left out:** the Prepare screen, until ETH-384 merges. Filed as **ETH-392** (idea).

## Notes
- UI only: no sim change, so no balance run.
- Start from the map's four hues. Two of them match other colors in use: `#f2c14e` is also gold's, and `#5cc2c7` is also the log's Discovery color. They repeat from the fifth slot on, so check them against `MAX_PARTY_SIZE`.
- Move the colors to one shared place, so the map and the rest of the UI can't drift apart.
- Open for the spec: whether a color belongs to the party slot or stays with the adventurer from run to run, whether the player can choose it, and how strongly cards and log names show it (colored text, a stripe or a small badge with the slot number).

## Log
- 2026-12-22: Created at Nate's request during Wave 13. For M5.6, whenever there is room; not placed in a wave yet.
- 2026-12-23: Placed in M5.6 Wave 16 with ETH-381 by Claude (Nate left the choice).
- 2026-12-23: Nate allowed merging this wave's item PRs into `m56-wave-16` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-23: Nate decided: colors belong to the party slot; a numbered badge on cards and lists, a colored name in the log. The Prepare screen is left to ETH-392, since ETH-384 is reworking it.
- 2026-12-23: Spec approved by Nate. Started on `eth-380-adventurer-colors`, from `m56-wave-16`; worktree `.claude/worktrees/eth-380`. Sonnet builder, Opus review. Peer review: Low.
- 2026-12-23: Done in [#369](https://github.com/nk3668/ethuathia/pull/369). 4,635 tests pass. A fresh-context Claude review found no blockers; its fixes: names in the monospaced log are 700 (its font has no 500), and a name inside a content name ("Marrow pie") stays plain. Checked in the running app. Slot 2 is fairly close to the MP bar blue; Nate has the screenshots.
