---
id: ETH-462
title: Expand bounty board and found bounty objective types
type: feature
status: done
priority: P2
milestone: M6.2
epic: quests
size: M
depends_on: [ETH-029, ETH-030, ETH-114]
created: 2026-12-28
updated: 2026-12-31
---

## Summary
Widen the objective variety for board bounties (ETH-029) and dungeon-found bounties (ETH-030) beyond the initial five shapes (monster kills, drinking from fountains, spotting traps, reaching a floor depth, and crossing a stratum or route type).

## Why
Raised during the M6 milestone review (ETH-428, 2026-12-28). Although M6 ships 54 bounties across `bountyDefs.ts` (24 board) and `foundBounties.ts` (30 found), most feel like variations on the same five tasks. Adding combat-style, exploration, and risk-flavored objectives makes the rotating 3-slot bounty board stay interesting across longer play.

## Acceptance criteria
- [x] Add at least 3 new bounty objective shapes (candidates: slay elites or a stratum mini-boss, clear a Reach, disarm traps, finish with an Omen or mid-run curse active, or finish without a party death)
- [x] New board bounties preserve Codex-met gating (`metBounty`) and Omen refusal checks (`bountyRefusal`)
- [x] Objective descriptions, progress pills, Run Summary, and Run History never leak hidden dungeon depth or unrevealed floors
- [x] Deterministic board rotation (`bountyBoard`) and Rematch parity remain intact

## Notes
- Scope which new objective shapes fit `M6.2` vs. waiting for `M7` (Lineage) or `M8` (Deities/Conducts) during spec approval.
- Consider pairing with `ETH-437` (*Rats in the stores* supply) if touching Old Delve kill bounties.

## Approved spec

**High-level breakdown**

- Give both dungeons three new board jobs covering combat, exploration and risk. Add two requests to each dungeon's found pool. That adds six board notices and four found requests.
- Keep the three board slots, party behavior, dungeon generation and victory rules unchanged. Pay once when the party completes a job.
- Check elite kills and found-job completions before shipping. Reserve survival for M7 and run-long restrictions for M8.

### What players would see

Rewards below are fixed base amounts in Old Delve / Underfold order.

| Board notice | What counts | Board reward | Found version |
|---|---|---|---|
| Defeat a stratum mini-boss | One party kill of any stratum's mini-boss. Guards, ordinary elites, contract bosses, Trial Hall champions and kills by Grove keepers give no credit. | 15 / 50 Trophies | None |
| Collect gold on three different floors | A party gold pickup on each of three distinct floors. Any pile size counts. Revisiting a counted floor gives no extra credit. | 25 / 100 Renown | The last letter asks for gold on two different floors after acceptance. |
| Defeat a non-boss elite | One party kill of a monster with an elite template. Exclude bosses, ordinary foes and Omen-only modifiers. | 15 / 50 Trophies | The leaning shrine asks for one such kill after acceptance. |

The letter pays 15 / 75 Renown and the shrine pays 10 / 35 Trophies. The current Underfold amount in `foundBounties.ts` is 75, although §6 says 50. Align the text with the live payout during the build. Found jobs use no board slot. Only events after acceptance count, even within the same turn. The giver's own floor can count for gold. A board job and a found job may both advance on one action.

### Decisions for approval

1. **Which objectives belong in M6.2?** Recommend the three above. A mini-boss has a defined role across routes, gold rewards exploring multiple floors, and elite hunting rewards taking on tougher opponents. Alternatives include disarming a trap (missed the Old Delve gate), opening a guarded cache (at most one per run, with only a 50% roll before placement), or clearing a Reach (optional, with no agreed definition of clear). Keep caches and Reaches out until supply and completion rules are settled. Leave the existing rat posting and ETH-437 separate because its target and count are untouched.
2. **When should run-end jobs arrive?** Recommend deciding who must survive with M7 Lineage, including recruits, temporary allies and retreat. Put finishing under an Omen or mid-run curse in M8 with conducts, when exemptions and settlement order can be designed together. Alternatives are to add run-end checks now or defer both to M8. Waiting avoids a second payment path in M6.2 and gives survival a home alongside roster rules.
3. **Which givers and targets?** Recommend the table above. Keep the captive kill-only and the other givers' existing 60% kill roll when both pools are available. A late giver needn't promise another boss. Alternatives are a board-only elite job with just the letter gaining a request, or the original shrine disarm job if its supply improves. Keep one request per giver, no repeats, no change to placement or frequency.
4. **How much opportunity is enough?** Recommend measuring 20 normal seeds per dungeon with traps enabled, recording opportunities, actual completions, retreats and wipes separately. For found jobs, also test controlled acceptance at eligible early and late windows on those seeds without forcing resources or movement. Require at least half of 20 board runs and half of at least 10 controlled takes per job per dungeon to succeed. Alternatives are to accept rare postings with a warning, or guarantee targets by changing generation. If a job misses or there are too few takes, bring the figures and alternatives back for approval before shipping. Do not change AI, placement or the three-shape minimum to make it pass.
5. **What unlocks a notice?** Recommend applying `metBounty` to the relevant Codex entries. Require a seen or killed mini-boss from that dungeon's possible strata, a seen gold pile (`item.gold`), or a seen elite template respectively. This keeps discoveries meaningful without naming an unseen foe. Alternatives are immediate generic notices or named mini-boss postings gated individually. Count both hunts against the existing one-kill limit. Keep one route maximum and all existing subject checks.
6. **How much should they pay?** Recommend the existing kill and trap board rates and found kill and non-kill rates above. A premium for elite kills or bosses could compensate for rarity but would increase earnings before supply is known. A single flat Renown rate would lose the combat reward distinction. Keep the Omen multiplier and wipe loss, exclude the Guild contract bonus and never scale by hidden depth.

### Implementation boundaries and edge cases

- Use the shared count tracker. Match party-attributed `killed` against stratum `miniBoss.monster` identities, since the boss flag also covers contract foes. Reuse `goldPickedUp` with `distinct: 'floor'` and classify non-boss elite kills from actual victim templates. Extend bounty validation, classification, event matching and wording as needed. Never direct the AI toward hidden targets or add a detour. No job ends a run, delays leaving or contributes to victory.
- Handle each new found event explicitly in `bountyGivers.ts` so it cannot inherit the deeper-floor fallback. Exclude disabled features, apply `bountyRefusal` for any blocking Omen, and retain Dry Wells refusals for fountains. Use public configuration and minimum dungeon bounds only. Never inspect future drops, trap positions or rolled depth to choose an offer.
- Preserve the seeded board and giver streams. New pools may change a draw across versions. Identical inputs within the build must reproduce it after reload. Rematch carries valid board picks even after rotation and regenerates found requests. Already assigned givers, active counters, paid jobs and history survive loading. No new stored fields expected. Audit serialized specs and bump and migrate each affected slice if its stored shape changes, including optional fields.
- Show count and goal on Prepare, in the Codex, progress pills, log, Run Summary and Run History where applicable. No floor IDs, future floor numbers, rolled depth, unseen subjects or unused giver contents. Found entries unlock on acceptance. Update game, visual and difficulty docs with the build.

### Verification after approval

- Cover positive and negative credit, repeat floors, same-turn cutoff, distinct givers, single payment, wipe and Omen math, victory independence, supply and disabled systems. Test discovery, refusal, three-slot limits, rotation, reload, Rematch, old saves and mid-job round trips.
- Compare views across hidden depths and swap secret giver contents before use. Check AI decisions, events, snapshots, Codex and history for leaks. Verify all affected screens in a browser with a clean console.
- Run `npm run check` once on the implementation commit. Compare T0 in both dungeons with no board picks and `--no-bounty-encounters`, then measure enabled play as above. Cap each run at 20 seeds. Peer review is High for rewards on the wave PR.

### Optional theme

A survivor's letter could name the returning adventurers in M7. Keep that story outside this build.

## Log
- 2026-12-28: Filed during the M6 milestone review (ETH-428) for M6.2 at Nate's request.
- 2026-12-30: Planned for M6.2, wave 1, Codex's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Codex claimed ETH-462 on eth-462 in .claude/worktrees/eth-462, M6.2 wave 1 (m62-wave-1, Codex items ETH-469 and ETH-462). Spec only until approval.
- 2026-12-30: Proposed three jobs and two found variants for approval. Implementation and verification wait for the decision.
- 2026-12-30: Opened draft [#504](https://github.com/nk3668/ethuathia/pull/504) into m62-wave-1. Scope and evidence checked at 59feccd7. Only ticket and index changed, git diff --check clean, no comments or findings. High for rewards. Hold for spec approval, then build and verify in this PR.
- 2026-12-30: Nate approved all six recommendations in draft #504 at ad4c3336. Measure supply first, and return any missed threshold or insufficient sample for a decision before shipping.
- 2026-12-30: Supply probe at 98ebfd99, seeds 1–20 per dungeon, traps on, no forced drops or moves. Old Delve fresh solo / Underfold progressed party of three met the mini-boss goal 15/20 and 19/20, gold on three floors 19/20 and 16/20, disarm 7/20 and 12/20. Both saw bosses in 20 and found traps in 19. Outcomes were 3 victories, 17 wipes / 20 wipes, no retreats. Old Delve missed the 10/20 disarm minimum.
- 2026-12-30: After the first existing giver, gold on two floors and disarm each occurred in 4/8 and 5/10 runs. A previously sighted elite died to the party in 7/8 and 10/10. At the first eligible early floor the corresponding counts were 20, 7, 20 of 20 and 19, 12, 20 of 20. At the Underfold late window they were 4, 1, 5 of 5. These are estimates from ordered events, not controlled takes of new jobs. The found gate remains open. Commands and evidence in %TEMP%/eth462-m62/{commands.txt,supply.ts,analyze.py,delve.jsonl,underfold.jsonl}. Await a decision on replacing the disarm job before implementation.
- 2026-12-30: Nate approved replacing disarm with one party kill of a non-boss elite on both boards and at the shrine. Keep existing kill rates, the one-kill board limit and the supply gate. Updated the spec above.
- 2026-12-31: [#504](https://github.com/nk3668/ethuathia/pull/504) into m62-wave-1. Scope and evidence checked on 06f7a534, no outstanding findings or review comments. Integrated 0d774af7, resolving only the index. Verified the code, tests and docs delta matches the tested patch. High for rewards and test expectations, peer review on the wave PR.
- 2026-12-31: Done in #504. Production cab36b80, corrected test assertions and checked 06f7a534. First check stopped at test lint. Corrected check passed typecheck, lint and all 6,810 tests in 498 files. T0 against cdba23ca without encounters or board picks matched all 20 hashes per dungeon. Edge verified the six board notices, found Codex gating, status pill and fixture summary/history with no console errors. No stored shape changes. Logs in %TEMP%/eth462-m62, including check-06f7a534.log, browser.log, t0-old-delve.log, t0-underfold.log and supply-results.log. Extended runs remain on hold.
- 2026-12-31: Enabled supply passed. Old Delve fresh solo / Underfold progressed three-member party, seeds 1–20. Both board hunts instrumented together only for measurement, mini-boss 15/20 and 19/20, elite 20/20 each, separate three-floor gold pickup counts 19/20 and 16/20. Controlled found requests used actual tracked completion. Letter gold early + late 15/15 + 4/5 and 14/15 + 2/2, shrine elite 15/15 + 5/5 and 15/15 + 2/2. Three Underfold late assignments did not reach acceptance. Old Delve 3 victories and 17 wipes, Underfold 20 wipes, no retreats. High peer review follows on the wave PR.
- 2026-12-31: [Wave review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8270323478) approved ETH-462 at fc1b2e07 with no findings. For the balance pass, check the value of the elite hunt given 20/20 completions in each supply sample. Approved rewards remain 15 / 50 Trophies.
