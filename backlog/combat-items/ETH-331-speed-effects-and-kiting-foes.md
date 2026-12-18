---
id: ETH-331
title: Design speed buffs and impairments for adventurers and monsters, and answer foes that back away
type: feature
status: done
assignee: codex
priority: P2
milestone: M5.5
epic: combat-items
size: M
depends_on: [ETH-323]
created: 2026-12-16
updated: 2026-12-18
---

## Summary
Decide, thematically, which speed buffs and speed impairments adventurers and monsters should have (who can haste, who can slow, from which abilities, items, zones and foods), then add the missing ones. Use them to give the party a real answer to foes that back away while being chased, such as the Thurifer.

## Why
- ETH-323 (2026-12-16): while the party tolerates censer smoke it chases the Thurifer (`act.hunt_zone_owner`), but the Thurifer backs off, so a melee chase often ends only at a dead end or at the 30-decision give-up. A slow, a root or a haste would end the chase properly; a Controller or a ranged adventurer might be the better answer.
- Nate (2026-12-16): we haven't worked out which speed impairments or buffs adventurers and monsters should have, thematically. The harness already reports "foes slowed, mean" and it reads 0.00 in the Old Delve: the party has no slow sources in play.
- Design: `CLAUDE.md` §5.2 (Controller role: stun, slow, blind; options name ability tags), §4 (class talent trees), §6 (elites such as *Swift*), M3/M4 deferred "first stun and debuff sources".

## Acceptance criteria
- [x] Spec: a survey of every speed effect today (statuses `status.hasted` ×1.5, `status.hobbled` ×0.6, the chill ×0.7, spore slow ×0.75, queasy ×0.85; the *Swift* elite; monster base speeds; any ability, item, food or enchantment that changes speed) and who can apply them.
- [x] Spec: a thematic plan, agreed with Nate, of which classes, races, items, foods and monster families get speed buffs or impairments, with ability tags (`control`, `buff`, `debuff`) so tactics pick them up with no class-specific options.
- [x] The agreed effects are built as content (Codex, tooltip and log text for each), and the Controller role and focus options use them through tags.
- [x] A hand-built test: a party facing a backing-away zone owner (Thurifer-like) ends the chase by slowing or catching it, not by the give-up.
- [x] T0 on the Old Delve with new content inactive. In 20 Underfold seeds, reduce hunt decisions from 231, retain zero give-ups and caps, and compare exposure and chase duration.

## Approved design (2026-12-17)

A Human normally acts at speed 100. In smoke, Queasy brings that to 85, below the Thurifer's 90. After a censer swing the Thurifer acts at 54, giving even a Queasy Stonekin time to close the gap.

- Smothering censer also applies Hobbled to its caster for three of its own turns, counting the cast. Use the existing refresh and resistance rules. An eight-turn tar slow cannot be cut short by the swing. Leave MP, range, cloud and cooldown alone.
- Keep ETH-323's hunt in its current baseline slot. When the next step is a move and the visible owner is at least three tiles away, use a known, usable slow on the owner first, then consider a known speed buff on the hunter. Advance immediately against a visibly slowed, stunned or rooted owner. Save a tonic while already Hasted. Otherwise follow the existing path. The same 30 decisions include supplies and blocked waits, with the same 200-turn break.
- A Controller can use Hobbling tar through `control`. Softens targets still uses `debuff` and Focus, and Quickstep tonic uses `buff`. Keep threat order, tag-based selection, ordinary fighting in reach, retreat, role and range exclusions. Reveal neither unidentified items nor unseen recovery.
- Mark self-inflicted harmful status events so a monster slowing itself earns no party control credit. Existing statuses, item definitions and event plumbing suffice. No new saved fields, rule indices, migrations or RNG streams.
- Test the chase on a fixed hallway with and without supplies, guard conditions, visibility, resistance, control metrics and save continuation. Run the full check, browser inspection and paired 20-seed checks. Track first contact and exposure alongside raw hunts. Keep the 200-seed suites on hold for ETH-166.

### Speed sources

Speed governs energy gained per tick. Flat bonuses add before the speed factors multiply. A slow reduces action frequency. Rooted blocks movement, leaving attacks and casts available, and grants six turns of Sure-footed on expiry. Stun costs whole actions. Wading doubles the step cost for a non-swimmer without changing its other actions.

| Effect | Adventurers and equipment | Dungeon sources |
|---|---|---|
| Hasted ×1.5 | Vanguard Battle Orders, Outrider Fleet Foot, Escape Route and Slippery Disengage, Reaver Berserk and Undying Rage, Quickstep tonic | Grave cantor’s Quickening toll |
| Hobbled ×0.6 | Vanguard Overpower, Lorekeeper’s Hobbling tar, Shiftbell on hit | Threadlurker’s Binding thread, Reedwhip’s Snaring lash, Anvil crab on hit, Thurifer’s own censer recovery (new) |
| Chilled ×0.7 | Outrider Hamstring and Whirling Blades, Lorekeeper Leaden Limbs, Runeward Snare Glyph and Mire Rune, Mistcaller Chill Mist, Riptide and Drowning Grip on Grasping Tide, Frostbitten on hit | Shroudweaver’s Grave-chill |
| Drowsy ×0.75 | — | Dustcap spores and the Elder Brightcap’s response to a melee blow |
| Queasy ×0.85 | Brackish water at a fountain | Tarn spitter on hit and Thurifer smoke |
| Stoked ×1.2 and +3 damage | — | Kilnmaster Orsolt while his flues sustain him |
| Rooted | Outrider Pinning Shot, Runeward Snare Glyph, Mistcaller Grasping Tide | — |

- Keep Human and Briarfolk at 100, Stonekin at 90 and Fenling at 110. Windstride multiplies speed by 1.04. Outrider Trailwise adds 10% per rank while no foe is visible. Extraction Drills adds 10 per rank while fleeing and Waymark Lanterns adds 10 on the return. No food changes speed. Saffron flatbread’s Light-footed grants evasion.
- Keep the Vanguard's command and disruption, Outrider pursuit, Reaver rage, Lorekeeper curses, Runeward traps and Mistcaller water magic distinct. Preserve Orsolt's dependence on the flues and the individual slows of fungi, water creatures and undead. No new food, races, talents, loot rolls or base-speed changes.
- Elite templates modify base speed through Swift ×1.3, Slippery ×1.1, Mossbound −5 and Ironclad −10.

### Monster speeds before templates

| Speed | Creatures |
|---|---|
| 70 | Vault-shell, Anvil crab, Heartwood sentry, Gran Hollowmoss, The Vigil-Keeper, The Elder Brightcap |
| 75 | Oathshield, Plinth-colossus, Shoring-post brace, Old Ironbole, Vigil warden |
| 80 | Deepmaw, Cinder-flue, Cured husk, Mire toad, Shelf beetle, Clinker automaton, Mulch-wallow |
| 85 | Kiln-stoker, Dustcap, Crypt sentinel, Cavern brute, Basalt giant, The Reliquarian, The Sump Matron, The Unsworn Castellan, Kilnmaster Orsolt |
| 90 | Basin snapper, Vow-keeper, Unraveller, Dread-psalmist, Reedwhip, Thornsower, Brineveil, Thurifer, Lantern cap, Ethan, The Tidemarshal, Threadlurker |
| 95 | Oathblade, Rust-tusk, Delver sapper, Barkreaver, Grave-sexton, Pit badger, Spore puff, Tarn spitter, Cairn-axeman, Vigil lector |
| 100 | Harpooner, Delver pickman, Lamp-eater moth, Mossling, Moss tender, Bone gnawer, Tuskback boar, Gloomchanter, Grave cantor, Shroudweaver, Foreman Dunmarrow, Weeping shade |
| 105 | Rattling choir |
| 110 | Pollen-mites, Gloam rat, Slate hound |
| 115 | Cinder-gnats, Silt lamprey, Seam-crawler |
| 120 | Sluice-eel, Needlefin school, Ashmite swarm, Fetid stalker, Sablewing swarm |
| 125 | Dusk-stalker, Wickhound, Trench-gulper |

## Verification

Compared fresh solo seeds 1–20 on `412bea9` and the runtime committed in `aece108`. The Old Delve comparison (`npm.cmd run sim -- --seeds 20 --jobs 2 --compare 412bea9`) matched all 20 final state hashes. Both runs had 19 victories, one wipe and zero caps. The mean count of slows on foes was already 22.25 here. The earlier 0.00 report in the motivation does not generalize to every seed set.

The Underfold check stepped the same headless configuration directly and counted events, including every supply decision under `act.hunt_zone_owner`. All 20 seeds finished within the initial 25,000 steps on both builds.

| Underfold measure | Wave 11 | Wave 12 |
|---|---:|---:|
| Victories / wipes | 10 / 10 | 10 / 10 |
| Runs with hunts | 10 | 10 |
| Distinct censer casters, summed by run | 129 | 130 |
| Hunt decisions | 231 | 218 |
| Longest uninterrupted hunt, in decisions | 6 | 6 |
| Zone tolerance notices | 93 | 90 |
| All stuck events | 41 | 31 |
| Chase give-ups / caps / floor safety net activations | 0 / 0 / 0 | 0 / 0 / 0 |
| Casters subsequently attacked in melee | 106 | 105 |
| Median turns from first cast to first subsequent melee attempt | 27.5 | 26 |

The time measure includes misses and intervening activities. It excludes casters never attacked in melee after casting. On seed 13 both builds faced 23 casters and won. Hunts fell from 70 to 57. Results varied across seeds, including a rise from 19 to 29 decisions on seed 16. Leave broader balance conclusions to ETH-166.

The solo Vanguard cannot start with tar. The solo comparison measures the complete change, including censer recovery, and does not isolate the effect of supplies. A default Lorekeeper is a Back line Warden. It uses the same `control` tag as Controller, so it can spend its starting tar even outside a hunt. Steadied blocks a second stun but allows the slow. The Warden regression plays through Thunderpod, Steadied and tar with the issued kit. The pursuit regression selects Tank and Front line on a Lorekeeper, whose starting staff and tar let it slow and catch the Thurifer while keeping its Thunderpod. The Vanguard supply cases use test stock. Quickstep tonic also occurs as dungeon loot.

### Default Vanguard and Lorekeeper

Paired fresh seeds 1–20 with `npm.cmd run sim -- --seeds 20 --jobs 2 --classes vanguard,lorekeeper --compare 412bea9`, adding `--dungeon underfold` for the second pair. Both parties use their class defaults. All 20 final hashes changed in each dungeon with tar active.

| Measure | Old Delve before | Old Delve after | Underfold before | Underfold after |
|---|---:|---:|---:|---:|
| Victories / wipes | 20 / 0 | 20 / 0 | 18 / 2 | 16 / 4 |
| Caps / floor safety net activations | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Runs with stuck events | 4 | 6 | 18 | 16 |
| Stuck events | 5 | 12 | 83 | 52 |
| Mean slow applications on foes | 7.35 | 22.10 | 4.20 | 50.60 |

Underfold wipes on this build occurred on seeds 1, 10, 16 and 18. The comparison changes both the use of tar and the censer. It cannot attribute the two fewer victories to either mechanic. Recheck the mixed party in ETH-166.

In a separate event trace of those 20 Old Delve seeds on the new build, `act.disable_foe` threw one tar per run. The other 422 slow applications accompanied party attacks (387 Hobbled and 35 Chilled). Seeds 8 and 12 alone accounted for 356 of those applications. The 12 stuck events were six pickups, three exploration decisions, two drops and one back-off. None were pursuit give-ups.

## Notes
- One item in Wave 12. Keep the second lane free.
- Balance numbers are for ETH-166; this item sets the shapes and themes.
- Related: ETH-320 (fights against faster range-keeping swarms), ETH-328 (damaging-zone stalls).

## Log
- 2026-12-16: Created from the ETH-323 builder's note on the Thurifer backing off, widened by Nate to cover speed buffs and impairments for adventurers and monsters.
- 2026-12-16: Placed in its own M5.5 Wave 12, before ETH-166 (now Wave 13), which depends on it (Nate). Peer-review priority: High.
- 2026-12-17: Nate approved the Wave 12 implementation plan and assigned the code to Codex (GPT-6.2 Sol). ETH-331 is the only M5.5 Wave 12 item. Started `eth-331-speed-effects` in `.claude/worktrees/eth-331` from `m55-wave-12` at 412bea9 after #297. ETH-323 is done. No competing branch or PR. High peer priority for combat AI and status visibility. Independent review required before merge.
- 2026-12-17: Built in aece108. The first pass took 235 hunt decisions, including preparations while a foe was already impaired. Advancing immediately during visible slows, roots and stuns brought this down to 218, with no new give-ups or caps. The earlier corridor fixture depended on casting timing, so the blocked-ally test now sets up an active fight and confirms the waiting hunter keeps both supplies. The separate 100-tile pursuit test uses the default Vanguard for the no-supply and tonic cases and Tank for tar, which Bulwark can already throw through its role.
- 2026-12-18: `npm.cmd run check` passed with three Vitest workers (303 files, 3,765 tests). Headless Edge at 1440×960 on local Vite verified the Thurifer, Smothering censer, Hobbling tar and Quickstep tonic entries using controlled discovery data, plus the Controller tooltip card rendered separately. No console errors or external page requests. All 20 Old Delve hashes matched. The paired Underfold measurements above meet the pursuit gate. Extended 200-seed suites remain on hold.
- 2026-12-18: Opened [#298](https://github.com/nk3668/ethuathia/pull/298) into `m55-wave-12`. Codex self-reviewed published head `0b4cac6` against `412bea9`, including tag order, visibility at application and expiry, control attribution, chase bounds, changed test expectations and save replay. The published changes matched the checked worktree. No actionable findings, review threads, comments or remote checks. High priority remains for independent Claude or Gemini review before merge. Wave 13 (ETH-166) remains unclaimed.
- 2026-12-18: [Independent Claude review](https://github.com/nk3668/ethuathia/pull/298#issuecomment-7832396880) requested changes on `ea5981d`. Sol added the two real Lorekeeper loadout tests and corrected the role descriptions and architecture in `fb431bd`. Codex checked the diff, repeated the browser check and ran all 3,767 tests in 303 files, typecheck and lint successfully. The mixed-party comparisons and trace are above. Kept the existing last-applier rule for a censer refresh over party tar. It leaves the longer duration intact and counts the initial party slow once. A self-refresh clears the previous source and hides unseen expiry. Shared control includes Warden by default.
- 2026-12-18: [Claude Code approved the revised implementation](https://github.com/nk3668/ethuathia/pull/298#issuecomment-7833644868) at `7ca4e54` against `412bea9` after reviewing the source and tests. Nate confirmed that Warden should use its starting Hobbling tar through shared control even outside a chase. This resolves the remaining condition on [#298](https://github.com/nk3668/ethuathia/pull/298). Only backlog records changed after approval.
- 2026-12-18: A separate trace of all 20 mixed Underfold runs found one Warden tar throw per run and no pursuit give-ups. A Frostbitten sling on seed 19 accounted for all 992 other slows (325 new Chilled applications and 667 refreshes). Party metrics excluded 571 self-slows. Revisit mixed-party wins (18 to 16) in Wave 13, ETH-166. Keep the 200-seed suites on hold and leave Wave 13 unclaimed.
- 2026-12-18: [#298](https://github.com/nk3668/ethuathia/pull/298) merged into `m55-wave-12` at `d5a6768` after [Nate’s confirmation](https://github.com/nk3668/ethuathia/pull/298#issuecomment-7834017889). The final check on `3edd3fd` passed typecheck, lint and 3,767 tests. Verified the remote merge, all five acceptance criteria, the index and epic, then removed the clean ETH-331 worktree. This completes Wave 12. Wave 13 (ETH-166) remains unclaimed for the next session.
