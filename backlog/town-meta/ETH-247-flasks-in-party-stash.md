---
id: ETH-247
title: Flasks in the party stash and throws from it
type: feature
status: idea
priority: P3
milestone: later
epic: town-meta
size: S
depends_on: [ETH-245, ETH-246]
created: 2026-12-10
updated: 2026-12-10
---

## Summary
Let thrown flasks go in the party stash (ETH-245), and let a throw order (ETH-246) take a flask straight from the stash on the adventurer's turn.

## Why
Nate chose this for ETH-246 (Q4, 2026-12-10), but the stash only holds gear and potions (`isHandable`), so a flask can never be in it. ETH-246 shipped pack-only; this item adds the stash side.

## Acceptance criteria
- [ ] Flasks (thrown items) may be put in the stash and taken out of it (`depositReason`, the stash invariant, `queueDeposit`).
- [ ] Decide, and say in the Log, whether ETH-216 hand-over and the AI's surplus and stash rules include flasks.
- [ ] A throw order can name a stash flask (`from: 'stash'`, a stash source on the `throw` action): taken in the same 100-energy action, refused without the stash node, dropped if the stash lost the item.
- [ ] Secrecy and tests as for ETH-246. T0: runs with the nodes owned and unowned compared against the base.

## Notes
ETH-246's Spec section "Party stash" holds the original design for the throw side.

## Log
- 2026-12-10: Created while building ETH-246, when the stash was found unable to hold flasks.
- 2026-12-10: Moved from M5.1 to later, so M5.1 could ship without it (Nate).
