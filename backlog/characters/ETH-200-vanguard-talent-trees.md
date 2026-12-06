---
id: ETH-200
title: "Vanguard talent trees: Bulwark, Warlord and Breaker"
type: content
status: pending-review
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-088, ETH-199, ETH-209, ETH-217, ETH-218, ETH-219]
assignee: antigravity
created: 2026-12-04
updated: 2026-12-06
---

## Summary
The Vanguard's three talent trees, written as content for the talent engine (ETH-088). Each tree holds 3–4 thematic abilities plus passive nodes, and ends in a capstone.

## Why
Nate (2026-12-04): several abilities per class, unlocked through talents, each thematic for its class and tree, and used by the AI in the right situations. Talent points are about 40 across all three trees. The trees hold about twice that, so a build fills roughly one tree and part of another.

## Trees (draft names from M4 planning)
- **Bulwark:** tanking: taunt, shield wall, guard an ally
- **Warlord:** party shouts and buffs
- **Breaker:** damage and control: shield-bash stun, armor-breaking debuff

## Acceptance criteria
- [x] Design reviewed by Nate before building (spec gate), on the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)): every node, ability, number and capstone
- [x] Three trees with about 80 points between them. Each tree has 3–4 abilities built on the ability engine (ETH-037) and statuses (ETH-199), plus passive nodes (some with ranks) and a capstone
- [x] Every ability declares its ability tags and a use-when condition, so tactics and the baseline AI use it with no new AI code
- [x] No default build (Stage 2 decision, Nate 2026-12-05): roster adventurers start blank and random recruits roll their build (ETH-217). Check that the class's default tactics (ETH-038) suit at least one of its trees
- [x] Codex, tooltip and log text for every node and ability
- [x] Sim tests with a fixed seed for each ability's use-when condition. T0 identity check with the trees unowned, plus a smoke run with random 40-point builds (ETH-217's harness flag)

## Notes
- The ETH-088 spec uses this item's draft as its sample class.
- Balance waits for the M4 capstone (ETH-146).
- **Owner: Gemini** (Nate, 2026-12-05), its second M4 item after ETH-209. Gemini writes the implementation spec for Nate, then builds.
- **Uses the shared mechanics from ETH-218** (design page, "New mechanics"): the **conditional modifier** (Bully, Ringing Blows), the **self would-fall trigger** (Unyielding) and the **kill hook that cuts cooldowns** (Breaker's Rhythm). They were first planned here and moved to ETH-218 so the tree items can run side by side (Nate, 2026-12-05).
- Banner of the Guild needs ground zones (ETH-209).
- ETH-217 lands first: it removes the class default builds and replaces `vanguardSampleTalents.ts`, the file this item rewrites. Its `--talents random:40` flag is the smoke run below.

## Seams
- `src/content/vanguardSampleTalents.ts` and `vanguardSampleAbilities.ts` are replaced by the real trees; keep ETH-217's random-build tests and the ETH-088 engine tests green.
- `src/content/registries.ts` and `src/content/index.ts`: one import line each, and other tree items add theirs at the same time. Merge main before the PR.
- Banner of the Guild uses ETH-209's zone effect kind as built; don't add a second zone path.
- Last Bastion catches any lethal damage, damage-over-time ticks included (Nate, 2026-12-04).

## Log
- 2026-12-04: Created from M4 planning with Nate.
- 2026-12-05: Stage 2 decided by Nate. The trees are approved as drawn, with numbers as first drafts for ETH-146. This item builds the single conditional modifier. There is no default build: ETH-217 rolls recruit builds.
- 2026-12-05: Rest-of-M4 plan (Nate): the shared mechanics moved to ETH-218, and this item went to Gemini after ETH-209. Now depends on ETH-217 and ETH-218.
- 2026-12-05: Now also depends on ETH-219 (ground zone follow-ups from the ETH-209 review), which Banner of the Guild needs: faster tile targeting and calm adventurers not walking into the banner.
- 2026-12-06: Implemented the 3 Vanguard talent trees (`Bulwark`, `Warlord`, `Breaker`: 38 nodes, 79 spendable points) and 13 abilities in `src/content/vanguardTalents.ts` and `src/content/vanguardAbilities.ts`, replacing `vanguardSample*`, plus supporting mechanics (`healingReceived`, `scope: 'allies'`, `allySplashRadius`/`allySplashPct`, conditional `statusResist`, intercept-only trigger validation, Codex wording). Verified `npm run check` (186 files, 2332 tests), `npm run validate:content`, `npm run build`, 20-seed `--compare origin/main` T0 identity check (0 deltas, 20/20 matching hashes), and 20-seed `--talents random:40` solo (90% win) and 3-party (100% win) smoke runs. Moved to `pending-review`.
