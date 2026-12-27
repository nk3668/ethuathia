---
id: ETH-225
title: "One more floor?" greed push after the contracts are done
type: feature
status: on hold
assignee: codex
priority: P3
milestone: M6
epic: risk-omens
size: M
depends_on: [ETH-185, ETH-023, ETH-025, ETH-026, ETH-027, ETH-133, ETH-226]
created: 2026-12-07
updated: 2026-12-27
---

## Summary

**On hold (2026-12-27).** This branch preserves the implementation separately from [Wave 7 #444](https://github.com/nk3668/ethuathia/pull/444).

Finish every selected contract, then choose whether to risk another floor before walking out.
Only the earnings from an approved extra floor get that floor's reward boost. The longer
walk home still puts the run's earnings at risk.

## Spec (approved by Nate, 2026-12-27)

### Decisions and scope (2026-12-26)

- Prepare sets a maximum **number of extra floors**. It authorizes no descent. ETH-226 asks
  before **each** extra descent, and only once all selected contracts are complete. An unanswered
  prompt sends the party home. Stop pushing at the chosen limit or the dungeon bottom.
- Add **10 percentage points** to eligible earnings on the first extra floor, **20** on the second,
  and **30** on the third and each one after it. Each rate applies only to its own floor's
  earnings, adds to the existing Omen multiplier, and leaves earlier earnings alone. Contract
  rewards, turn Renown and conversions are outside the push bonus. The normal 25% wipe loss
  still applies. Freeze contract completion depth for ETH-141.

### Prepare and descent

- Under **Where & how hard**, offer **Maximum extra floors**, a
  nonnegative whole number defaulting to **0 (Go straight home)**. Use the stored choice for
  Descend and Start next run (including auto-restart), and the previous config for Rematch.
  Show a positive limit in the Launch Bar with a tooltip explaining that each floor takes
  an answer. Accept counts above the floors that happen to exist. A short preset list is
  simpler to scan, but a whole-number field leaves the limit up to the player without
  implying a dungeon depth.
- At the point when the party would ordinarily turn home for completed contracts, ask
  **One more floor?** with **Descend one floor** and **Go home (default)**. No contracts,
  any unfinished contract, a limit of 0, a revealed bottom floor or an existing retreat
  means no offer. Ask on the current frontier using knowledge of the floor the party
  already reached. The first offer can send the party looking for stairs on that floor
  once accepted, so an early slay or gather finish can still push. Never inspect a future
  floor for UI eligibility or wording. Give the next bonus and the remaining **chosen
  allowance**, with no estimate of floors available, branch contents or future rewards.
- A yes authorizes one newly reached main dungeon floor. It uses the regular exploration,
  route, combat and stair-gathering rules. It stays valid for the party crossing that same
  stair link, counts once on first entry even with a split party, and cannot authorize a
  second link to deeper new ground. The ordinary stance determines when the party is ready
  to move on from an approved floor. At that point ask again, or head home at the limit or
  bottom. Give the final approved floor a normal visit so it can pay for the
  risk. Entering a Reach or reentering a visited floor
  consumes no extra-floor allowance. Count only newly reached depths beyond the deepest
  floor already reached when all contracts first became complete.
- Share the ETH-226 pause, countdown (10 seconds by default),
  keyboard and screen-reader behavior. With wait 0 or Max speed, the prompt makes no hold
  and the party takes the home default when play next resolves the decision, so the window
  to answer may be brief. “Until I decide” holds where ETH-226 normally holds. Prepare's
  positive limit enables this kind, with no second “Let tactics decide” switch because the
  fallback is always home. In headless play and time-away catch-up, any pending unanswered
  choice goes home when the sim advances. Timers stay outside the sim.
- Choosing **Go home**, timing out, manual **Retreat**, or switching to **Fall back** closes
  the choice and uses the existing return route, including the return surge. Combat, healing,
  regrouping, turn limits and other safety rules keep their normal priority. Check the
  authorization at the shared new-floor stair action, including possessed movement and AI
  fallbacks, so a route order or attempted manual descent cannot also act as consent. If
  the floor's safety fallback needs to move the party during a push with no authorized
  descent, send them home using the usual upward path. Allow answering this kind while possessed if its
  decision is open. Once the party has turned back, the push cannot reopen.
- If a contract becomes incomplete after the first offer, cancel the current
  authorization and head home with the usual recovery rules for dropped
  goods, relics and building-quest items. Recovery can restore victory eligibility while the
  party is heading out. Final outcomes and banking follow the existing rules. If a contract
  is lost before any push decision is offered, keep the ordinary contract behavior.

### Earnings and attribution

- Use the floor where the reward was earned, from first entry onto an
  approved main floor until its first outbound visit ends or the party turns home.
  Include that floor's incremental depth Renown, normal party kill Trophies,
  in-run Chart Fragments (including on-floor encounters and stratum arrivals), and a bounty
  whose final qualifying event occurs there. Attribute an encounter inside a
  Reach to its host floor. A straggler's kill uses the rate on the kill's floor if that
  floor is still on its first outbound visit. An ascent kill or a later revisit earns its
  ordinary pay. Extending the rate to return visits would reward repeat farming.
- An extra floor changes neither prior awards nor the next floor's base rates. Long
  stays or larger reward totals can change the amount earned, never the step rate.
  Contract awards (including relic Fragments), turn Renown, run-end awards, conversion
  Trophies, XP and named Lost Charts keep their existing calculations and settlement.
- The existing tracker pipeline currently aggregates base amounts by currency and then
  scales them in both live and end-of-step wipe projections. For a currency, apply
  `floor(base × existingMultiplier + Σ(eligibleFloorBase × floorRate))` with the same
  rounding convention as today, then add existing unmultiplied conversions. Use the same
  attribution and rounding in the live at-risk total, wipe projection and final result.
  Floor Renown is the difference between the existing depth total before and after
  that entry. Derive bounty attribution from the actual qualifying event (e.g. kill,
  arrival, route crossing, trap discovery or fountain), including a route event without
  an actor. Give an award without an attributable floor the ordinary rate.
- For example, with +25% Omens, four equal 100-Trophy awards on the four extra floors
  contribute 135, 145, 155 and 155. Each earlier 100-Trophy award still contributes 125.
  With no Omens, 1,000 earlier Renown and 100 on each of four extra floors yield 1,490
  Renown. A wipe banks 1,117 of that amount. Earlier earnings keep their original rate.
  Display the push contribution per currency as the difference between the two rounded
  earnings totals with and without the push. Keep fractional premiums in the aggregate
  until the usual currency rounding point. The Currency table's ordinary loss and
  banking rows include the push, with the push line labeled as included in gross earnings.
- Record each contract's actual completion depth at its first completion, using its
  completing event or the then-reached depth if there is no event floor. Carry the
  recorded depth through loss and recovery. Use it as the input for ETH-141, separate
  from the run's final deepest floor and the push's own starting depth. Preserve current
  contract payout rules. Leave pre-completion contract previews and older records with
  unknown depth spoiler-safe.

### Implementation and player feedback

- ETH-226's Log and Architecture note that its generic prompt is hidden and refused
  once the party is heading out. Add the new kind before the completed-contract
  `leaving` transition, then hand off to that same transition with its recovery
  semantics on home. Keep the actual contracts-complete predicate available to existing
  recovery, victory and surge rules. Share the existing prompt command, host pacing and
  store. Protect all descent paths with the same decision and reject stale answers.
- Use the existing reward tracker and settlement paths for floor-local contributions.
  Determine a contribution from ordered events or from their context at the point of
  earning, so another character's stair action or a loss in the same step cannot
  reattribute it. Preserve prior paid contributions after going home. Keep Omen
  achievement thresholds keyed to the ordinary Omen total.
- Log the player's answer, the home default when used, and each newly reached extra floor
  and its rate. Show **Extra floors** and **Extra-floor bonus** in the summary's Currency
  section (including history). The bonus is one gross attribution line with the amounts by
  currency and the reached floor rates in its tooltip. Explain the risk, rates and default
  in Codex and Prepare tooltips. Update Game Design, Visual Design, Difficulty Philosophy
  and the affected Architecture entries with implementation.
- Add a versioned Prepare choice and a run-state migration for the limit, authorization,
  reached floors, frozen contract depths and award attribution, as required by their saved
  shapes. Legacy runs continue with the feature off and no invented completion depths.
  Bump and migrate the Prepare and Run History slices for stored shape changes, including
  optional fields. Preserve the gross bonus breakdown for history, using an absent line
  for older summaries. Rematch preserves the limit, with fresh prompt decisions.

## Acceptance criteria and verification

- [ ] Prepare defaults to 0, validates and remembers the count, and uses the launched
  setting on Rematch. No contracts, an unfinished contract or cap 0 gives ordinary run flow.
- [ ] Test a mid-depth all-contract completion and a bottom completion. Each eligible new
  descent requires a current explicit yes. Verify declines, unanswered prompts, cap and
  bottom termination, no stale answers, forks, possessed stairs, and split-party crossings.
  The public prompt, log, refusal and snapshot expose only known floor information and
  the chosen allowance on different hidden depth rolls.
- [ ] Test interruption by Retreat, Fall back, floor safety and loss of a carried contract
  item. Recovery, surge, final outcome and first completion depth follow the spec on the
  return. Add save/resume cases before answering, after answering and after an award.
- [ ] Exercise four extra floors with Omens off and on. Check +10/+20/+30/+30, per-currency
  rounding, concurrent events on different floors, arrival and bounty credit, exclusions,
  ascent and revisits. The Grove's 5-Fragment party claim on extra floor two earns
  +1 Fragment from the push with Omens off. A keeper's kill awards no party Trophies
  and no kill-bounty progress (ETH-310).
  Confirm the live total, wipe projection (including an award on the last step), banked
  totals and Run History agree. Verify the current summary and history show the same
  gross push line, with the ordinary rounded 25% wipe loss applied once.
- [ ] Replay the same seed and answers deterministically. Check unanswered/default and cap-0
  paths, and old saves and histories before and after migration. Browser-check
  normal wait, timeout, 0, Max and “Until I decide,” keyboard use and announcements,
  with Retreat and speed changes during a wait.

### Implementation checks

After approval and implementation, run `npm run check`, the 20-seed opt-out
identity check (allow only new version and completion-record metadata), and a short
opt-in smoke within the 20-seed limit. M6 wave 7 pairs ETH-225 with ETH-310.
Verify the Grove interaction on the combined branch. The combined PR gets one High
independent review covering rewards, run flow and save changes. Extended runs remain on hold.

## Log
- 2026-12-07: Filed at Nate's request from Claude's engagement suggestions after reviewing ETH-222/223.
- 2026-12-25: Nate approved the idea for M6. The open questions still need answers in the spec.
- 2026-12-25: M6 wave 7, beside ETH-310 (Nate approved the wave plan).
- 2026-12-26: Codex claimed ETH-225 for specifications in M6 wave 7 (ETH-225 and ETH-310), branch `eth-225` in `.claude/worktrees/eth-225` from and into `m6-wave-7`. Nate chose one independent review on the combined wave PR. Spec approval pending.
- 2026-12-26: Nate chose an extra-floor limit in Prepare and a prompt before every extra descent. No answer sends the party home. Freeze contract depth. Apply +10%, +20%, then +30% to each respective extra floor's earnings only. Further floors stay at +30%.
- 2026-12-26: Codex drafted the spec for approval with defaults, earnings attribution and return behavior. Implementation awaits Nate's approval.
- 2026-12-27: Nate approved the spec and all recommendations. Implementation started in the ETH-225 worktree.
- 2026-12-27: Self-review caught an approval that could survive an abandoned frontier. Leaving the offered floor with the entire living party now ends the push, and a closed decision cannot authorize a descent. The possessed-ascent regression confirms that turning home preserves possession and rejects the old approval after a revisit. Typecheck, lint and 111 targeted tests across seven files passed after the fix, including all 19 extra-floor simulation tests.
- 2026-12-27: Full `npm run check` passed with two Vitest workers on the corrected fixture (6,518 tests across 481 files). The preceding run's sole failure came from the interim fixture advancing once before the player answered. Browser checks and the seeded runs are handled in the wave verification.
- 2026-12-27: The v75 migration now preserves unknown first completion depths for carried contracts when the old run had already reached the goods or relic floor. Recovery still pays normally, and the migration marker stays out of results and Run History. Typecheck, lint and 52 targeted tests passed, including migration before and after loss and before reaching the goods. The full check for this follow-up is part of the combined wave gate.
- 2026-12-27: The Old Delve matched 20/20 hashes against 3f28c728 with the feature off after aligning version and completion-depth metadata. All 20 progressed Deep Sounding runs with monsters off and every push accepted won, with one to four extra floors and the expected rates. Edge and the real worker verified Prepare, two consecutive choices, the summary, timeout, zero wait, Max and retreat. Extended runs remain deferred.
- 2026-12-27: Self-review of [#443](https://github.com/nk3668/ethuathia/pull/443) at e9f3fb4 against 3f28c728. Checked the shared stair gate, prompt lifecycle, first-depth migration, bonus attribution, rounding, wipe settlement and history. No new item blockers, review threads or CI checks. Wave integration must preserve both migrations and both event hooks in step.ts. Independent review awaits the combined PR.
- 2026-12-27: Nate put ETH-225 on hold while reconsidering the feature. Keep the work on `eth-225` and out of Wave 7. Draft #443 remains unmerged.
