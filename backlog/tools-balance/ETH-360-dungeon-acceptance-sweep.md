---
id: ETH-360
title: Run the 200-seed acceptance checks deferred from ETH-166 on both dungeons
type: chore
status: idea
priority: P2
milestone: later
epic: tools-balance
size: M
depends_on: [ETH-166, ETH-344, ETH-352, ETH-353, ETH-356, ETH-358, ETH-361]
created: 2026-12-21
updated: 2026-12-22
---

## Summary
Finish the acceptance criteria that were still open when ETH-166 closed: the large seeded sweeps on both dungeons, and a decision on the Old Delve's target bands.

## Why
Nate closed ETH-166 with M5.5 on 2026-12-21. The Underfold had a 100-seed gate. The Old Delve had smaller local samples that sit above its bands in `docs/DIFFICULTY_PHILOSOPHY.md` section 2: fresh solo won 35.0% (band 15 to 25%) and four progressed Vanguards won 97.5% (band 45 to 60%). The 200-seed runs were on hold because deep runs are slow (ETH-352).

## Acceptance criteria
- [ ] Nate decides whether the Old Delve is tuned back towards its section 2 bands or the bands change.
- [ ] Old Delve: win rate and depth by party size meet the agreed bands at 200 seeds. Party sizes rank 1 < 2 < 3 < 4, and four win at least twice as often as solo.
- [ ] Old Delve: death causes are spread across monster families, with no single outlier.
- [ ] The checks deferred from ETH-146: stalemate turn caps, composition and tactics margins, and the habit-slot experiment.
- [ ] The return surge steps from ETH-153 (`RETURN_SURGE_PARTY_COUNT_STEP`, `RETURN_SURGE_PARTY_TEMPLATE_STEP`) are checked with `--party-sweep` at 200 seeds on both presets and both seed sets (1-200, 201-400), including loot on the way out.
- [ ] Underfold: a 200-seed sweep against its section 2 targets.
- [ ] Results are recorded in section 9.2.

## Notes
Watch three points from the ETH-166 code review: how often deep pursuers on the return are elite and what loot that adds, lower XP and Trophies per kill after the deep threat cuts, and stacked Mending gear.

## Log
- 2026-12-21: Filed when ETH-166 closed, to carry its unmet criteria (Nate).
- 2026-12-21: From ETH-356: look at Runeward MP in the Underfold. With both Siphon talents, Runic Ward was ready and wanted but short of MP in 48% of those steps (20 seeds), and that build won 6 of 20, against 8 before its damage bonus was removed.
- 2026-12-22: Descoped from M5.6 and moved to `later` (Nate): this milestone needs no 200-seed run. The Old Delve question (tune it, or change its section 2 bands) stays open here.
