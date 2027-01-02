---
id: ETH-463
title: Tempting cursed items and artifacts with trade-off effects
type: feature
status: done
priority: P3
milestone: M6.2
epic: combat-items
size: M
depends_on: [ETH-044, ETH-105, ETH-351]
created: 2026-12-28
updated: 2027-01-01
---

## Summary
Introduce cursed items and artifacts that pair a strong upside with a meaningful drawback (for example: high damage with self-bleed, bonus stealth/loot with noisier footsteps, strong stats with reduced healing or a speed tax) instead of only the generic `−1` enhancement, slot-locked tax.

## Why
Raised during the M6 milestone review (ETH-428, 2026-12-28). Run-wide mid-run curses (`ETH-105`) provide compelling risk/reward trade-offs, but cursed *items* (`src/content/enchantments.ts`) are still strictly one-note penalties that players always uncurse or discard. Tempting cursed gear makes deciding whether to keep or cleanse a cursed piece an authentic risk choice (`CLAUDE.md` §1).

## Acceptance criteria
- [x] Add a curated set of cursed items/artifacts with distinct upside + drawback bundles and Codex/tooltip descriptions
- [x] Label only `blessing === 'cursed'` gear as cursed, keeping unidentified pieces completely secret until identified
- [x] AI auto-equip and uncurse heuristics handle trade-off curses sensibly without oscillating or blindly locking fragile members into lethal drawbacks
- [x] Respect existing `uncurse` mechanics and note any interaction with future purification shrines (`ETH-459`)

## Notes
- **Uncursing (Nate, 2026-12-30):** it weakens both sides. The drawback goes and the upside shrinks, so keeping the curse stays tempting. The spec sets by how much.
- Complements `ETH-459` (M8 purification shrine) and `ETH-460` (M7 curse-marked epitaphs).

## Spec (approved by Nate, 2027-01-01)

On identification, show the bargain and exactly what cleansing leaves. A party can keep
the stronger piece and give up the slot, or free the slot and keep a useful weaker item.
All numbers below are changes to the base item before training.

| Find | While cursed and locked | After cleansing |
|---|---|---|
| **Wild Swing**, ordinary melee weapon | +4 damage, −3 accuracy | +1 damage |
| **Ironbound**, ordinary body armor | +4 armor, ×0.90 speed | +1 armor |
| **Bellringer’s Debt**, flanged mace, Old Delve 5–9 | +6 damage, −2 armor | +2 damage |
| **Borrowed Hour**, garnet signet, Underfold 13–18 | ×1.20 speed, −3 evasion | ×1.08 speed |

### Finds and identification

- From floor 4 in either dungeon, convert one in four eligible ordinary floor loot rolls
  that already rolled cursed. Require a matching base and no special enchantment. Use
  a separate seeded roll by floor and loot index after normal generation. Keep overall
  curse odds, Cursed Hoards, other loot streams, consumables and starting kit unchanged.
- Append the two named artifacts to their dungeon-exclusive monster pools. Use existing
  carry chances, floor selection and uniqueness. Neither is legendary or needs a proc.
  Keep cache and shared pools unchanged. Permit cursed artifacts only for these definitions.
- The table replaces the generic curse stat penalty and random negative enchantment on
  these four alone. Preserve the usual curse lock and value rules. Independent upgrades
  still stack. Cleansing removes the downside and lock once, keeping the same identity.
- Until identified, use the ordinary base appearance and known stats everywhere, including
  pickup decisions, comparisons, value, snapshots, logs and AI traces. Gate instance details
  on `isItemIdentified` and scroll knowledge on `isInstanceTypeKnown`. Wearing still reveals
  gear. Only `blessing === 'cursed'` earns a cursed label. Codex discovery follows existing
  rules and never identifies a copy. Show both states in identified tooltips and Codex,
  and log the change on cleansing without revealing unknown pack contents.

### Gear decisions

- Keep ordinary known curses excluded. For an identified bargain, require a legal
  upgrade by at least 2 role-weighted points over current gear **and** a positive
  advantage over its cleansed form. Score actual modifiers once, including training,
  with existing weapon preferences, two-hand constraints and legendary comparisons.
  Skip unweighable cases and ties. Apply consistently to pickup, retention and equip.
- Never knowingly take a new lock below 60% HP or while wearing another curse.
  For the mace require at least 2 armor remaining after the swap. No hidden checks
  before identification. Reassess on reveal, including accidental equips.
- Bucket Brigade may pass a known bargain to a willing ally under the same upgrade
  and safety checks. Kept items and kit gear stay with their owner.
- **Keep for the run** protects a cursed bargain (`chosen: 'keep'`) even at low HP,
  with low armor or alongside another curse. The AI ignores it when deciding to read
  and explains the player's pick in the trace. Unticking or releasing restores normal
  rules. Ordinary curses get no protection.
- For other worn pieces, spend a known scroll for ordinary curses, failed safety
  checks, multiple unprotected curses or a better cleansed form or legal identified
  replacement. Compare with the lock lifted. A legal Range swap wins even with lower
  stats. Keep all other constraints.
- Scrolls cleanse unprotected worn pieces together. Blessed scrolls also reach the
  pack. Even a player-ordered read skips protected bargains. If the only known targets
  are protected, refuse the order without consuming the scroll and explain how to
  untick the box. Never inspect hidden potency or hidden curses for this decision.
- Automatic tempering skips protected bargains, including the fallback cleanse.
  A player answer at the anvil or a possessed player's choice can still cleanse
  and enhance them. ETH-459 should reuse that transition. No shrine or new prompt.

### Implementation and verification after approval

- Use the existing enchantment field for the two ordinary specials (new IDs excluded
  from normal special rolls), artifact IDs for the named pair and blessing for state.
  Derive both bundles from content. No stored shape change or migration expected.
  Verify old saves and round trips before and after cleansing. If a stored shape must
  change, version and migrate its slice. Update the game, visual and difficulty docs.
- Test seeded eligibility, exclusions, exclusive uniqueness, content validation, all
  four stat transitions, lock removal, repeated cleansing, scroll scopes and tempering.
  Compare unknown copies with plain controls through every display and decision path.
  Use fixed maps for role differences, HP and armor boundaries, forced reveals, mixed
  curses, blocked swaps and repeated turns without churn. Check tooltips and logs in browser.
- Run `npm run check`, a 20-seed T0 comparison against the wave base with new drops
  disabled via a test fixture, and short enabled smoke runs in both dungeons. Verify
  actual encounters with targeted seeds. No 200-seed run.

### Decisions approved by Nate

- **Strength after cleansing.** Recommend the table’s roughly one-third residual.
  Half makes cleansing easier to justify. Zero leaves no special reward for freeing the slot.
- **AI discretion.** Recommend guarded automatic use above so idle parties can benefit.
  A more conservative option allows the AI to keep accidental finds only. A player-only
  option reserves deliberate equips for orders or possession.

## Log
- 2026-12-28: Filed during the M6 milestone review (ETH-428) for M6.2 at Nate's request.
- 2026-12-30: Planned for M6.2, wave 2, Codex's lane, after ETH-461 because both affect how the AI weighs gear (Nate). Its spec needs Nate's approval before it is built. Nate decided that uncursing weakens both sides: the drawback goes and the upside shrinks.
- 2027-01-01: Codex claimed ETH-463 on `eth-463` in `.claude/worktrees/eth-463` from `m62-wave-2` at 1225aeab. Drafted the spec for Nate. Implementation awaits approval.
- 2027-01-01: Nate approved all four finds, the exact bonuses after cleansing in the table and guarded automatic equip.
- 2027-01-01: Codex opened [#514](https://github.com/nk3668/ethuathia/pull/514) into `m62-wave-2`. Checked scope, evidence and PR comments on cce57aaf. No outstanding findings. Peer-review priority High for gear AI and hidden state, to be reviewed on the wave PR.
- 2027-01-01: Typecheck, lint and 6,971 tests across 504 files passed on cce57aaf. Content validation passed. Edge on ca40b79c verified the hidden and known pack, curse markers, tooltip and Codex text, and cleansing log for all four finds with a clean console. Only tests changed afterward.
- 2027-01-01: T0 on c826c62b with the two new drop paths disabled in a scratch copy matched all 20 state hashes at 1225aeab. Enabled, 20 fresh solo seeds per dungeon finished without caps or stalls (Old Delve 7 wins, Underfold all wipes). A separate check with Cursed Hoards and extra elites found all four on generated floors. Later changes only touched display quality and tests. Extended 200-seed runs remain on hold.
- 2027-01-01: Completed for the merge of #514 into m62-wave-2. The wave awaits independent review before promotion to m62.
- 2027-01-01: [Wave review](https://github.com/nk3668/ethuathia/pull/515#issuecomment-8290155030) requested changes. Nate [protected kept bargains](https://github.com/nk3668/ethuathia/pull/515#issuecomment-8294106602) and [confirmed ordered reads](https://github.com/nk3668/ethuathia/pull/515#issuecomment-8294118072). Codex implemented those decisions in fb41f8fc, fixed Range swaps, documented and tested willing Bucket Brigade transfers and corrected the elite loot guard.
- 2027-01-01: On fb41f8fc, typecheck, lint, all 6,982 tests in 504 files and content validation passed. Edge verified protected gear, refusal and re-enabling Use, tooltips and Codex with a clean console. T0 against 1225aeab with both drop paths disabled matched 20/20 hashes in each dungeon. Enabled fresh solo runs had no stalls or caps (Old Delve 7 wins and 13 wipes, Underfold 20 wipes). Independent recheck of the fixes is pending on #515.
- 2027-01-01: Claude [approved the fixes](https://github.com/nk3668/ethuathia/pull/515#issuecomment-8294526510) on c0f5caa7 with no open findings. Wave 2 closed for the merge of #515 into `m62`.
