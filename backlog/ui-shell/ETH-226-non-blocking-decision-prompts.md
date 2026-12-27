---
id: ETH-226
title: Non-blocking decision prompts at notable moments
type: feature
status: done
priority: P3
milestone: M6
epic: ui-shell
size: M
depends_on: [ETH-116, ETH-047]
created: 2026-12-07
updated: 2026-12-26
---

## Summary
At four kinds of moment (a route fork, an open Reach, a Reach's reward, a guarded cache) the game offers the watching player a choice and pauses briefly for it. If the player doesn't answer in time, the party's stance decides and the log says so.

## Why
"Idle decisions matter" (`CLAUDE.md` §1): a player who is watching should be able to steer at the big moments, and a player who is not should lose nothing but the chance to steer. Today the only mid-run interaction is swapping tactics (§2). Route forks and altars are in §6; time-away progress is in §5.5.

## Acceptance criteria
- [x] All four kinds ask at their moment, with the stance's choice marked and its reason shown
- [x] The run pauses for the set time on the exact step a prompt opens, then goes on with the stance's choice; 0, "Until I decide" and Max speed behave as specified
- [x] An answer overrides the stance, can be changed until the moment has passed, and never overrides the safety rules
- [x] An unanswered run plays the same as one with prompts off; the same answers replay the same run
- [x] The wait and the per-kind options persist
- [x] Prompts reveal nothing the party doesn't know
- [x] Usable by keyboard and screen reader
- [x] Tooltip, Codex text and log lines

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** a small prompt over the map with two choices, at four kinds of moment.
- **Player sees:** the run pauses, a countdown runs, and the stance's choice is marked with its reason. Answer and it resumes; ignore it and the stance decides.
- **Out of scope:** new encounters, "one more floor" (ETH-225), the black well (ETH-105), and any prompt that retreats the party.

**Nate’s decisions (2026-12-26):** all four kinds; the run pauses for a time the player sets, then the stance decides; default 10 seconds.

| Moment | Asked when | Choices |
|---|---|---|
| Route fork | The signs are read and a staircase down is known | The two strata |
| Entering a Reach | The party knows a gate the guild has the chart for | Go in / Pass |
| A Reach's reward | The unused anvil or stone is seen on a visit | Temper weapons / armor; Strike / Leave alone |
| Guarded cache | Its marker is first seen | Go for it / Steer around |

**Rules**
- **Wait option:** 0 to 20 seconds, then a last step, "Until I decide". At 0 the prompt shows without pausing.
- **Per kind:** "Ask me" or "Let tactics decide". All four start on "Ask me".
- **The stance's choice stands from the start.** An answer replaces it and can be changed until the moment has passed: stairs taken, Reach entered, reward used, cache opened.
- **Each moment pauses once.** The prompt then stays on screen, without a countdown, until the moment has passed.
- **Safety still wins:** fleeing, turning for home, the floor's turn limit, and no strike while someone is below the HP they flee at.
- "Steer around" works as it does for Cautious: the party still crosses the room if it is the only way on.
- **Not asked:** while heading out, while the player controls the lead, or at a fork when the player chose a fixed route on Prepare. The buttons still work at that fork.
- **Pausing or changing speed by hand** cancels the countdown.
- **The log** says who decided: "Your choice" or the stance and its reason.

**Also approved with the plan**
- **At Max speed prompts never pause**, even on "Until I decide". They still show.
- The fork strip becomes part of the prompt. Clicking a staircase on the map still works.
- The options are remembered per machine, beside auto-pause.

**Implementation**
- New `src/sim/prompts/`: a table of prompt kinds (when it opens and closes, choices, the stance's choice and reason), so ETH-225 and ETH-105 each add one entry. Events `promptOpened`, `promptAnswered`, `promptClosed`; command `answerPrompt`; a snapshot view.
- Forks reuse `forkView` and `orderRoute` (`src/sim/floors/routeOrder.ts`), with no second store for the order.
- **Reach entry:** `sectionEntryOf(stanceOf(...))` is read directly in `sectionVisit.ts`, `sectionBar.ts`, `sectionReward.ts` and `sectionVerdict.ts`. Put one helper in front that checks the answer first, or the rules will disagree with each other.
- **Reward:** `temperChoice` (`temper.ts`) and `strikeDecline` (`sectionChallenge.ts`) check the answer first. **Cache:** `avoidedCacheRooms` (`ai/cacheAvoid.ts`) does too.
- **Exact pause:** `PacedRunner` (`src/sim/host/paced.ts`) stops on the step that opens an asked prompt and sends the update, so the party can't walk past the moment within a batch. Real time stays in the UI; the sim only sees the command.
- **UI:** `PromptStrip.tsx` replaces `RouteStrip.tsx`; options in `uiStore.ts` and `OptionsPanel.tsx`. Keyboard use, a screen reader announcement, and no motion-only countdown.
- `RunConfig.prompts`, set by Prepare, with harness flag `--no-prompts`. `STATE_VERSION` bump and migration.

**Key tests**
- An unanswered run plays exactly like one with prompts off, apart from prompt events.
- The same answers replay the same run; the determinism script gains `answerPrompt`.
- Each kind: both answers, against a stance that would choose the opposite; changing an answer; answering too late.
- Timer: answer just before it ends, manual pause or speed change during it, a second prompt during it, the run ending during it.
- A prompt gives away nothing hidden: an uncharted gate, unread signs, or what a cache holds.

## Notes
- Since this was filed, route forks shipped with their own click-to-choose strip (ETH-418), so the first version is mostly for dungeon encounters. ETH-225 and ETH-105 will ask through the same prompt.
- The milestone is M6 (Quests and risk), the home of dungeon encounters. Route forks are tied to the Cartographer (ETH-174, M8) and altars to deities (M8), so those kinds arrive later; each kind plugs in when its feature lands.
- Dependencies found: dungeon encounters (ETH-116, M6, ready), highlights and auto-pause (ETH-047, done), time-away catch-up (ETH-128, M8), the Cartographer with route forks (ETH-174, M8), and the master auto-pause switch (ETH-224, open PR at filing time; not yet on main). Bounty encounters (ETH-030) also use ETH-116.
- Route forks have no backlog item of their own yet; only the dungeon-gen epic scope and ETH-174 mention them.

## Log
- 2026-12-07: Filed at Nate's request from Claude's engagement suggestions after reviewing ETH-222/223.
- 2026-12-25: Nate approved the idea for M6. The open questions still need answers in the spec.
- 2026-12-25: M6 wave 6, beside ETH-351 (Nate approved the wave plan).
- 2026-12-26: Nate approved the spec. The party no longer plays on while a prompt waits, as the draft had it: the run pauses for up to 20 seconds (default 10), or until answered. All four kinds are in, forks included.
- 2026-12-26: Started in M6 wave 6 on branch `eth-226`, worktree `.claude/worktrees/eth-226`, into `m6-wave-6`.
- 2026-12-26: Built (3d4e1e65, review fixes c4160a88). Readings of the spec: a "Favor the X kind" route preference is still asked about, a fixed route isn't; for Delve, which has no rule for the challenge stone, "Go in" also means "Strike" unless the player answers there; "Let tactics decide" hides the prompt in the UI only.
- 2026-12-26: Agent review of 3d4e1e65: no blocker, two important findings. "Go in" made a hurt Cautious party strike the stone, and kept a visit going after a stance change inside. Both fixed in c4160a88 with the smaller findings. My own read of the diff and the fixes found nothing more.
- 2026-12-26: Accepted as is: the countdown runs on behind a menu window, as the run does; a stance changed after a visit has ended leaves an earlier "Go in" allowing errands behind the gate.
- 2026-12-26: For ETH-225: prompts are hidden and refused once the party heads out, so "one more floor" needs its own rule there. What a new kind needs is listed in `docs/ARCHITECTURE.md`.
- 2026-12-26: Checks on d6a2e043, with ETH-351 merged in: typecheck, lint and 6489 tests pass. T0 with `--no-prompts` (20 seeds, version and empty slice left out of the hash) is identical in both dungeons.
- 2026-12-26: Done, PR #439 into `m6-wave-6`. The browser check and the peer review happen on the wave PR.
- 2026-12-26: Browser check on the merged wave, through the real worker: all four kinds ask and take an answer; time-out, 0 s, "Until I decide", Max, Retreat and option changes during a pause, a new run, keyboard only and 700 px wide all work, with no console errors. The announcement was read from the page, not heard in a screen reader. The choices looked like plain text; they are bordered buttons since 8c1f52c7.
- 2026-12-26 — Codex reviewed [wave 6 PR #440](https://github.com/nk3668/ethuathia/pull/440) and rechecked Sol’s fixes in 7c1fc4e5. Closed prompts and kinds left to tactics no longer hold the run. The stack scrolls within the map and prompted forks use their own floor’s signs. In Edge the possessed follower resumed play on turn 8, the mixed update left no hidden wait, and Tab and the wheel reached both prompts at 768×600 with a 360 px log. Scouted signs matched the quiet buttons. No screen reader test.
- 2026-12-26 — Typecheck, targeted lint, 61 focused tests and content validation passed. All 20 Old Delve state hashes matched 340b0858 on 7c1fc4e5. Extended runs remain deferred. Wave 7 pairs ETH-225 with ETH-310. ETH-225 still needs its own rule for prompts during departure.
