---
id: ETH-038
title: Class fit for tactics - class-only options and bonuses for a good fit
type: feature
status: in-progress
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-037, ETH-162, ETH-193, ETH-205]
created: 2026-11-17
updated: 2026-12-05
---

## Summary
M3 gives every class a default tactics build, and lets any adventurer take any role, range, focus or habit (`CLAUDE.md` §5.2). This item makes class matter in those choices:
- options can be class-only (`requires`)
- options that fit the class give a bonus (`favors`)
- default builds are retuned around the M4 signature abilities

## Why
Without this the AI wastes class depth. See `CLAUDE.md` §5.2 and §5.3.

## Acceptance criteria
- [ ] The `requires` and `favors` fields on tactic defs (validated since ETH-162) take effect. The tactics panel shows why an option is unavailable or favored.
- [ ] At least one class-only option per M4 class, e.g. a signature-ability role.
- [ ] Class default builds are retuned with the starting abilities (ETH-205).
- [ ] The trace names the option and the class fit behind a decision.
- [ ] Sim tests with hand-built maps cover each class-only option.

## Notes
- Talent nodes can unlock tactic options too (ETH-088).
- The Outrider's default build is neutral because the Scout role and Close support cost wins in M3. Once it carries a bow (ETH-208), check whether Back line suits it better.
- Nothing reads `requires` or `favors` today: not `picksProblems` (`src/content/tactics.ts`), `isTacticAvailable` (`src/meta/prepare/tacticPicks.ts`) or `applyAdventurerBuild` (`src/meta/loadouts.ts`). `checkUpgradeTrees` already forbids locking a tactic that a class default build uses; keep that guard working with class-only options.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-11-25: Rewritten for the tactics design (Nate, 2026-11-25). Roles themselves ship in M3 (ETH-193); M4 adds class fit, and off-class picks stay allowed.
- 2026-12-04: Depends on ETH-205 (the starting abilities, split out of ETH-037) for the default-build retune.
- 2026-12-05: Started (wave 2); spec written for Nate.
