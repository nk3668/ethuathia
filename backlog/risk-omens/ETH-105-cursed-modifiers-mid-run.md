---
id: ETH-105
title: Cursed modifiers found in the dungeon
type: feature
status: done
priority: P3
milestone: M6
epic: risk-omens
size: M
depends_on: [ETH-067, ETH-115, ETH-116, ETH-226]
created: 2026-11-18
updated: 2026-12-27
---

## Summary
Rare in-dungeon choices like "Drink from the black well: +2 Omen ranks for the rest of the run, at a higher reward". Omens taken on mid-run.

## Why
Idea accepted in Nate's interview answers (2026-11-18).

## Spec
Approved by Nate on 2026-12-27 (Option A on all five design questions):

- **Encounters & curses** (built on ETH-115 run modifiers, ETH-116 encounters, ETH-067/ETH-185 Omens, and ETH-226 decision prompts):
  - **Black well** (`feature.black_well` / `encounter.black_well`, `Ŵ`/`ŵ`, `#a774f0`, weight 110 / 55%): raises one rolled non-maxed Omen by +2 ranks (+1 if 1 below max) for the rest of the run via `addRunModifier`. Floor-generation Omens only roll when ≥ 2 floors remain below `configDepthRange.min` (no depth-secrecy leak). Falls back to an unpicked rare curse if every Omen is maxed.
  - **Glass Pact** — Cracked mirror (`Ğ`/`ğ`, `#9fd8ff`, rare, weight 18 / 9%, +35%): `scope: 'all'`, −30% Max HP (`hp × 0.7`, clamped ≥ 1), +50% Damage (`damage × 1.5`).
  - **One-Way Door** — Latching arch (`Đ`/`đ`, `#e07850`, rare, weight 18 / 9%, +35%): `scope: 'monsters'`, `when: 'returning'`; once the party turns back, every monster gains +25% Max HP, +20 Speed, +2 Damage.
  - **Death's Wake** — Mourning censer (`Ż`/`ż`, `#d46eb3`, rare, weight 18 / 9%, +30%): when a monster dies, living monsters within 3 tiles gain Hasted (3t) and Emboldened (4t), and adjacent party members take 15% of the foe's Max HP (2–10 dmg, ward-absorbable).
  - **Gilded Yoke** — Gilded scales (`Š`/`š`, `#f2c14e`, rare, weight 18 / 9%, +30%): gold finds yield +50% more, while every 30 gold carried slows every adventurer by −1 Speed (up to −25 Speed).
  - **Flickering Dark** — Snuffed lantern (`Ň`/`ň`, `#ff9f43`, ultra-rare, weight 9 / 4.5%, +40%): deterministic 24-turn rhythm (`turn % 24 >= 12` is Eclipse): party −4 Sight, monsters +3 Accuracy and +2 Damage, with quiet phase-shift logs.
  - **Blood-Roused Dark** — Rusted handbell (`Ř`/`ř`, `#e05a5a`, ultra-rare, weight 9 / 4.5%, +40%): every monster dropping below 50% HP triggers a one-time `trigger.below_half` enrage (Hasted 4t, Fortified 4t, Warded 6 for 5t).
- **Placement:** Dedicated `CURSED_PLAN_HOOK` gated on `RunConfig.cursedModifiers` (set in `buildRunConfig`; off by default for T0 identity). Isolated RNG streams (`cursed-modifiers/...`). Old Delve: floors 2–6 (45%). Underfold: floors 2–8 (45%) and 9–16 (45%). Never floor 1 or bottom floor (bounded by `configDepthRange.min - 1`). Never duplicates a rare curse across windows.
- **Transparency & prompts:** Decision prompt `kind: 'curse'` (`curse:<floor>:<x,y>`) names the exact bargain, effect, and reward bonus on sight (Q1 Option A). Offer choices: accept vs. *Leave alone*. Unanswered (or set to *Let tactics decide* in Options), the lead's stance decides: **Reckless** always accepts; **Plunder** accepts at ≥ 70% combined party HP; **Steady**, **Cautious**, and **Delve** refuse (Q3 Option A). Safety rules (fleeing, combat, healing, floor cap, heading out) always take precedence.
- **Run end, saves & UI:** Mid-run curses contribute to the one `rewardMultiplier`, show in `RunStatusPill`, `RunSummary`, and Run History (`OmensRecord.curses` / `RunRecordOmens.curses`; `historySlice` v12 → v13, `STATE_VERSION` 77 → 78 after merging ETH-141 #445). `winWithOmens` stays Prepare-only. All 7 features appear in the Codex under *Dungeon features* (no spurious *Bundles* tab); stances list their cursed-bargain rule.
- **Wave 8 merge flow (Q5 Option A):** Branch `eth-105` from `m6-wave-8` (cut from `origin/main` `514c98b7`), open PR into `m6-wave-8`, pass gates + self-review, record item-PR peer-review deferral to the wave PR, merge into `m6-wave-8`, clean up `.claude/worktrees/eth-105`, and wait for Codex's `ETH-141`.

## Acceptance criteria
- [x] Encounter definitions
- [x] The player can accept or refuse them, and tactics decide when the player does not answer

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-19: Added ETH-115 (run-wide modifiers), ETH-116 (dungeon encounters) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M4 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 8, beside ETH-141 (Nate approved the wave plan).
- 2026-12-25: Asks through the decision prompt (ETH-226), so it now depends on it.
- 2026-12-27: Claimed for M6 Wave 8 (`m6-wave-8`, beside `ETH-141`) on branch `eth-105` in `.claude/worktrees/eth-105`. Nate approved the spec with Option A on Q1–Q5 (exact bargain named on sight; all 6 creative rare curses as designed; Reckless always accepts, Plunder at ≥ 70% party HP, Steady/Cautious/Delve refuse; 45% per window with 55% Black Well / 45% Rare split; merge `eth-105` into `m6-wave-8` after gates and self-review, deferring independent peer review to the Wave 8 PR).
- 2026-12-27: Filed Nate's two liked thematic follow-ups as `idea` items: `ETH-459` (purification shrine to shed a mid-run curse, M8 deities) and `ETH-460` (curse-marked Graveyard epitaphs, M7 lineage).
- 2026-12-27: Opened PR [#446](https://github.com/nk3668/ethuathia/pull/446) against `m6-wave-8` (base `514c98b7`). Self-reviewed commit `4b0f0faabcf287d84bf3a914095de952c0f23ecc` (clean; earlier review caught Black well `usesLeft` order, `onDeathsWake` lethal fall settlement, `currentOmenRank` bundle-only Omen lookup, and `eclipseShifted` log visibility). Verified with `npm run check`, `npm run build`, and 20-seed harness runs (`--no-cursed-modifiers`, default Steady with curses on, and `--stance reckless` with curses on; 0 turn caps, 0 invariant errors). Linked follow-ups: `ETH-459`, `ETH-460`. Peer-review priority: **High**; per Nate's Q5 Option A approval (2026-12-27), independent peer review is deferred to the Wave 8 PR (`m6-wave-8 -> main`) once Codex finishes `ETH-141`.
- 2026-12-27: Merged `origin/m6-wave-8` (`02b08a42`, containing ETH-141 #445) into `eth-105`, preserving both migrations (`STATE_VERSION` 78 with 76→77 for ETH-141 and 77→78 for ETH-105; `historySlice` v13 with v12 for ETH-141 and v13 for ETH-105).
- 2026-12-28: Nate waived independent peer review for ETH-105 and authorized merging Wave 8 PR #447 into main after addressing the ETH-141 review feedback.
