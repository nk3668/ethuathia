---
id: ETH-359
title: Close the ETH-166 documentation and test gaps
type: chore
status: idea
priority: P3
milestone: M5.6
epic: tools-balance
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
Restore one test that can no longer fail, bring the docs in line with the ETH-166 changes and fix two small naming slips.

## Why
- `test/sim/encounters.test.ts`: the Underfold branch asserts that a sum of set sizes is at least 0, which always passes.
- `docs/ARCHITECTURE.md` still describes flat armor subtraction and the old gear weights.
- `docs/DIFFICULTY_PHILOSOPHY.md` still gives `max(1, roll + damage - armor)` under combat math.
- `docs/design/m4-classes.html` shows the old Runic Ward (cooldown 12) and Siphon Mend (self, cooldown 22), and lacks Pyrecaster.
- `CLAUDE.md` section 10 says the Underfold starts at similar difficulty to the Old Delve. It now starts at Danger 4.
- `item.oathbreaker_greatsword` is displayed as "Oathblade greatsword" (`src/content/deepItems.ts:277`), sharing a name with the Oathblade monster and not matching its id.
- Comments in `deepItems.ts` and `affixes.ts` say depth 13 where the gate is 14.

## Acceptance criteria
- [ ] The Underfold branch asserts which early monsters or squads appear, and fails if none do.
- [ ] Tests cover Pyrecaster's rules and its 5-turn MP interval, and Runic Ward's pulse beside a sleeping foe.
- [ ] The listed docs match the code, and the m4-classes artifact is republished with its index entry.
- [ ] The greatsword's name and the depth comments are corrected.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: The Siphon Mend, Siphoning Lines and Thrifty Wards rows of `m4-classes.html` are handled by ETH-356. The Runic Ward and Pyrecaster rows stay with this item.
