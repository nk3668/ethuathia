---
epic: quests
title: Quests: contracts and bounties
status: active
milestones: [M1, M1.5, M2, M5.6, M6, M6.2, M7, later]
---

## Goal
Every run has a clear goal. The player picks contracts (main quests) that define Victory and takes on bounties (side quests) for extra rewards.

## Scope
**In:**
- Contract model, types and Victory check
- The return trip out of the dungeon
- Contract slots
- Bounty board and in-dungeon bounty encounters
- AI objective weighting and its tactics option

**Out (later or elsewhere):**
- Currency banking and wipe loss (see `town-meta`, ETH-023)
- Named uniques themselves (see `bestiary`)

## Design refs
- `CLAUDE.md` §2: Core loop (Prepare, Ending a run)
- `CLAUDE.md` §6: Quests

## Items
- [x] [ETH-024 Contract model and the Recover-relic contract; victory needs every contract plus the exit](ETH-024-contracts-recover-relic.md)
- [x] [ETH-025 Return trip: walk back up through explored floors, with light respawns](ETH-025-return-trip.md)
- [x] [ETH-026 Slay-named-foe contract](ETH-026-slay-named-foe-contract.md)
- [x] [ETH-027 Gather and Delve contracts](ETH-027-gather-delve-contracts.md)
- [x] [ETH-028 Contract slots as a Guild Hall upgrade](ETH-028-contract-slots-upgrade.md)
- [x] [ETH-029 Bounty board on the Prepare screen; bounty rewards are at risk](ETH-029-bounty-board.md)
- [x] [ETH-030 Bounty encounters inside the dungeon](ETH-030-bounty-encounters.md)
- [x] [ETH-031 How strongly the party chases contract and bounty targets](ETH-031-quest-rule-conditions-ai.md)
- [ ] [ETH-032 Rescue contract](ETH-032-rescue-contract.md)
- [x] [ETH-114 Objective engine: reusable objectives with progress, generalized from contracts](ETH-114-objective-engine.md)
- [x] [ETH-136 Return-trip deep surge: lower-floor threats and hunter patrols on ascent](ETH-136-return-trip-deep-surge.md)
- [x] [ETH-141 Fixed contract payouts, multi-contract bonuses and exploration Renown](ETH-141-scale-contract-rewards-by-depth.md)
- [x] [ETH-354 Stop the Underfold contract reward revealing the hidden depth, and correct the Renown text](ETH-354-deep-contract-reward-leaks-depth.md)
- [x] [ETH-431 Drop the relic and building-quest items when their bearer falls](ETH-431-contract-items-drop-on-death.md)
- [ ] [ETH-437 Make the board bounty *Rats in the stores* possible to finish](ETH-437-gloam-rat-bounty-supply.md)
- [x] [ETH-462 Expand bounty board and found bounty objective types](ETH-462-more-bounty-objective-types.md)
- [ ] [ETH-487 Two lineage bounties - bring everyone home alive, and visit a guild grave](ETH-487-nobody-dies-bounty.md)
