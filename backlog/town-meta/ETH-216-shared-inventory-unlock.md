---
id: ETH-216
title: Town unlock for a shared party inventory
type: feature
status: idea
priority: P2
milestone: M5.1
epic: town-meta
size: M
depends_on: [ETH-215]
created: 2026-12-04
updated: 2026-12-08
---

## Summary
A town upgrade that lets the party share its inventory during a run: items move between adventurers' packs, so whoever can use an item gets it. Without the unlock each adventurer keeps their own pack, as today.

## Why
Each adventurer now has their own pack and carry limit, and nothing can pass between them, even while possessed. A bow found by the Vanguard stays with the Vanguard, and an overloaded adventurer drops loot while an ally has room. Nate (2026-12-04) asked for shared inventory as an unlock, so it is a choice bought in town (`CLAUDE.md` §4) and not the default. As a capability node it shares its tier with a numeric option (§4, upgrade tree rules).

## Acceptance criteria
- [ ] **Spec decision, shape of sharing (Nate picks):**
  - **A. Hand-over.** An adventurer passes an item to an adjacent ally (an action that spends a turn); the AI does it for clear needs (an untrained item to a trained ally, a ranged weapon to a Back line pick, a heal to a hurt ally). Packs and carry limits stay separate.
  - **B. Party stash.** One shared pack with a pooled carry limit, which anyone can equip or use from.
  - **C. A then B.** Hand-over as the first node, a stash as a deeper one.
  - Recommendation: A first. It keeps carry weight per adventurer, needs no new pack model, and reads well in the log ("Mira passes the Shortbow to Bram").
- [ ] A town node (building and tier set in the spec; the Guild Hall or the Smithy), with cost, tooltip and Codex text. Locked, the feature doesn't exist in runs.
- [ ] The player can order a transfer from the party card (built on ETH-215's command path), and the baseline AI transfers on its own for clear needs. Each transfer logs a line, and the trace names the reason.
- [ ] Secrecy: transfers of unidentified items reveal nothing hidden (`docs/ARCHITECTURE.md` §11.6). Kit items (never sold, ETH-176) keep their mark when passed.
- [ ] Fixed-seed sim tests on a hand-built map. T0 with the node unowned: outcomes match main.

## Notes
- The *Treasure hunter* habit and overload drops (`CLAUDE.md` §5.3) should prefer handing loot to an ally with room before dropping it.
- Watch the interaction with ETH-211 (tradeoff gear) and ETH-035 (training): the AI should route gear to whoever is trained with it.

## Log
- 2026-12-04: Created on Nate's request.
- 2026-12-08: Moved to M5.1 (miscellaneous changes after M5), Nate in M5 planning.
