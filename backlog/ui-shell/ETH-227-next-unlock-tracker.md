---
id: ETH-227
title: Next-unlock tracker on the HUD and run summary
type: feature
status: done
priority: P3
milestone: M5.6
epic: ui-shell
size: M
depends_on: [ETH-023, ETH-063]
created: 2026-12-07
updated: 2026-12-24
---

## Summary
One goal line in the top bar and in the run summary shows the Town upgrade the player is working toward, such as "Hardy Recruits II: 240/500 Renown, +100 at risk". The player can pin the goal in the Town; otherwise the game picks the closest one. The run summary also stops showing its earnings three times.

## Why
"Idle decisions matter" (`CLAUDE.md` §1): knowing what a run is paying toward helps the player choose what to bring and how risky to make it. Currencies and the at-risk versus banked split are in §3, and the town trees in §4. Every number needs a tooltip (§8).

## Decisions (Nate, 2026-12-23)
- **One goal**, not one per currency.
- **Pin:** any upgrade the Town shows can be pinned, and the line names what still blocks a locked one. Buying it (any rank) clears the pin. If a respec locks it again, the pin stays.
- **Automatic pick**, with nothing pinned: only upgrades that lack nothing but currency.
- **The pin is in the save**, so it goes with exports and Start over clears it.
- **At risk stays apart:** the count and the solid part of the bar are banked currency only; at-risk currency is a separate "+100 at risk" and a hatched part of the bar.
- **Run summary:** the chips under the title (banked amounts and unlock count) and the banked-and-lost bars go. The currency table is the one place for earnings, and the goal line takes the chips' place.

## Spec
- **Which goal:** a pure function in `src/meta/` takes the profile and gives the pinned upgrade, or else the pick. The pick is the upgrade in a shown building with the highest banked share of its next price, ties going to the cheaper, then to content order. Upgrades already affordable are passed over while any other candidate is left; if none is, the cheapest affordable one shows as ready to buy. With nothing left to buy there is no line. At-risk currency never changes the pick, so it holds still during a run.
- **Prices in two currencies:** the line shows the currency furthest from its price; the tooltip lists all of them.
- **Ranked upgrades:** the goal is the next rank, named with its numeral.
- **Top bar:** shown in camp and during a run. It must fit beside the existing controls at 1400x850 and 1600x950, and shorten in a narrow window.
- **Run summary:** the goal is picked from what was banked before this run, then shown with the banked total after it, so a goal this run paid for reads as ready to buy. A past run shows no goal line.
- **Pin control:** in the Town's upgrade details, a toggle button that says whether it is pinned.
- **Storage:** a new profile slice. A save without it starts with no pin. A pin for an upgrade that no longer exists or is fully bought is ignored.
- **UI and meta only:** no sim state.

## Acceptance criteria
- [x] The top bar shows the pinned upgrade, or the automatic pick when none is pinned, in camp and during a run
- [x] Banked and at-risk progress are shown apart, and at-risk currency is never counted as banked
- [x] The Town has a pin control; the pin survives save, export and import, is cleared by buying the upgrade and by Start over, and stays through a respec
- [x] A pinned upgrade that is locked says what it needs
- [x] The run summary shows the goal with the banked result and says when this run made it affordable; its chips and bars are gone
- [x] Numbers use the suffix formatter; the tooltip has the exact values and the upgrade's effect; meaning is never by color alone
- [x] Tests cover the pick, the pin's lifecycle, old saves, and the pinned, automatic, locked and affordable lines; `docs/` matches

## Notes
- UI and meta only, so it skips the sim compare gate (`backlog/README.md`, Gates).
- Peer review: **High**, because it adds to the save.

## Log
- 2026-12-07: Filed at Nate's request from Claude's engagement suggestions after reviewing ETH-222/223.
- 2026-12-23: Moved from `later` to M5.6 as Wave UI-3: Nate approved it with the other UI ideas. The open questions are still open.
- 2026-12-23: Nate settled the open questions and had the summary's repeated earnings removed here (see Decisions). Claimed in Wave UI-3 (Claude), on branch eth-227-goal-tracker from m56-ui-wave-3.
- 2026-12-23: Built and reviewed by Claude; 4,882 tests pass, and the top bar was measured in the browser at four widths. Peer review: High (new save slice). Seen on the way, not from this item: at 1400x850, possessing with four currencies, Retreat covers part of the Stance picker (see ETH-394).
- 2026-12-24: Done in PR #383. Nate gave the go-ahead to merge with no outside review on record; a peer can still review it in the wave PR to main. ETH-394 now covers the 1400-wide overlap (Nate).
