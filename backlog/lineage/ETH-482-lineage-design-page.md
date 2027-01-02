---
id: ETH-482
title: Lineage design page - the Ossuary and Tavern trees, heirloom rules and where traits come from
type: spike
status: done
priority: P2
milestone: M7
epic: lineage
size: M
depends_on: []
created: 2027-01-01
updated: 2027-01-01
---

## Summary
One design page for Nate to review before the M7 buildings are built: the Ossuary and Tavern trees (two tiers each), their building and tier quests, the heirloom rules and where traits come from.

## Why
Four M7 items rely on the Ossuary or the Tavern, and neither has a design or an item. Nothing in the game grants a trait yet, though descendants (ETH-126) inherit one. See `CLAUDE.md` §4 and §7.

## Acceptance criteria
- [x] Both trees: every node with its effect, cost, ranks and prerequisites, and a capability beside each numeric upgrade (`docs/GAME-DESIGN.md` §4)
- [x] The quest that opens each building and the quest that opens each Tier II
- [x] Heirloom rules: what counts as the best item, how many are kept, and what happens once one is recovered
- [x] Which traits exist and how an adventurer gains one, enough for ETH-104 and ETH-126 to build on
- [x] The page is in `docs/design/` and its README index, the same version Nate reviews
- [x] Nate has approved it, and `docs/GAME-DESIGN.md` §4 and §7 match

## Notes
- Each node names the item that builds it. No node is sold before it does something.
- Peer review: Low (docs only).

## Log
- 2027-01-01: Created while planning M7 with Nate. Wave 1, Claude lane.
- 2027-01-01: Claimed by Claude (branch `eth-482`, worktree `.claude/worktrees/eth-482`, cut from `m7-wave-1` at 44638695). Draft page written: [m7-lineage.html](../../docs/design/m7-lineage.html). Waiting for Nate's review and four decisions: the Ossuary's currency (Favor can't be earned before M8), what happens to a recovered heirloom, whether quirks can be bad, and how the Tavern opens. The draft's Tier II nodes use nemeses, kin, quirks and dungeon recruits, so ETH-485 and ETH-486 now depend on those items, all in earlier waves.
- 2027-01-01: Nate answered the four decisions. The Ossuary gets its own currency instead of Favor, spent alone or with Trophies; victories pay it, with 2% more per earlier victory of each adventurer, up to 10% each, and no reset. Heirlooms belong to their finder and are passed on at retirement. Quirks are good or bad. The Tavern opens by itself. Claude named the currency Vigil Candles and filed ETH-489. The page and `docs/GAME-DESIGN.md` are updated; Nate has not approved the whole page yet.
- 2027-01-01: Nate asked for fitting bounties to reward Vigil Candles too. Added eight to the page (six existing found ones in ETH-489, two new board ones in ETH-487).
- 2027-01-01: Nate: Candle bounties only once the Ossuary is open. The two new ones are not offered before that; the six existing ones stay as they are and gain their Candles then.
- 2027-01-01: Nate approved the page, including three rules Claude added: an heirloom waits at the Ossuary when its owner is dismissed or leaves a full roster, nobody can swap theirs for another, and Omens multiply Candles. Done. Docs only, so no game checks were run.
