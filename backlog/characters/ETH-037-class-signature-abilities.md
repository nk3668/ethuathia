---
id: ETH-037
title: Ability engine - class abilities with targeting, cooldowns, MP and use-when conditions
type: feature
status: in-progress
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-034, ETH-057, ETH-192, ETH-182]
created: 2026-11-17
updated: 2026-12-04
---

## Summary
The engine for class abilities: active skills and spells, defined as data and used by the AI with no per-ability code. Each class's starting abilities are ETH-205, the ability bar and possessed casting are ETH-206, and the talent trees (ETH-088, ETH-200 to ETH-204) add more abilities on top of this engine.

## Why
M3 left the Healer with no heal that reaches an ally, the Back line with no ranged attack, and the Lorekeeper's supplies as the only `control` and `debuff` source. Class abilities fill those gaps and give each class its own part in a fight. Nate's decisions (2026-12-04):
- The Lorekeeper is the best healer, and its heal reaches every ally within a range.
- Every other class has a minor heal: self-only, a small ally heal, or a heal over time.
- Each talent tree holds 3–4 thematic abilities that the AI uses in the right situations.
- Every class starts with 1–2 abilities before any talents.
- Every ability has a cooldown, and stronger spells also cost MP.

See `CLAUDE.md` §4 (Class Mastery and talents) and §5.2.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate), with the ability rules from stage 1 of the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html))
- [ ] **Abilities are content** (`src/content/`), validated at load. Each declares:
  - effects, built from the existing effect and bundle system (ETH-057)
  - targeting: self, one ally, allies within a radius, one enemy, or enemies in an area. Line of fire is sight plus range, as `canSee` uses for monster bolts
  - range
  - cooldown in turns (every ability)
  - MP cost (stronger spells only)
  - ability tags (ETH-192)
  - a **use-when condition** in data, e.g. "2+ allies in range below 60% HP", "3+ enemies in the area", or "the target isn't already affected"
- [ ] `ClassDef` gains an `abilities` field (the starting abilities), and a run's adventurers carry their abilities. Nothing ships in it yet: ETH-205 fills it.
- [ ] **MP becomes a working pool.** Current MP (`ActorPart.mp`) is spent, and recovered by option B, "calm and rest" (Nate, 2026-12-04): 1 MP every 3 turns with no foe in sight, every 8 turns in a fight, and twice as fast while resting. Cooldowns and MP are run state with invariants and a `STATE_VERSION` bump.
- [ ] **Push back**, a new `Effect` kind (Nate, 2026-12-04): moves the target a set number of tiles straight away from the source, stopping at walls and other actors. The Breaker's *Overpower* and the Mistcaller's Undertow tree use it. Floor zones are a separate item (ETH-209).
- [ ] **The AI uses abilities with no per-ability code.** `TaggedSource` (`src/sim/ai/abilities.ts`) gains an `ability` kind that can target allies, so tactics still name tags only ("the best `heal` I have"). `act.tend_ally` (`src/sim/combat/tacticRoles.ts`, a stub today) heals allies through it. An ability is considered only when its use-when condition holds and it is off cooldown and affordable. With several candidates, the AI scores them. The trace and log say why ("Mira casts Mending Circle: 3 allies hurt").
- [ ] The baseline AI (no tactics) uses heals, buffs and attacks sensibly too.
- [ ] Codex, tooltip and log text for abilities as a content kind. Extend the §11.6 guards (`docs/ARCHITECTURE.md`) for any new `Effect` kinds and the new Codex kind.
- [ ] Sim tests with a fixed seed and hand-built maps, using test-only abilities, for targeting, cooldowns, MP and each use-when condition. T0 identity check: no class has abilities yet, so 0 hash diffs apart from the version bump.

## Seams with other items
- **ETH-199 (statuses, Gemini) is built in parallel.** Abilities apply its statuses through the existing `applyStatus` effect. ETH-199 ships *Silenced* with a flag that this engine honors. Whichever item merges second wires the check.
- **ETH-088 (talent engine, Gemini) starts after this item merges.** It adds talent nodes that grant an ability by id, so keep the ability lookup by id simple and public.
- **ETH-205** fills `ClassDef.abilities`. **ETH-206** adds the party-card ability row and possessed casting. Keep the cast action a normal `ActionRequest`, so possession only needs keys and a target picker.

## Notes
- ETH-182 comes first because ability damage and healing scale from attributes. This item can start once ETH-182's spec is approved; it doesn't have to wait for ETH-182's balance check.
- The closest existing thing is the monster role powers (`bolt`, `mend`, `bolster`, `src/sim/combat/roles.ts`). Look at them; the class engine may be able to serve monsters later, but that isn't required here.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-17: Wired `depends_on` to the foundation items added in the fan-out plan.
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-11-25: Linked to the M3 tactics design (ability tags, saved loadouts).
- 2026-12-04: Rewritten from M4 planning with Nate: from "a signature ability per class" to the ability engine plus each class's starting abilities. Several abilities per class arrive through talent trees. Size M → L; depends on ETH-192 and ETH-182. The file name keeps its old slug so links stay valid.
- 2026-12-04: Nate's answers on the design page: MP recovery is option B (calm and rest); push back is an effect kind in this item; zones are ETH-209.
- 2026-12-04: Size L, so split (M4 plan with Nate): this item is the engine (M).
- 2026-12-04: Started (wave 2 of M4) after ETH-182 merged, branch `eth-037-ability-engine`. A Sonnet agent writes the implementation spec first for Nate's spec gate. The starting abilities moved to ETH-205, and the ability bar and possessed casting to ETH-206. Added the seams with ETH-199 and ETH-088, which Gemini builds.
