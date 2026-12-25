---
id: ETH-429
title: Conducts tracked each run, paying Favor
type: feature
status: idea
priority: P2
milestone: M8
epic: risk-omens
size: M
depends_on: [ETH-023, ETH-064, ETH-114]
created: 2026-12-25
updated: 2026-12-25
---

## Summary
The game notes the conducts a party keeps during a run, such as never wearing armor, and pays Favor for them.

## Why
See `CLAUDE.md` §6 (Conducts). Split from ETH-067: conducts pay Favor, and nothing holds or spends Favor until deities arrive in M8 (Nate, 2026-12-25).

## Acceptance criteria
- [ ] Conducts as `avoid` objectives with owner `conduct` (pacifist, no armor, no prayers, never changed gear)
- [ ] Kept conducts grant Favor and appear in the run summary
- [ ] A deity's taboo can name a conduct (ETH-070)
- [ ] Codex, tooltip and log text; tests per conduct

## Notes
- Settle with ETH-070: which deity a kept conduct's Favor goes to, and what it pays with no patron.

## Log
- 2026-12-25: Created while planning M6, split from ETH-067.
