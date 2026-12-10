---
id: ETH-245
title: Party stash, a deeper shared-inventory node
type: feature
status: idea
priority: P2
milestone: M5.1
epic: town-meta
size: M
depends_on: [ETH-216]
created: 2026-12-09
updated: 2026-12-09
---

## Summary
A deeper town node after ETH-216's hand-over: one shared party stash with a pooled carry limit, from which any adventurer can equip or use.

## Why
Nate (2026-12-09, ETH-216 spec) chose hand-over first and a stash later ("A now, B later"). ETH-216 builds the floor-change swap and the adjacent hand-over; this item is shape B.

## Acceptance criteria
- [ ] Spec: the stash model (pooled carry limit, who may take what, cap per floor if any), its building, tier and numeric pair (`CLAUDE.md` §4).
- [ ] Locked, nothing changes; T0 with the node unowned matches main.
- [ ] Secrecy for unidentified items, kit marks kept, log, Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map.

## Log
- 2026-12-09: Created as shape B from ETH-216's spec, on Nate's answer.
- 2026-12-09: Moved to M5.1 (P2), Nate.
