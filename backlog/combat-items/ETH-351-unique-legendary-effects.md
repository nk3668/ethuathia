---
id: ETH-351
title: Unique-effect legendaries and artifacts beyond stat bundles
type: feature
status: idea
priority: P2
milestone: M6
epic: combat-items
size: M
assignee: unassigned
depends_on: [ETH-045, ETH-218, ETH-294, ETH-166]
created: 2026-12-21
updated: 2026-12-25
---

## Summary
Introduce truly unique legendary/artifact gameplay effects that go beyond flat stat modifiers, split out from the ETH-166 Underfold balance pass per Nate's decision (2026-12-21).

## Why
ETH-166 added 25 clean-room Tier II/III deep equipment bases, D14/D19 affix tiers, 3 deep-only affixes, and `+4/+5` deep enchant caps so Underfold gear progression climbs smoothly past floor 12. Existing artifacts and dungeon exclusives still rely mainly on stat bundles and standard triggers. Giving top-tier legendaries bespoke, readable mechanics makes deep finds exciting without muddying the ETH-166 tuning pass.

## Scope ideas
- **Once-per-run fatal-blow revival** (e.g., `selfWouldFall` + `intercept` hook returning the bearer at 75% HP/MP once per run, with clear log/chronicle line and consumed-charge state that round-trips cleanly through save/load).
- **Bespoke on-hit / on-kill / aura effects** (e.g., chain-spark on crit/kill, shield-on-kill, cooldown trim, anti-undead/anti-swimmer bonuses, lantern-radius/anti-snuff ward) built on existing `Bundle` / trigger primitives wherever possible.
- **Clean-room original names & lore** for every legendary (no copied names or mechanics).
- **Codex & Explain tooltips** clearly surfacing unique triggers, charges, and limits without leaking unidentified items (`ETH-142` secrecy invariant).
- **AI gear valuation & drop-table balance** so the idle AI recognizes high-impact unique effects and drop rates match deep Underfold pacing (preserving Old Delve T0 identity at `depth <= 13`).

## Acceptance criteria
- [ ] Spec approved by Nate covering the first batch of unique-effect legendaries, charge persistence across save/load, and drop depths.
- [ ] Each unique effect is implemented as pure data/bundle hooks in `src/content/` and `src/sim/` with seeded determinism and full Codex/tooltip explanations.
- [ ] Old Delve (`depth <= 13`) remains untouched unless explicitly opted in.
- [ ] Tests cover triggers, once-per-run consumption across save/load, identify secrecy, and AI equip evaluation.
- [ ] Verified with `npm run check`, `npm run validate:content`, and a smoke `npm run sim` run on the Underfold.

## Log
- 2026-12-21: Split out from ETH-166 during the Underfold balance pass (Nate).
- 2026-12-25: Nate kept this in M6. M6 wave 6, beside ETH-226 (Nate approved the wave plan).
