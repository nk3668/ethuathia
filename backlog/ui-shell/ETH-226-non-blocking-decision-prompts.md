---
id: ETH-226
title: Non-blocking decision prompts at notable moments
type: feature
status: idea
priority: P3
milestone: M6
epic: ui-shell
size: M
depends_on: [ETH-116, ETH-047]
created: 2026-12-07
updated: 2026-12-25
---

## Summary
At notable moments (a route fork, a mini-boss door, a shrine or altar, a dungeon encounter choice) the game offers the watching player a choice, but never stalls idle play. If the player doesn't answer in time, the party's tactics pick the default and the log says which tactic chose it.

## Why
"Idle decisions matter" (`CLAUDE.md` §1): a player who is watching should be able to steer at the big moments, and a player who is not should lose nothing but the chance to steer. Today the only mid-run interaction is swapping tactics (§2). Route forks and altars are in §6; time-away progress is in §5.5.

**Status: approved for M6 (Nate, 2026-12-25). The details below are a draft until the spec is approved.**

## Draft spec
- **Prompts:** a small, non-modal prompt on the HUD with the choices and a countdown. It never blocks the map or the controls.
- **Timeout:** the default is picked when any of these happens: a few seconds of real time pass; N turns pass at high speed; the speed is Max; or the game is simulating time away (§5.5), where the default is picked immediately.
- **Defaults come from tactics:** the party's stance and each adventurer's tactics choose the default (for example *Delve* takes the fork that leads down, *Cautious* skips the mini-boss door). The log names the tactic that chose it, like every other AI log line (§5.2). With no tactic opinion, a documented fixed default applies.
- **Determinism:** the player's answer enters the sim as a command, so seeded replays work. The default path is deterministic and is decided in the sim by turn count, not by wall-clock time. The UI's real-time countdown only sends the command early.
- **Settings:** a per-kind "ask me / let tactics decide" option (forks, boss doors, shrines and altars, encounter choices). It interacts with auto-pause (ETH-047, and the master switch in ETH-224, an open PR at filing time): a prompt does not pause unless auto-pause is set for its kind.
- **Retreat stays the player's call:** a prompt is never used to retreat the run on the AI's behalf.

## Acceptance criteria
- [ ] A prompt appears for each supported kind when the player is watching, and never blocks play
- [ ] An unanswered prompt resolves to the tactics-chosen default after the timeout, and the log names the tactic
- [ ] At Max speed and during time-away simulation, defaults resolve immediately with no prompt
- [ ] The answer is a sim command; a seeded run replays the same with the same answers, and the default path is identical on every replay
- [ ] Per-kind "ask me / let tactics decide" settings exist and persist
- [ ] Tooltip, Codex text and log lines for the new mechanic

## Open questions
- Which kinds ship first? Route forks and altars do not exist yet, so the first version may cover only dungeon encounter choices (ETH-116).
- The timeout: real seconds, turns, or both, and how it scales with the 1x to 8x speed steps.
- How it interacts with auto-pause: should a prompt that is waiting also show as a highlight (ETH-047)?
- What should the default be when tactics have no opinion?

## Notes
- Since this was filed, route forks shipped with their own click-to-choose strip (ETH-418), so the first version is mostly for dungeon encounters. ETH-225 and ETH-105 will ask through the same prompt.
- The milestone is M6 (Quests and risk), the home of dungeon encounters. Route forks are tied to the Cartographer (ETH-174, M8) and altars to deities (M8), so those kinds arrive later; each kind plugs in when its feature lands.
- Dependencies found: dungeon encounters (ETH-116, M6, ready), highlights and auto-pause (ETH-047, done), time-away catch-up (ETH-128, M8), the Cartographer with route forks (ETH-174, M8), and the master auto-pause switch (ETH-224, open PR at filing time; not yet on main). Bounty encounters (ETH-030) also use ETH-116.
- Route forks have no backlog item of their own yet; only the dungeon-gen epic scope and ETH-174 mention them.

## Log
- 2026-12-07: Filed at Nate's request from Claude's engagement suggestions after reviewing ETH-222/223.
- 2026-12-25: Nate approved the idea for M6. The open questions still need answers in the spec.
- 2026-12-25: M6 wave 6, beside ETH-351 (Nate approved the wave plan).
