---
id: ETH-489
title: Vigil Candles - a currency for victories, spent at the Ossuary
type: feature
status: idea
priority: P2
milestone: M7
epic: town-meta
size: S
depends_on: [ETH-068, ETH-482]
created: 2027-01-01
updated: 2027-01-01
---

## Summary
A new currency, Vigil Candles. Victories pay it, experienced adventurers raise the payment, and the Ossuary spends it.

## Why
Nate wanted the Ossuary to have a currency that fits its theme (2027-01-01). Favor belongs to deities and waits for M8. See `CLAUDE.md` §3.

## Acceptance criteria
- [ ] A victory pays 100 Candles in the Old Delve and 250 in the Underfold (provisional). A retreat or a wipe pays none
- [ ] Each adventurer in the run adds 2% for every victory they survived before it, up to 10% each, added across the party. Omens multiply the result
- [ ] The top bar, run summary, run history, goal line and prices show Candles, with a tooltip that explains each adventurer's share. The top bar hides them until the guild has some or the Ossuary is open
- [ ] An upgrade can cost Trophies and Candles together, and a reset refunds both
- [ ] Saves from before this change load with none. Codex and log text. Tests for the bonus, its limit, rounding and a mixed price

## Notes
- The bonus reads `history.victories` on the adventurer's record, which already counts only victories they survived, so it needs no new saved state beyond the currency. Victories earned before this item count.
- `src/meta/currencies.ts` lists the currencies. `CURRENCY_KEY` in `src/content/upgrades.ts`, `src/meta/runResult.ts`, `goal.ts` and `respec.ts` also name them.
- Built in one PR with ETH-483, which is the first thing to spend it.

## Log
- 2027-01-01: Created from Nate's answers on the ETH-482 design page. Wave 3, Claude lane, in one PR with ETH-483. Claude chose the name.
