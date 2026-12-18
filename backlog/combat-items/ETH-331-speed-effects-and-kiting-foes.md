---
id: ETH-331
title: Design speed buffs and impairments for adventurers and monsters, and answer foes that back away
type: feature
status: in-progress
assignee: codex
priority: P2
milestone: M5.5
epic: combat-items
size: M
depends_on: [ETH-323]
created: 2026-12-16
updated: 2026-12-17
---

## Summary
Decide, thematically, which speed buffs and speed impairments adventurers and monsters should have (who can haste, who can slow, from which abilities, items, zones and foods), then add the missing ones. Use them to give the party a real answer to foes that back away while being chased, such as the Thurifer.

## Why
- ETH-323 (2026-12-16): while the party tolerates censer smoke it chases the Thurifer (`act.hunt_zone_owner`), but the Thurifer backs off, so a melee chase often ends only at a dead end or at the 30-decision give-up. A slow, a root or a haste would end the chase properly; a Controller or a ranged adventurer might be the better answer.
- Nate (2026-12-16): we haven't worked out which speed impairments or buffs adventurers and monsters should have, thematically. The harness already reports "foes slowed, mean" and it reads 0.00 in the Old Delve: the party has no slow sources in play.
- Design: `CLAUDE.md` §5.2 (Controller role: stun, slow, blind; options name ability tags), §4 (class talent trees), §6 (elites such as *Swift*), M3/M4 deferred "first stun and debuff sources".

## Acceptance criteria
- [ ] Spec: a survey of every speed effect today (statuses `status.hasted` ×1.5, `status.hobbled` ×0.6, the chill ×0.7, spore slow ×0.75, queasy ×0.85; the *Swift* elite; monster base speeds; any ability, item, food or enchantment that changes speed) and who can apply them.
- [ ] Spec: a thematic plan, agreed with Nate, of which classes, races, items, foods and monster families get speed buffs or impairments, with ability tags (`control`, `buff`, `debuff`) so tactics pick them up with no class-specific options.
- [ ] The agreed effects are built as content (Codex, tooltip and log text for each), and the Controller role and focus options use them through tags.
- [ ] A hand-built test: a party facing a backing-away zone owner (Thurifer-like) ends the chase by slowing or catching it, not by the give-up.
- [ ] T0 on the Old Delve with new content inactive. In 20 Underfold seeds, reduce hunt decisions from 231, retain zero give-ups and caps, and compare exposure and chase duration.

## Notes
- One item in Wave 12. Keep the second lane free.
- Balance numbers are for ETH-166; this item sets the shapes and themes.
- Related: ETH-320 (fights against faster range-keeping swarms), ETH-328 (damaging-zone stalls).

## Log
- 2026-12-16: Created from the ETH-323 builder's note on the Thurifer backing off, widened by Nate to cover speed buffs and impairments for adventurers and monsters.
- 2026-12-16: Placed in its own M5.5 Wave 12, before ETH-166 (now Wave 13), which depends on it (Nate). Peer-review priority: High.
- 2026-12-17: Nate approved the Wave 12 implementation plan and assigned the code to Codex (GPT-6.2 Sol). ETH-331 is the only M5.5 Wave 12 item. Started `eth-331-speed-effects` in `.claude/worktrees/eth-331` from `m55-wave-12` at 412bea9 after #297. ETH-323 is done. No competing branch or PR. High peer priority for combat AI and status visibility. Independent review required before merge.
