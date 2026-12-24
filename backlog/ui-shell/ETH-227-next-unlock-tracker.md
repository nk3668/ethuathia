---
id: ETH-227
title: Next-unlock tracker on the HUD and run summary
type: feature
status: idea
priority: P3
milestone: M5.6
epic: ui-shell
size: S
depends_on: [ETH-023, ETH-063]
created: 2026-12-07
updated: 2026-12-23
---

## Summary
A small HUD line and a run-summary line show the closest town node (or nodes) the player is working toward, such as "Hardy Recruits II: 340/500 Renown (68%)".

## Why
"Idle decisions matter" (`CLAUDE.md` §1): knowing what a run is paying toward helps the player choose what to bring and how risky to make it. Currencies and the at-risk versus banked split are in §3, and the town trees in §4. Every number needs a tooltip (§8).

**Status: an idea awaiting Nate's approval. Nothing here is decided.**

## Draft spec
- **What it shows:** the node name, the current amount over the cost, the percentage, and the currency, using the suffix number format (1.2k, 3.4M) from §3.
- **During a run:** banked and at-risk progress are shown separately. At-risk currency is not spendable until the run ends, so the line must not suggest it is. For example "340/500 Renown (banked 240, at risk +100)".
- **Which node:** the player can pin a specific node from the Town tree. With nothing pinned, it shows the cheapest next node per currency (Renown, Trophies, Favor), skipping nodes that are locked by prerequisites the player cannot yet buy.
- **Run summary:** a line showing the tracker after the run's earnings are banked, and whether a node became affordable.
- **UI-only:** it reads the meta and town state and adds no sim state.
- **Accessibility:** a tooltip with the full numbers and the node's effect; progress is shown as text plus a bar, never by color alone (§8).

## Acceptance criteria
- [ ] The HUD shows the pinned node, or the cheapest next node per currency when none is pinned
- [ ] Banked and at-risk progress are shown separately during a run
- [ ] The Town tree has a pin control, and the pin persists in the profile
- [ ] The run summary shows the tracker line with the banked result
- [ ] Numbers use the suffix formatter; the tooltip has the exact values; meaning is not conveyed by color alone
- [ ] A UI test covers the pinned, unpinned and affordable cases

## Open questions
- One node, or one per currency?
- What happens when the pinned node is bought or becomes locked (unpin silently, or pick the next)?
- Does the pin belong in the profile slice (needs a save migration) or in UI state only?
- Should locked nodes with a building quest requirement count, or only buyable ones?

## Notes
- No milestone fits cleanly: the town trees finished in M2, and this is a UI polish item. It is filed as `later` and can be pulled into whatever milestone touches the HUD next.
- It is UI-only, so it skips the sim compare gate (see `backlog/README.md`, Gates).

## Log
- 2026-12-07: Filed at Nate's request from Claude's engagement suggestions after reviewing ETH-222/223.
- 2026-12-23: Moved from `later` to M5.6 as Wave UI-3: Nate approved it with the other UI ideas. The open questions are still open.
