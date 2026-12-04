---
id: ETH-037
title: Ability engine and each class's starting abilities
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: L
depends_on: [ETH-034, ETH-057, ETH-192, ETH-182]
created: 2026-11-17
updated: 2026-12-04
---

## Summary
Class abilities: active skills and spells, defined as data and used by the AI and by a possessed adventurer. Each class starts every run with 1–2 abilities, including its minor heal. Talent trees (ETH-088 and the per-class tree items) add more.

## Why
M3 left the Healer with no heal that reaches an ally, the Back line with no ranged attack, and the Lorekeeper's supplies as the only `control` and `debuff` source. Class abilities fill those gaps and give each class its own part in a fight. Nate's decisions (2026-12-04):
- The Lorekeeper is the best healer, and its heal reaches every ally within a range.
- Every other class has a minor heal: self-only, a small ally heal, or a heal over time.
- Each talent tree holds 3–4 thematic abilities that the AI uses in the right situations.
- Every class starts with 1–2 abilities before any talents.
- Every ability has a cooldown, and stronger spells also cost MP.

See `CLAUDE.md` §4 (Class Mastery and talents) and §5.2.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate)
- [ ] **Abilities are content** (`src/content/`), validated at load. Each declares:
  - effects, built from the existing effect and bundle system (ETH-057)
  - targeting: self, one ally, allies within a radius, one enemy, or enemies in an area
  - range
  - cooldown in turns (every ability)
  - MP cost (stronger spells only)
  - ability tags (ETH-192)
  - a **use-when condition** in data, e.g. "2+ allies in range below 60% HP", "3+ enemies in the area", or "the target isn't already affected"
- [ ] **MP becomes a working pool.** Current MP is spent and recovered by a rule set in the spec (e.g. a slow regeneration plus resting). MP bars appear on the party cards.
- [ ] **The AI uses abilities with no per-ability code.** Tactics still name tags only ("the best `heal` I have"). An ability is considered only when its use-when condition holds and it is off cooldown and affordable. With several candidates, the AI scores them. The trace and log say why ("Mira casts Mending Circle: 3 allies hurt").
- [ ] The baseline AI (no tactics) uses heals, buffs and attacks sensibly too.
- [ ] **Starting abilities:** each of the five classes starts every run with 1–2 abilities, including its minor heal. Draft, to settle in the spec:
  - Vanguard: a self heal (Second Wind)
  - Outrider: a small ally heal (Field Bandage) and a ranged shot
  - Reaver: heals a little on a kill or hit
  - Lorekeeper: a heal for all allies within a range (Mending Circle)
  - Mistcaller (ETH-198): a heal over time on one ally and a fire bolt

  Statuses that don't exist yet arrive with ETH-199; the starting abilities use the ones that already exist (e.g. Regenerating).
- [ ] A possessed adventurer can use their abilities from the keyboard (`CLAUDE.md` §5.4).
- [ ] Party cards and tooltips show each ability's cooldown and cost. Codex, tooltip and log text for every ability.
- [ ] Sim tests with a fixed seed and hand-built maps for targeting, cooldowns, MP and each use-when condition. T0 identity check with the new abilities switched off, plus a smoke run with them on.

## Notes
- Abilities that talent nodes unlock use this same engine. ETH-088 only adds "this node grants ability X".
- Possible split at spec time: (a) engine, MP and AI, then (b) the starting abilities.
- ETH-182 comes first because ability damage and healing scale from attributes.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-11-25: Linked to the M3 tactics design (ability tags, saved loadouts).
- 2026-12-04: Rewritten from M4 planning with Nate: from "a signature ability per class" to the ability engine plus each class's starting abilities. Several abilities per class arrive through talent trees. Size M → L; depends on ETH-192 and ETH-182. The file name keeps its old slug so links stay valid.
