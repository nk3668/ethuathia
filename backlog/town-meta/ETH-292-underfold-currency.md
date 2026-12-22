---
id: ETH-292
title: Plan Chart Fragments, the Cartographer's currency, and its later third-dungeon unlock
type: spike
status: in-progress
priority: P2
milestone: M5.6
epic: town-meta
size: S
depends_on: []
created: 2026-12-14
updated: 2026-12-22
---

## Summary
**Chart Fragments** are a new currency, spent at the Cartographer. They are earned in only two ways: by reaching the deep strata of the Underfold, and by claiming a bonus section (ETH-293) in either dungeon. Later, the Cartographer can use them to open a third dungeon. Settle the earning rules and the unlock path before ETH-300 and ETH-301 are specced.

## Why
The [Underfold design](../../docs/design/m55-deep.html) gives the party a much longer round trip. The Far Muster opens Guild Hall Tier III once. A repeatable reward gives players a reason to keep pushing deep, and a useful choice after a partial descent.

## Decisions (Nate, 2026-12-14)
- **Name:** Chart Fragments.
- **Sources:** only (a) going deep in the Underfold, and (b) claiming a bonus section in either dungeon. Shallow Underfold floors and ordinary Old Delve floors pay none.
- **Timing:** moved with the Cartographer and bonus sections from M5.5 to M5.6 (the M5.5 split).
- **Two kinds of reward (Nate, 2026-12-14):** Chart Fragments stay a plain currency, and alongside them there are **named pieces** (working name **Lost Charts**). Different Cartographer unlocks need one, the other, or both. Each named piece is awarded once ever, and only on a successful run.

### Proposal: Lost Charts (named pieces)
- **What:** unique, named finds such as *the Strongroom Survey* (opens Vault Plans), *the Rootwarden's Sketch* (Rootpaths), *the Founder's Bell Ledger* (Bellfoundry Plans), *the Last Page of the Survey* (Survey Ledger) and *the Champion's Writ* (Trial Writ). Each one belongs to exactly one Cartographer unlock.
- **What needs what:** each section's access chart needs its Lost Chart **plus** a Fragment price. Plain upgrades (ranked nodes, scouting in ETH-298, ETH-190's loot node, the later third-dungeon project) need only Fragments. So Fragments are the steady income, and Lost Charts decide *which* charts open, and in what order.
- **Where they come from (proposed):** each of the Underfold's seven stratum mini-bosses *can* carry one, so seven strata pair up with the seven section types, the easier sections from the shallower strata. They can't come from the sections themselves, since a section needs its chart first. Gemini's two section types take the last two strata.
- **A chance, not a guarantee (Nate, 2026-12-14):** killing the mini-boss rolls a tunable drop chance from the seeded loot stream. A failed roll pays nothing extra.
- **Never one the guild owns (Nate):** a Lost Chart already unlocked is never rolled again. That mini-boss simply has no Lost Chart to drop (a Fragment bonus in its place is optional, to decide in the spec).
- **At most 2 per run (Nate, a tunable cap, to raise as more charts arrive):** once the run has found 2, no further Lost Chart rolls happen that run.
- **Kept on a victory or a retreat (Nate):** finding one records it for this run (a run-level find, not a pack item, so it isn't lost with a fallen carrier). It's banked when the run ends in a victory or a retreat, and lost on a wipe, to be found again on a later run.
- **Readable:** the run summary lists Lost Charts found, banked or lost; the Cartographer shows locked charts with the Lost Chart they need and where it's rumored to be ("carried by a warden of the Salt Catacombs"); the Codex lists each one once found.

## Acceptance criteria
- [ ] Agree how players earn, bank and spend Chart Fragments, including retreat, wipe, Omens and repeat visits. Follow the currency rules in `CLAUDE.md` §3 (at-risk until the run ends, 25% lost on a wipe, Omen multiplier on what is earned in the run) unless Nate approves an exception.
- [ ] Set where "deep" starts in the Underfold (proposal below) and the payout per stratum and per section.
- [ ] Trace the unlocks from a fresh profile and an existing save. Players can reach the deep source before needing the currency, buy something useful when it debuts and keep earned dungeon access after a respec.
- [ ] Define the later unlock condition and distinguish a full relic return from winning a shorter building contract. Leave the third dungeon's content for a future milestone.
- [ ] Review ETH-300 and ETH-301 for rewards, the building quest and purchases. Check that the first purchase is reachable. Leave wider economy tuning and the third dungeon for later.
- [ ] Update `CLAUDE.md` §3 if any rule here differs from the row added on 2026-12-14.

## Notes
Proposal for Nate to review:

- Keep the first Old Delve victory as the Underfold unlock. Offer a Cartographer building quest to bring back a survey from the Underfold. Bring the quest and first purchases forward from [ETH-174](ETH-174-cartographer.md). Route forks and advanced exploration follow in M5.6 (ETH-297, ETH-298). Resolve ETH-230's planned unlock handoff without gating access behind the currency earned there.
- Give the Cartographer a branch of [access charts for bonus sections](../dungeon-gen/ETH-293-cartographer-bonus-sections.md). Each chart opens one type of sealed entrance.
- **Deep source (proposed):** award Chart Fragments on first arrival in each Underfold stratum from **stratum 4** (the Salt Catacombs, Danger 10 and up, past what the Old Delve asks) onward, once per stratum per run, paying more the deeper the stratum, plus a bonus for bringing the Underfold relic home. Retracing stairs earns nothing extra. This is the only source before the first chart is bought, so the first chart's price must be reachable from one or two deep pushes.
- **Section source:** every bonus section pays a guaranteed Fragment award when its reward is claimed, in either dungeon, once per section per run.
- Let players choose between revealing a nearby supply cache or part of the route to the next stairs on future descents (an ETH-298 candidate). Show only discovered terrain types and keep the rolled depth hidden. Check overlap with the Outrider's Lay of the Land.
- Later, a completed Underfold relic run and a Cartographer chart project could permanently open dungeon three. Count earlier progress so players can buy useful maps without delaying the unlock. Avoid selling a chart until its destination exists.

## Log
- 2026-12-14: Captured Nate's currency and later dungeon idea during the M5.5 review. Building, name, payouts and timing remain open.
- 2026-12-14: Nate added Cartographer upgrades for bonus sections already generated on dungeon floors. See ETH-293.
- 2026-12-14: Nate included currency and the first Cartographer tier in M5.5. Each claimed bonus section guarantees currency in addition to its own reward, including on return visits to the Old Delve. Names, payouts and prices remain open.
- 2026-12-14: Claude review with Nate: named Chart Fragments; sources limited to the deep Underfold and bonus sections; moved to M5.6 with the rest of the Cartographer work.
- 2026-12-14: Nate: do both, a general currency and named pieces, each needed for different unlocks; named pieces awarded once, only on successful runs. Claude proposed Lost Charts carried by the Underfold's stratum mini-bosses.
- 2026-12-14: Nate: Lost Charts are a chance drop, not guaranteed; never one already unlocked; kept on a retreat as well as a victory; at most 2 per run to start.
- 2026-12-22: Started in M5.6 Wave 10 (with ETH-116 and ETH-293) on `eth-292-chart-fragments`, from `m56-wave-10`; worktree `.claude/worktrees/eth-292`. Peer review: Low (design only). ETH-292 owns the payout and price numbers, and ETH-293's page quotes them. Nate: the page leaves two open slots for Gemini's section types.
