---
id: ETH-405
title: Locked tier tooltips call the tier by its row number
type: bug
status: idea
priority: P3
milestone: later
epic: town-meta
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
In the Guild Hall, the tooltip titled "Tier II · Locked" says "Tier 4 and up open when…", and Tier III's says "Tier 7 and up". Those are row numbers. The player only ever sees Tier I, II and III.

## Why
Two numbers for one tier in the same tooltip reads as a mistake. The nodes' lock reasons repeat it.

## Acceptance criteria
- [ ] The divider's tooltip and the nodes' lock reasons name the tier as the divider does.
- [ ] Every building with a tier gate reads correctly, checked by a test over all gates.

## Notes
- The text comes from `describeGate` in `src/meta/upgrades.ts`. `tierBand` in `src/content` maps a row to its tier.
- Older than ETH-379, which left it alone.

## Log
- 2026-12-24: Filed by Claude. Seen in the ETH-379 build and in the browser check of M5.6 Wave 17.
