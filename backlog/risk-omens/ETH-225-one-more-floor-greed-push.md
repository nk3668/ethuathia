---
id: ETH-225
title: "One more floor?" greed push after the contracts are done
type: feature
status: on hold
assignee: codex
priority: P3
milestone: later
epic: risk-omens
size: M
depends_on: [ETH-185, ETH-023, ETH-025, ETH-026, ETH-027, ETH-133, ETH-226]
created: 2026-12-07
updated: 2026-12-28
---

## Summary

**On hold (2026-12-27).** The approved spec and implementation are preserved in [draft #443](https://github.com/nk3668/ethuathia/pull/443). The original draft below predates those decisions.

Once every selected contract is complete, the player may let the party push deeper before walking out. Each extra floor adds to a growing bonus on the run's earnings, but the return trip gets longer and a wipe still loses 25%.

## Why
A run today has a natural end: finish the contracts, walk out. There is no moment where a watching player can say "we are doing well, go further". This is a risk the player opts into, which fits "Idle decisions matter" and "Risk is a choice" (`CLAUDE.md` §1): never forced, and paid for. Victory and the return trip are in `CLAUDE.md` §2 and §6; at-risk currency and the 25% wipe loss are in §3.

**Status: approved for M6 (Nate, 2026-12-25). The details below are a draft until the spec is approved.**

## Draft spec
- **When it is offered:** only after every selected contract is complete (§6). Before that the party is still working toward victory and there is nothing to push past.
- **Who decides:** the player, never the AI. This follows "Retreat is the player's call": no adventurer's AI chooses to push or to retreat. Two ways to ask, to be picked in review:
  - a mid-run prompt (a button on the HUD, offered once the last contract completes) that starts the push, or
  - a Prepare-screen preference ("push up to N extra floors after the contracts"), applied automatically when the last contract completes, and cancelable mid-run (cancelling sends the party home).
- **The bonus:** each extra floor reached adds a step to a growing bonus, as a multiplier on the run's at-risk earnings, or as a flat Renown bonus that grows per floor. It goes through the same reward-multiplier pipeline as Omens (ETH-185), since all opt-in risk goes through one multiplier (§6). It never pays its own separate risk bonus outside that pipeline.
- **The cost:** the return trip is longer (more floors to climb through, with the deep surge of ETH-136), and a wipe still loses 25% of the at-risk total (§3), which now includes the push bonus.
- **Stances:** while pushing, the party's stance still applies. *Delve* and *Reckless* push on naturally; *Cautious* and *Plunder* behave as they do on any floor. *Fall back* ends the push and walks out. Stances change only when the player selects them (§5.2).
- **Log and summary:** a log line when the push starts and for each extra floor, and a run-summary line showing the push bonus.
- **Codex and tooltip:** the push control and bonus have a tooltip showing the current step, the next step and the risk.

## Acceptance criteria
- [ ] The push is offered only once every contract is complete, and only the player can start or end it
- [ ] The AI never starts, extends or cancels the push on its own
- [ ] Each extra floor raises the bonus; the bonus is applied through the one reward-multiplier pipeline
- [ ] A wipe during the push loses 25% of the at-risk total, including the bonus
- [ ] The run summary shows the extra floors and the bonus as their own line
- [ ] The command enters the sim as a seeded-replay-safe command (determinism test extended)
- [ ] Tooltip, Codex text and log lines for the new mechanic

## Open questions
- Does it stack with Omens (multiply), or add to the Omen multiplier? Stacking multiplicatively could run away.
- Is there a cap on extra floors or on the bonus?
- How does it interact with the hidden variable dungeon depth (ETH-133)? The player may not know how many floors exist, and "extra" floors may not exist on a shallow dungeon.
- Multiplier on at-risk earnings, or a flat Renown bonus? A flat bonus is easier to read; a multiplier scales with the run.
- Prompt or Prepare preference (or both)?
- Should extra floors count as contract depth for ETH-141 (reward scaling by depth)?

## Notes
- Recommended for the spec: the push bonus adds to the Omen multiplier, with a cap. Ask through the decision prompt (ETH-226).
- The milestone is M6 (Quests and risk), the home of everything the player opts into on the Prepare screen. The epic is `risk-omens` because of the shared multiplier.
- Related: the return trip (ETH-025, ETH-136), at-risk currency (ETH-023), the Omen system (ETH-185).

## Log
- 2026-12-07: Filed at Nate's request from Claude's engagement suggestions after reviewing ETH-222/223.
- 2026-12-25: Nate approved the idea for M6. The open questions still need answers in the spec.
- 2026-12-25: M6 wave 7, beside ETH-310 (Nate approved the wave plan).
- 2026-12-26: Codex claimed ETH-225 for specifications in M6 wave 7 (ETH-225 and ETH-310), branch `eth-225` in `.claude/worktrees/eth-225` from and into `m6-wave-7`. Nate chose one independent review on the combined wave PR. Spec approval pending.
- 2026-12-26: Nate chose an extra-floor limit in Prepare and a prompt before every extra descent. No answer sends the party home. Freeze contract depth. Apply +10%, +20%, then +30% to each respective extra floor's earnings only. Further floors stay at +30%.
- 2026-12-27: Nate approved the spec, then requested a hold while reconsidering the feature. Extra floors use ordinary dungeon scaling. Keep the implementation out of the wave PR until Nate decides whether to proceed.
- 2026-12-27: Nate requested the explicit status "on hold" on both branches. The implementation stays on `eth-225`.
- 2026-12-28: Moved to `later` when Nate closed M6. Still on hold in draft PR #443.
