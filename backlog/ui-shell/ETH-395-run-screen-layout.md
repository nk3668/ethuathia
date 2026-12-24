---
id: ETH-395
title: Show all four heroes at once and move the extra tabs out of the run screen
type: feature
status: done
priority: P2
milestone: M5.6
epic: ui-shell
size: M
depends_on: [ETH-384]
created: 2026-12-23
updated: 2026-12-23
---

## Summary
During a run the Party column shows a short card for every hero without scrolling, the right panel shows the party’s tactics or the selected hero, and Town, Codex, Graveyard, Stats and Options move to a menu in the top bar.

## Why
With four heroes at 1600x950 the cards need about 1,060px of height and get 667px, so the third and fourth are cut off. The right panel holds six tabs, most of them not needed during a run, and the Town trees are cramped in it. See `CLAUDE.md` §8 and `docs/VISUAL-DESIGN.md` §3.

## Acceptance criteria
- [x] At 1600x950, with four heroes, all four cards are fully visible without scrolling. Each shows the slot badge, name, role, level, HP with ward, MP if the class has it, statuses, current action, and low HP, floor, possessed and dead states.
- [x] Clicking a card selects that hero and the right panel shows their details: stats, abilities, gear, pack and tactics, with Possess. Clicking it again, or a clear Back control, returns to the party view. The cards never change size or order when selection changes.
- [x] With no hero selected, the right panel shows the loadout, stance and formation, and one line per hero that opens their details.
- [x] A Menu button in the top bar lists Town, Codex, Graveyard, Stats and Options. Each opens in a large window over the run, with a title, a close button, Escape to close, and focus returned to the button.
- [x] Every control that exists on the run screen today is still reachable by mouse and keyboard: existing shortcuts, gear orders, gives, stash, throw targeting, following a hero, and Codex links.
- [x] Opening the menu or a window doesn’t pause or change the run by itself, and the Prepare screen is unchanged.
- [x] Narrow windows still work, with the drawer and one-line cards that exist today. The saved UI state from before this change still loads.
- [x] Tests cover selection, the party view, the menu windows and focus. `docs/VISUAL-DESIGN.md` matches.

## Notes
- Nate chose on 2026-12-23: hero details open in the right panel, and the other five tabs go to a top bar menu that opens large windows.
- ETH-393 (the Low HP mark crowds the name) is on these cards: fix it here if the new card replaces that markup, and close it then.
- ETH-396 is built at the same time and owns the wording of AI reasons (`logText/`, `intentText.ts`). This item doesn’t edit those files.

## Log
- 2026-12-23: Filed from Nate’s approved UI ideas 1 and 3. Nate settled the two open choices (see Notes). Started in Wave UI-1.
- 2026-12-23 (Claude): built on `eth-395-run-screen-layout`: always-visible cards, right panel party view and hero details, Menu button with five windows. One selection drives details and follow (collapse the panel to follow without it). The full card's Low HP mark moved to its own marks row (ETH-393's full-card part); on a 900px compact card a long name now truncates and the HP bar stays about 30px, so ETH-393 is left open for that. `npm run typecheck`, `lint` and `test/ui` pass (850); checked in a browser at 1600x950, 1366x768 and 900x750.
- 2026-12-23: Merged into `m56-ui-wave-1` in #374 on Nate's go-ahead, without an outside review. Checked together with ETH-396 in the browser.
