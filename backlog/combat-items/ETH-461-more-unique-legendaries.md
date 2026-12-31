---
id: ETH-461
title: More unique-effect legendaries for the Old Delve and Underfold
type: feature
status: ready
priority: P2
milestone: M6.2
epic: combat-items
size: M
depends_on: [ETH-351]
created: 2026-12-28
updated: 2026-12-30
---

## Summary
Expand the unique-effect legendary pool beyond the initial six Underfold artifacts shipped in ETH-351: add 2–3 unique-effect legendaries to the Old Delve (currently 0) and 4–6 more to the Underfold covering caster, healer, debuff, and trap-synergy niches.

## Why
Raised during the M6 milestone review (ETH-428, 2026-12-28). Right now all six unique-effect legendaries (`Clinkerplate`, `Tidewright’s Crown`, `Hushcord`, `Cinderfork`, `Muster-Board`, `The Short Straw`) drop only in the Underfold, leaving Old Delve players without a taste of unique effects during early/mid progression. In 20-seed Underfold baseline runs, early/mid drops also concentrated heavily on `Clinkerplate` and `Cinderfork` (508 combined fires vs. 1 `Hushcord` save and 0 from the others).

## Acceptance criteria
- [ ] 2–3 unique-effect legendaries drop in the Old Delve using the existing `legendary` field and exclusive pool rules
- [ ] 4–6 additional unique-effect legendaries expand the Underfold pool across caster, healer, debuff, and trap-synergy roles
- [ ] Unidentified items give nothing away (`isItemIdentified` secrecy across tooltip, name, snapshot, trace, and Codex)
- [ ] AI gear weighing counts each effect via `gearPoints` without equip/unequip oscillation
- [ ] `RunConfig.legendaries` off (`--no-legendaries`) disables the new legendaries cleanly

## Notes
- Follow the `ETH-351` pattern: register new `only: true` legendaries last in `src/content/exclusiveArtifacts.ts` so existing exclusive rolls stay stable.
- Revisit `bestiary`/artifact count tests and Codex copy during spec approval.

## Log
- 2026-12-28: Filed during the M6 milestone review (ETH-428) for M6.2 at Nate's request.
- 2026-12-30: Planned for M6.2, wave 1, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
