---
id: ETH-464
title: M6.1 closing summary - what was fixed and what changed in play
type: chore
status: in-progress
priority: P3
milestone: M6.1
epic: none
size: S
depends_on: [ETH-335, ETH-336, ETH-339, ETH-340, ETH-341, ETH-343, ETH-345, ETH-346, ETH-347, ETH-348, ETH-372, ETH-373, ETH-374, ETH-375, ETH-388, ETH-389, ETH-390, ETH-391, ETH-393, ETH-394, ETH-422, ETH-425, ETH-426, ETH-436, ETH-438, ETH-440, ETH-441, ETH-442, ETH-443, ETH-444, ETH-445, ETH-446, ETH-447, ETH-448, ETH-449, ETH-450, ETH-457]
created: 2026-12-28
updated: 2026-12-30
---

## Summary
Close M6.1 with a short written summary of what was fixed, what players will notice and how runs changed.

## Why
Nate chose a written summary over a slide deck for this milestone of fixes (2026-12-28).

## Acceptance criteria
- [ ] A short list of what was fixed, with what a player will notice kept apart from tooling and records
- [ ] Stuck events, deaths and depth before and after, in both dungeons, with the same party, settings and seeds, at 20 seeds at most
- [ ] It says what was left out, waived or moved
- [ ] Nate has read it, and M6.1 is closed in the backlog

## Notes
- **Baseline:** the commit `m61` was cut from on `main`. M6.1 reaches `main` only after this item, so compare `m61` with that.
- After it, `m61` goes to `main` in one PR, with the milestone checks in [Who checks what](WORKFLOW.md#who-checks-what) and Nate's go-ahead.
- It changes no code and tunes nothing.
- Peer review: Low (docs only).

## Log
- 2026-12-28: Created while planning M6.1, as wave 7, Claude's lane (Nate).
- 2026-12-30: Started by Claude in M6.1 wave 7, the last wave (branch `m61-wave-7`, cut from `m61` at 5c81cef2). Nate waived the peer reviews still owed (#465, #466 and #481) and a peer review of this wave.
