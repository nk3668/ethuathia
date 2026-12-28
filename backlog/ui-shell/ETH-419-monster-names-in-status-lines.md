---
id: ETH-419
title: Name monsters in status log lines instead of "#168"
type: bug
status: dropped
priority: P2
milestone: later
epic: ui-shell
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-26
---

## Summary
A status line about a monster names it by number: "#168 is Bleeding again, stacking (3 turns)."

## Why
Every line in the log should say who it is about (`CLAUDE.md` §1). The log panel's `nameOf` knows only the party (`src/ui/shell/LogPanel.tsx`), so a line that names a monster through it falls back to `#id`. Combat lines avoid this by carrying the monster's def and names in the event.

## Acceptance criteria
- [ ] No log line shows `#id` for a monster: statuses taking hold, refreshing and ending, and any other line that uses `nameOf` for an actor that may be a monster.
- [ ] Monsters are named as combat lines name them, with their variant names, and nothing hidden is given away.
- [ ] A test words every event type with a `nameOf` that knows only the party, and fails on `#id`.

## Notes
ETH-414 fixes this for one line only, The Last Chandler's own. Its event fields can be reused here.

## Log
- 2026-12-24: Found in the browser check of ETH-413 and ETH-414. It predates both.
- 2026-12-26: Dropped as a duplicate of [ETH-391](ETH-391-monster-names-in-status-log.md) in the [M5.7 merge review](../M5.7-REVIEW.md); its unique criteria were merged there.
