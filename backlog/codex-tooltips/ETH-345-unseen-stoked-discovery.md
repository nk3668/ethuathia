---
id: ETH-345
title: Delay discovery of Stoked until the party sees the buff
type: bug
status: idea
priority: P2
milestone: M6.1
epic: codex-tooltips
size: M
depends_on: [ETH-139]
created: 2026-12-17
updated: 2026-12-21
---

## Summary
The Ash Kilns hide an unseen boss’s Stoked log line, but the same event can unlock Codex text naming Kilnmaster Orsolt and explaining his flues before the party sees him.

## Why
`src/sim/stats/statuses.ts:162–170` marks out-of-sight helpful effects with `visible: false`. `src/sim/stats/index.ts:506` still marks every known applied status seen. `src/content/statuses.ts:224–229` supplies the revealing text.

## Acceptance criteria
- [ ] Apply Stoked out of sight and verify that the live and banked Codex, search and log reveal no new boss information.
- [ ] Discover the active status on first sight even if the next refresh emits no event. An effect that expires unseen stays undiscovered.
- [ ] Preserve normal visible and party status discovery, quiet refreshes and existing discoveries across a save and reload. Extend the hidden-event guard.

## Notes
ETH-139 explicitly retained discovery because filtering hidden applications alone can lose it forever. Cover the first-sight path before changing the filter. Check similar helpful effects without introducing extra log spam.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#293](https://github.com/nk3668/ethuathia/pull/293).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
