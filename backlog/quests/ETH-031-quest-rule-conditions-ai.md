---
id: ETH-031
title: How strongly the party chases contract and bounty targets
type: feature
status: done
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-024, ETH-029, ETH-114]
created: 2026-11-17
updated: 2026-12-26
---

## Summary
Makes the baseline AI weigh contract and bounty targets when it picks a goal, and lets the player change that with a named tactics option.

## Why
Lets the player decide how much the party chases bounties versus the contract. See `CLAUDE.md` §5.2 and §6 (Quests).

## Acceptance criteria
- [x] The *Bounty hunter* habit sets how far the party goes out of its way for bounties, with Codex and tooltip text; it is valid with every other option and the Library’s *Bounty Ledgers* node unlocks it
- [x] Without the habit, the party makes only the short detours in the spec’s table, and contract targets still come first
- [x] A route bounty picks the fork when the route preference is “by stance”, in the spec’s order, and never on unread signs
- [x] The trace says when a goal was chosen because of a contract or bounty
- [x] Sim tests with a hand-built map cover the baseline, the habit, each limit and hidden targets
- [x] A run without a bounty is unchanged, and a save made mid-run on `main` loads

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** short detours for the bounty the party took, forks that follow a route bounty, and the *Bounty hunter* habit.
- **Player sees:** a new habit, the Library node that sells it, and log and trace text that names the bounty or contract behind a move.
- **Out of scope:** bounties found in the dungeon (ETH-030), payouts (ETH-141), any change to how contracts are chased.

**Behavior**

| Bounty | Every party (baseline) | With Bounty hunter |
|---|---|---|
| Kill | As now: strikes a sleeping target within 12 tiles | Walks up to 30 steps to a seen target, asleep, or awake and in sight |
| Fountains | Drinks from a new one within 8 steps when calm | The same, within 30 steps |
| Route | Picks the fork's matching side if the preference is "by stance" | Same |
| Traps, reach a floor | No detour: there is nothing known to walk to | Same, and the tooltip says so |

- **Fork order:** your direct order, then slay contract, then a route preference you set, then route bounty, then stance. Unread signs still mean the usual side.
- **Limits:** no bounty detour while fleeing, hurt (below 50% HP), overloaded, heading home, rallying, past the floor's turn limit, or with a more urgent errand. With an enemy in sight, the only one allowed is Bounty hunter walking up to an awake target.
- **Never:** a bounty doesn't delay turning for home, doesn't hold the party on a floor, and doesn't make the Delve stance wait.
- **Known information only:** nothing reads a monster, fountain or sign the party hasn't seen. Fountains already counted, or last tasted harmful, are skipped.
- **Contracts:** no behavior change. A test pins that a contract target beats a bounty target.
- **Cost to accept:** drinking for a bounty uses up a draught and can roll a bad one.

**Unlock**
Library Tier I node **Bounty Ledgers** (working name): row 2, column 3 (free), 450 Renown, no prerequisite. It grants `tactic.bounty_hunter`. The habit is not exclusive with any other.

**Implementation**
- New `src/sim/quests/bountyRules.ts`: `cond.bounty_target` and `act.seek_bounty { maxDetour }`. Reuse:
  - `resolveUse(ctx, params, within)` in `floors/encounterRules.ts` for fountains; `within` drops those the objective has counted
  - `isQuestTarget` and `knownSleepers` in `combat/sleepRules.ts` for kills, narrowed to bounty owners
  - `habitYields`, `errandFirst` in `combat/habitRules.ts` for the limits; `followMap`, `buildGoalMap` for walking
- `src/sim/ai/engine.ts`: add `BOUNTY_BASELINE`, evaluated after the loot rules and before regrouping. **Index it after `UNDERFOOT_BASELINE`**, so no existing rule index moves and old saves load.
- `src/sim/floors/routeChoice.ts` (`wantedRoute`): add the bounty step with the reason "Bounty: <name>". Add a `bountyBranch` helper beside `contractBranch`, matching `stratum` or `routeType`.
- `src/content/tacticsHabits.ts` (the habit), `src/content/town/library.ts` (the node).
- Trace text names the contract or bounty in `act.seek_bounty`, `act.ambush` and `act.recover_contract_item`.
- No `STATE_VERSION` bump expected. If one proves necessary, the builder stops and asks.

**Tests**
Hand-built maps with a fixed seed:
- each table row, just inside and just outside 8 and 30 steps
- a counted fountain is skipped; contract beats bounty; each limit holds
- fork order, one case per step, including unread signs
- an unseen target changes nothing; a save made mid-run on `main` loads

**Settled during the build**
- Adventurers whose picks keep them back (a range option, or a role that hangs back or scouts) don’t walk up to a target while an awake enemy that can hurt them is about. *Avoids combat* walks to no monster at all. Fountains are unaffected.
- “An enemy in sight” means an awake one that can hurt the party, or one seen in the last 5 turns.
- The habit also yields to a ready spell or shot, and to the bar on opened bonus sections.
- The Sealed Index asks 45% of the Library’s Tier I instead of half, so it is still offered after 5 nodes (Nate).

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M3 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 4, beside ETH-053 (Nate approved the wave plan).
- 2026-12-25: Rewritten for tactics and retitled: the rules editor this item assumed was replaced by named options in M3 (`CLAUDE.md` §5.2). `contract complete` already exists as an internal condition.
- 2026-12-26: Nate approved the spec. The option is a habit (not a party setting or part of a stance), a Library Tier I node unlocks it, and a route bounty picks the fork only when the route preference is “by stance”.
- 2026-12-26: Started in M6 wave 4 on branch `eth-031`, worktree `.claude/worktrees/eth-031`, into `m6-wave-4`.
- 2026-12-26: Built (733f4a6e). Agent review and recheck: the habit overrode healing, range picks, *Avoids combat* and closed-off sections; fixed in 829dbc9d and 77ec5218. Contract names in the trace came in 83fa4971. Full suite 6231 of 6231; T0 and smoke figures in the PR.
- 2026-12-26: For balance: a fountain bounty makes Underfold parties drink more and reach the fork less often (14 runs of 20, was 17).
- 2026-12-26: Done, PR #432 into `m6-wave-4`. The browser check and the peer review happen on the wave PR.
- 2026-12-26: Codex review of #433 (`dc1e64b4`): a sleeper only a bounty wants skipped the bounty limits, and the trace could name another contract item than the one walked to. Fixed in 00f27861 and 8e19e1ab; full suite 6257 of 6257, T0 the same. Awaiting the re-review.
- 2026-12-26: Merged `main` (#434) into the wave: full suite 6257 of 6257. Nate waived the re-review of the Codex fixes and approved the merge of #433.
