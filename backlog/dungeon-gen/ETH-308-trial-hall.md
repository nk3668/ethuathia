---
id: ETH-308
title: Add the Trial Hall, a bonus section with a champion fight for XP and Mastery
type: content
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
A bonus section (ETH-293) opened by the **Trial Writ** chart. A sealed hall holds a challenge stone. Striking it calls a champion and its retinue. Beating them gives each survivor a burst of XP, banks a Mastery XP bonus at run end and pays Chart Fragments.

## Why
It is the one section whose reward is progression: in-run levels now, and Mastery that lasts. It's also the clearest risk choice of the set: the fight only starts when the party strikes the stone, so a party can open the hall and still decline.

## Acceptance criteria
- [ ] A hall with a challenge stone (an ETH-116 encounter) and an exit. Striking the stone spawns a champion (elite-strength, scaled above the floor's Danger) and a small retinue, as an ETH-116 `spawn` outcome.
- [ ] The AI strikes the stone under the same stance rules as entering a section (ETH-293), and not while anyone is below the stance's retreat threshold. A possessing player chooses freely. The trace says why.
- [ ] When the champion dies: each surviving party member gains bonus XP (in-run levels), the run records a Mastery XP bonus for the classes in the party, added at run end with the other Mastery XP (§4), and the section pays its Chart Fragment award. Keep the Mastery bonus small (§4 says Mastery pacing is slow; amounts are set with Nate and checked in ETH-299).
- [ ] Once per section per run. The stone can't be struck again, and a reload doesn't refresh it.
- [ ] Log text, a Codex entry for the section, its chart and the champion, and tooltips.
- [ ] Tests: fixed seed; striking spawns the champion; the reward pays only on the champion's death; fleeing leaves no reward; no reward twice.
- [ ] Its own themed gate (ETH-303): a sealed stone arch carved with the champion's challenge.
- [ ] The champion is two Danger above the floor and follows a fleeing party out. Add a "reward when this monster dies" outcome to ETH-116's set.
- [ ] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Notes
- Does the champion follow the party out of the hall? The default is yes, like any monster. Pick a different rule in the spec if it makes the section a trap with no escape.
- A champion is a monster with a template (elite traits), not a new kind of entity. It could reuse the boss rally logic (ETH-238) for its retinue.

## Log
- 2026-12-14: Created by Claude at Nate's request (two section types from Claude, two from Gemini).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 16. Also depends on ETH-376, split from ETH-303.
