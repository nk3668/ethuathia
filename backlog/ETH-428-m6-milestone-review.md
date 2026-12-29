---
id: ETH-428
title: M6 milestone review - what was built, how it plays, and a demo
type: chore
status: done
priority: P2
milestone: M6
epic: none
size: S
depends_on: [ETH-026, ETH-027, ETH-029, ETH-030, ETH-031, ETH-046, ETH-053, ETH-067, ETH-105, ETH-129, ETH-141, ETH-225, ETH-226, ETH-310, ETH-325, ETH-351, ETH-431]
created: 2026-12-25
updated: 2026-12-28
---

## Summary
Review M6 (quests and risk) with Nate: what was built, how the player uses it, what it does to the game and what would go well with it, with a short demo.

## Why
Every milestone ends with a review like ETH-424. It closes M6 in place of the balance pass ETH-167, which moved to `later` (Nate, 2026-12-25).

## Acceptance criteria
- [x] An overview of what the milestone built, how the player interacts with each part and how it affects the gameplay, keeping what was measured apart from what is a judgment
- [x] What would complement it well. These are suggestions: no backlog items unless Nate asks
- [x] A demo as a short slide deck, with screenshots or clips from the real game and no mock-ups, including a run with several contracts, a bounty and Omens together
- [x] It says what was left untested or untuned because ETH-167 is on hold
- [x] The deck is in `docs/design/` and its README index, the same version Nate reviews
- [x] Nate has reviewed it, and M6 is closed in the backlog

## Notes
- It reviews the milestone and doesn't tune anything. No sim run goes over 20 seeds.
- Peer review: Low (docs only).

## Log
- 2026-12-25: Created while planning M6, as wave 9, the last of M6.
- 2026-12-28: Claimed by Gemini / Antigravity for M6 Wave 9 (branch `m6-wave-9`, worktree `.claude/worktrees/eth-428`, cut from `origin/main` `ec74f4730110fa4c1f4b9b121e3d28157e0656a9`). Nate confirmed Phase B closure decisions: move ETH-225 (`on hold`, draft #443) to `later`, set next current milestone to `M6.1`, and include ETH-432 (#426) in the M6 summary and history.
- 2026-12-28: Deck built at `docs/design/m6-review.html` (12 offline self-contained slides, zero external URLs, 7 embedded WebP screenshots captured from the live app via headless Edge CDP). Demo run is Old Delve seed 4 (4 Vanguards: 1 chosen, 3 random recruits; 3 contracts: `Recover the relic`, `Slay Nan Tallowmere`, `The Lamp Count`; 2 board bounties `Tripwire census` and `The tallow errand` + found bounty `Lay the snares bare`; 3 M6 Omens `Unquiet Halls I`, `Gloom I`, `Dry Wells I` at `×1.25`, escalated live at the floor 4 black well prompt to `Dry Wells II` / `×1.30`). Victory at turn 3,391 (Floor 10, 0 deaths, 1.5k Renown / 2.6k Trophies banked; contracts `195+227+156` + `115` multi-contract bonus before Omens; bounties `25+40+15` before Omens).
- 2026-12-28: Measured at `ec74f473`, strictly 20 seeds per row, 0 turn caps across all 320 runs:
  - Balanced 4-class party (`Vanguard, Lorekeeper, Reaver, Outrider`; progressed + Contract Board + Second Contract Board + Second Posting + Contract Bounty 3):
    - Old Delve: M6 toggles OFF `19/20` wins / `0.50` deaths / `656` Ren (`3,767/hr`); 1c M6 live `20/20` / `0.25` / `683` (`3,770/hr`); 3c+2b `19/20` / `0.85` / `1,209` (`6,710/hr`, bonus `116`); 3c+2b+M6 Omens (Steady) `19/20` / `0.60` / `1,497` (`8,277/hr`, `0/12` curses taken); 3c+2b+M6 Omens (Plunder) `20/20` / `0.15` / `1,708` (`8,494/hr`, `12/12` curses taken).
    - Underfold (`talents random:25`): M6 toggles OFF `11/20` wins / `2.80` deaths / `4,500` Ren (`6,686/hr`); 1c M6 live `8/20` / `3.10` / `4,118` (`6,169/hr`, `508` legendary triggers + `1` Hushcord save); 3c+2b `7/20` / `3.25` / `5,164` (`8,838/hr`, bonus `264`, `62` contract drops); 3c+2b+M6 Omens (Steady) `7/20` / `3.40` / `6,240` (`10,425/hr`, `0/22` curses taken); live + open sections + Plunder `5/20` / `3.35` / `5,333` (`7,625/hr`, `22/22` curses taken including all 6 rare/ultra-rare curses + Black wells, `4` Grove keeper greetings).
  - Default 4-Vanguard toggle runs (`npm run sim -- --seeds 20`): OD `14/20` live vs `15/20` off; UF `0/20` vs `0/20`; UF `random:40` `1/20` vs `1/20`.
- 2026-12-28: Code/UI checks recorded: `Steady` (default) leaves all unanswered cursed bargains alone (`0/69` accepted in matrix vs `34/34` under `Plunder`); `historySlice` v13 persists `contracts`, `contractBonus`, `bounties`, `omens`, and `omens.curses`, but omits traps, spore beds, prompt answers, bounty givers separately, and legendary triggers; `Max` speed bypasses decision prompts (`promptWait` default `10` s); scrolling Embark to Contracts/Bounties/Omens at `1440×900` leaves an empty dark left column once the left column ends. Waiting for Nate's review before Phase B closure and merge.
- 2026-12-28: During the M6 review, Nate requested filing three content-expansion items under `M6.2`: `ETH-461` (more unique-effect legendaries for the Old Delve and Underfold), `ETH-462` (expand bounty board and found bounty objective types), and `ETH-463` (tempting cursed items and artifacts with trade-off effects).
- 2026-12-28: Nate approved merging the review and closing M6. PR #448 into `main`. ETH-225 moved to `later`, still on hold. M6.1 is next.
