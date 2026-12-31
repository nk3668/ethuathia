---
id: ETH-463
title: Tempting cursed items and artifacts with trade-off effects
type: feature
status: ready
priority: P3
milestone: M6.2
epic: combat-items
size: M
depends_on: [ETH-044, ETH-105, ETH-351]
created: 2026-12-28
updated: 2026-12-30
---

## Summary
Introduce cursed items and artifacts that pair a strong upside with a meaningful drawback (for example: high damage with self-bleed, bonus stealth/loot with noisier footsteps, strong stats with reduced healing or a speed tax) instead of only the generic `−1` enhancement, slot-locked tax.

## Why
Raised during the M6 milestone review (ETH-428, 2026-12-28). Run-wide mid-run curses (`ETH-105`) provide compelling risk/reward trade-offs, but cursed *items* (`src/content/enchantments.ts`) are still strictly one-note penalties that players always uncurse or discard. Tempting cursed gear makes deciding whether to keep or cleanse a cursed piece an authentic risk choice (`CLAUDE.md` §1).

## Acceptance criteria
- [ ] Add a curated set of cursed items/artifacts with distinct upside + drawback bundles and Codex/tooltip descriptions
- [ ] Label only `blessing === 'cursed'` gear as cursed, keeping unidentified pieces completely secret until identified
- [ ] AI auto-equip and uncurse heuristics handle trade-off curses sensibly without oscillating or blindly locking fragile members into lethal drawbacks
- [ ] Respect existing `uncurse` mechanics and note any interaction with future purification shrines (`ETH-459`)

## Notes
- **Uncursing (Nate, 2026-12-30):** it weakens both sides. The drawback goes and the upside shrinks, so keeping the curse stays tempting. The spec sets by how much.
- Complements `ETH-459` (M8 purification shrine) and `ETH-460` (M7 curse-marked epitaphs).

## Log
- 2026-12-28: Filed during the M6 milestone review (ETH-428) for M6.2 at Nate's request.
- 2026-12-30: Planned for M6.2, wave 2, Codex's lane, after ETH-461 because both affect how the AI weighs gear (Nate). Its spec needs Nate's approval before it is built. Nate decided that uncursing weakens both sides: the drawback goes and the upside shrinks.
