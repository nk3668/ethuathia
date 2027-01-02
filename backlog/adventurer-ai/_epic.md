---
epic: adventurer-ai
title: Decision engine and baseline AI
status: active
milestones: [M0, M1, M1.6, M3, M4, M5.5, M5.5.1, M5.6, M5.7, M6, M6.1, M6.2, later]
---

## Goal
Adventurers that explore, fight and survive competently with zero player rules, and explain every decision.

## Scope
**In:**
- Decision engine shared by adventurers and monsters
- Baseline rule set: explore, fight, flee, leave floor, inventory
- Stuck detection
- Decision trace events

**Out (later or elsewhere):**
- Player-editable rules and the editor (see `behavior-rules`)

## Design refs
- `CLAUDE.md` §5.3: Baseline behavior
- `docs/ARCHITECTURE.md` §4

## Items
- [x] [ETH-009 Decision engine with baseline exploration, trace and stuck detection](ETH-009-decision-engine-baseline-explore.md)
- [x] [ETH-017 Party members yield or swap places in narrow passages](ETH-017-party-yield-in-corridors.md)
- [x] [ETH-094 The AI avoids fountain draughts known to be harmful](ETH-094-fountain-avoid-harmful.md)
- [x] [ETH-148 Smarter fleeing: hysteresis, only from real threats, and no walking back into danger](ETH-148-flee-hysteresis.md)
- [x] [ETH-154 Smarter escape direction: flee toward allies, stairs or home instead of just away](ETH-154-smarter-escape-direction.md)
- [x] [ETH-189 Break the flee-and-return loop against a ranged foe](ETH-189-flee-return-oscillation.md)
- [ ] [ETH-213 Holding range yields to a ready ability, as hanging back does](ETH-213-hold-range-yields-to-casts.md)
- [ ] [ETH-214 Find why a three-Lorekeeper party still trips stuck detection on seed 12](ETH-214-lorekeeper-party-stuck-seed-12.md)
- [ ] [ETH-281 Make stanceBlock yield to Briarfolk corpses and ready class healing abilities](ETH-281-stance-block-yield-corpse-and-heals.md)
- [x] [ETH-319 Remembered items drop enchantments and affixes, so a full-pack adventurer loops on act.pick_up](ETH-319-remembered-items-drop-enchantments.md)
- [x] [ETH-320 Break the flee and rush loop against a faster ranged kiter](ETH-320-kiting-swarm-chase-loop.md)
- [x] [ETH-322 Make the per-floor turn limit work while combat rules keep firing](ETH-322-floor-overstay-safety-net.md)
- [x] [ETH-323 Stop adventurers stalling on act.leave_zone near a Thurifer's censer smoke](ETH-323-censer-leave-zone-stall.md)
- [ ] ~~[ETH-324 Diagnose and fix the Underfold seed 6 stall on Hollow Court floors 22 to 23](ETH-324-underfold-seed-6-court-stall.md)~~ dropped (2026-12-16: seed 6 wins on 026636c)
- [x] [ETH-328 Stop adventurers stalling on act.leave_zone near damaging zones such as Thornseed patches](ETH-328-damaging-zone-leave-stall.md)
- [x] [ETH-333 Keep each pursuer ignored until its own futile flight expires](ETH-333-overlapping-futile-flights.md)
- [x] [ETH-334 Preserve dropped AI goals when baseline rules change between saves](ETH-334-saved-baseline-rule-identity.md)
- [x] [ETH-335 Distinguish Scout zone waits from ordinary stair gathering](ETH-335-zone-wait-intent.md)
- [x] [ETH-336 Align Under fire and Rush the caster with damaging zone casters](ETH-336-zone-caster-response.md)
- [x] [ETH-337 Trace four-member pickup stalls on deep Underfold floors](ETH-337-underfold-party-pickup-stalls.md)
- [x] [ETH-349 Stop Charge and Finisher from overriding the floor exit indefinitely](ETH-349-pursuit-floor-budget.md)
- [x] [ETH-370 Go back for a hurt party member on the way home](ETH-370-escort-hurt-member-home.md)
- [x] [ETH-371 Credit Pyrecaster for the spells it casts](ETH-371-pyrecaster-cast-credit.md)
- [x] [ETH-373 Clear or tag the flee cycle's blocked tile when the floor changes](ETH-373-flee-cycle-stale-floor.md)
- [x] [ETH-374 Check whether two helpers can swap places forever while waiting for an ally](ETH-374-wait-for-ally-endless-swap.md)
- [x] [ETH-382 Find out why Delve and Cautious parties trigger stuck detection so often](ETH-382-delve-and-cautious-stuck-events.md)
- [x] [ETH-388 Stop a Delve party waiting at the stairs for a member who rests far away](ETH-388-delve-waits-for-far-rester.md)
- [x] [ETH-389 Stop Delve going back and forth between loot and the stairs](ETH-389-delve-loot-and-stairs-flip.md)
- [x] [ETH-407 Stop a lone survivor stepping between an item and the stairs forever](ETH-407-endless-pickup-and-stairs-loop.md)
- [ ] [ETH-408 Stop the hunt before the Trial Hall challenge chasing a foe that keeps backing away](ETH-408-trial-hall-hunt-chases-retreating-foe.md)
- [ ] [ETH-433 Keep the loot rule off dropped contract items on the way home, and fix "a Ember Reliquary"](ETH-433-loot-rule-and-contract-items.md)
- [ ] [ETH-435 Stop a Reaver's Berserker charge trading steps with Keep away](ETH-435-berserker-charge-and-keep-away.md)
- [x] [ETH-420 Stop a hurt adventurer switching between fleeing and rushing a caster](ETH-420-flee-and-rush-caster-loop.md)
- [x] [ETH-421 Stop Guard the front stepping back and forth behind an ally in a corridor](ETH-421-guard-the-front-corridor-loop.md)
- [x] [ETH-425 Keep fleeing other foes after giving up on a faster pursuer](ETH-425-futile-flight-keeps-other-threats.md)
- [x] [ETH-426 Let a Tank relieve a fleeing ally when a caster is in range](ETH-426-tank-swap-before-rush.md)
- [x] [ETH-436 Stop a fleeing adventurer switching between two threats](ETH-436-two-threat-flee-flip.md)
- [x] [ETH-442 Classify Husk nurse and hatch casters as casters in enemyKind](ETH-442-husk-nurse-caster-classification.md)
- [x] [ETH-443 Fix Guard the front detour pathing, live-LOS leak, and damaging-zone bounce](ETH-443-guard-front-detour-sight-and-zone-bounce.md)
- [x] [ETH-444 Stop kept flights freezing under caster fire and fix tautological ETH-420 test](ETH-444-kept-flight-caster-hold-freeze.md)
- [x] [ETH-445 Fix Hold the front corridor bounce with helpful zones, fire-vent swaps, and Feared allies](ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md)
- [x] [ETH-457 Align Guard the front mid-detour unseen-ally continuation with GUARD_HOLD_REACH](ETH-457-guard-front-detour-skirmisher-reach.md)
- [x] [ETH-466 Stop a Tank going back and forth between Guard the front and exploring](ETH-466-guard-front-explore-threat-flip.md)
- [x] [ETH-467 Stop a hurt Tank going back and forth to a zone when the foe ahead is a support](ETH-467-tank-zone-bounce-against-support.md)
- [x] [ETH-468 Stop a Tank bouncing between Guard the front and Explore short of a damaging zone beyond GUARD_HOLD_REACH](ETH-468-tank-fire-bounce-beyond-hold-reach.md)
- [x] [ETH-469 Stop two helpers swapping places forever on the way back to a stranded ally](ETH-469-escort-helpers-endless-swap.md)
- [ ] [ETH-470 Stop a walk squeezing past an ally onto a fire vent](ETH-470-squeeze-past-onto-hazard.md)
- [ ] [ETH-471 Let a Tank relieve a fleeing ally when the nearest foe is a caster or support](ETH-471-tank-relief-against-casters.md)
- [x] [ETH-472 Stop members rushing a caster and members retreating from swapping places](ETH-472-rush-and-retreat-swap-loop.md)
- [x] [ETH-473 Stop Delve going back and forth between a fountain and the stairs](ETH-473-fountain-and-stairs-flip.md)
- [ ] [ETH-476 Stop a Tank going back and forth between Guard the front and picking up an item](ETH-476-guard-front-pick-up-flip.md)
- [ ] [ETH-477 Stop adventurers going back and forth at the edge of a harmful zone](ETH-477-leave-zone-back-and-forth.md)
- [ ] [ETH-478 Check two untested cases where a Tank could still go back and forth](ETH-478-guard-front-untested-gaps.md)
- [ ] [ETH-480 Stop a wounded Delve member going back and forth between exploring and the stairs](ETH-480-delve-explore-stairs-flip-while-wounded.md)
- [ ] [ETH-481 Stop an escort standing still when two members need one at once](ETH-481-two-stranded-allies-stall-the-escort.md)
