---
id: ETH-437
title: "Make the board bounty *Rats in the stores* possible to finish"
type: bug
status: idea
priority: P3
milestone: later
epic: quests
size: S
depends_on: []
created: 2026-12-26
updated: 2026-12-26
---

## Summary
`bounty.delve_gloam_rats` asks for 9 Gloam rats, but floors 2 and below held only 3 to 8 of them over 20 seeds.

## Why
A bounty that usually cannot be finished wastes a slot. Floor 1 was not counted in that measure, so the full supply is not known yet.

## Acceptance criteria
- [ ] The rats on every floor of the Old Delve, floor 1 included, are counted over 20 seeds.
- [ ] The count asked for, or the creature, is changed if most runs cannot supply it.
- [ ] The supply test of the found kill bounties (ETH-030) also covers the board's kill bounties, or the Log says why not.

## Notes
- The bounty is in `src/content/bountyDefs.ts`.
- Could be done together with ETH-141 (contract and bounty payouts).
- Peer review: Medium.

## Log
- 2026-12-26: Found while measuring creatures for ETH-030.
