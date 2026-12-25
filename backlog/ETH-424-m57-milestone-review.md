---
id: ETH-424
title: M5.7 milestone review - what was built, how it plays, and a demo
type: chore
status: done
priority: P2
milestone: M5.7
epic: none
size: S
depends_on: [ETH-420, ETH-421]
created: 2026-12-25
updated: 2026-12-25
---

## Summary
Review M5.7 (route forks) with Nate: what was built, how the player uses it, what it does to the game and what would go well with it, with a short demo.

## Why
Nate asked for a review like this at the end of every milestone (2026-12-24). This is the first one. It closes M5.7 in place of the balance capstone, which is on hold (ETH-378).

## Acceptance criteria
- [x] An overview of what the milestone built.
- [x] How the player interacts with each part.
- [x] How it affects the gameplay, keeping what was measured apart from what is a judgment.
- [x] What would complement it well as a future milestone, if anything. These are suggestions: no backlog items unless Nate asks.
- [x] A demo as a short slide deck, with screenshots or clips from the real game and no mock-ups.
- [x] It says what was left untested or untuned because ETH-378 is on hold.
- [x] The deck is in `docs/design/` and its README index, the same version Nate reviews.
- [x] Nate has reviewed it, and M5.7 is closed in the backlog.

## Notes
- It reviews the milestone and doesn't tune anything. No sim run goes over 20 seeds.
- For the "untested" part: ETH-416's Log says no simulated run has met The Orchard Queen. That is out of date, see the Log below.
- Peer review: Low (docs only).

## Log
- 2026-12-25: Created at Nate's request as wave 6, the last of M5.7. M6 follows.
- 2026-12-25: Claimed by Claude for M5.7 wave 6 (the only item), branch `m57-wave-6`, worktree `.claude/worktrees/eth-424`.
- 2026-12-25: Deck built from real runs at `main` 6cf43e4a: `docs/design/m57-review.html`, https://claude.ai/artifact/HYXmkEV4n68LFvDX28KxXM. The scenes are Old Delve seed 3 and Underfold seed 3, replayed in the live app with no staging. Town screens use a prepared profile.
- 2026-12-25: Measured for the review, 20 seeds a row, as forks off / default / always the alternate. Wins: lone recruit in the Old Delve 7 / 7 / 10, party of 4 there 20 / 20 / 20, party of 4 in the Underfold 3 / 6 / 2, and the same party with `--talents random:40` 17 / 18 / 17. No clear difference between routes.
- 2026-12-25: The Orchard Queen is met in ordinary runs: 6 of 20 for the party of 4 and 20 of 20 for the trained one, and she died every time. The three new mini-bosses killed 2 adventurers in 105 meetings, against 8 in 110 for the ones they replace.
- 2026-12-25: Not traced: stuck detection fired for the lone recruit in 1 run of 20 with forks off, 7 on the default and 4 on the alternate route.
- 2026-12-25: Checked in the code: Steady, the default stance, always takes the usual stratum, so a player who never picks a route never sees the new ones. The route taken is only in the log, not in the run summary, highlights or history. Waiting for Nate's review.
- 2026-12-25: Nate reviewed the deck, liked it in general and approved the merge. PR #417 into `main`. Closes M5.7; M6 is next.
