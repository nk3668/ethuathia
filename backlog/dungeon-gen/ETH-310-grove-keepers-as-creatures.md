---
id: ETH-310
title: Turn the Elder Grove keepers into neutral or friendly creatures
type: feature
status: done
assignee: codex
priority: P2
milestone: M6
epic: dungeon-gen
size: M
depends_on: [ETH-305]
created: 2026-12-14
updated: 2026-12-27
---

## Summary

Give the Elder Grove two or three friendly creatures that venture from the sheltered clearing, fight the Grove's predators and can be protected by the party. A surviving keeper can still give the Grove's full one-time offer.

## Why

Nate (2026-12-14) asked to start with scenery in ETH-305 and make the keepers creatures in M6. The ring gives the party a place to fight alongside them, and the willow curtain gives wounded keepers and adventurers somewhere safe to retreat.

## Approved spec

### Entry, movement and allegiance

- When the Grove joins its floor, place two or three living keepers on distinct walkable tiles in the clearing, away from the willow curtain. Derive their count and placement from the run seed and Grove floor. Keep the sealed plan, predator rolls and other RNG streams identical before the gate opens. The existing chart, appearance rate and entrance rules still apply.
- Before the first living `state.party` member reaches the joined Grove's `section.area`, keepers stay in the clearing. Latch activation on physical entry whether an idle or possessed member moves, swaps, is pushed or blinks inside. Opening the root gate, reaching the approach tunnel, seeing or mapping the Grove, and marking an AI visit `inside` do not activate them. Use `floors/ambush.ts` as the precedent for a post-action position check. `sectionVisit.ts` can emit `sectionEntered` as soon as the gate opens, and `openedSectionTest` includes the gate and tunnel.
- Activated keepers can patrol the ring, strike or approach visible hostile creatures there, and retreat through the willow curtain into the clearing. They stay on their Grove floor, inside the section, even when the party moves on. They never pursue adventurers. Use deterministic waypoints and tie breaks, ordinary actor occupancy, and a path grid that admits keepers through their curtain. A keeper must yield or accept a legal swap so an adventurer can pass the only opening. Keepers neither share adventurer tiles nor send the party into the ring on an escort objective.
- Use the existing `party` combat faction for keepers, outside `state.party`. The existing factions remain `party`, `monster` and `neutral`. Monsters and party-side actors oppose each other, and neutrals stay non-hostile. Audit faction and membership checks separately. Party-only control, perception, tactics orders, gear, party-wide encounter rewards, stairs, wipe, run metrics and roster continue to use actual members. Keepers use their own limited AI and local knowledge. ETH-123 and ETH-125 can reuse the side and membership distinction for companions and ghosts, with their own AI, floor travel and kill-credit rules.
- Keep the clearing safe under the ETH-305 curtain rules. Hostiles can reach an exposed keeper on the opening tile where existing sight and reach allow it. They cannot stand on that tile, move or be placed in the clearing, or attack into the clearing across the curtain. Audit `shelter.ts`, `stepBlocker`, `floorPathGrid`, all displacement and placement paths, and `floors.shelter`. Preserve the curtain's two-way sight blocking and the existing ranged and zone tests.

### Combat, tactics and rewards

- Monster aggro can select a living, reachable or targetable keeper under normal sight, range and attack rules. A keeper can strike monsters in the ring. Enemy checks must agree across bump and direct attacks, ranged attacks, cast and throw, AI, and target previews. Reject party-inflicted harm to keepers at execution too, including damaging and harmful status effects, displacement, splash, on-hit effects and ground zones with an `allies` or `both` mask. Preserve source ownership for delayed effects after the adventurer leaves or falls. Check party-attributed trap or hazard harm. Keep the guard scoped to keeper safety so existing adventurer and neutral behavior stays compatible.
- `Protect allies` chooses a legal candidate threatening another living party member first, then one threatening a living keeper, then the existing fallback. Use the current aim and proximity rules for party threats, require observable keeper involvement and a valid threat across the ring or curtain, and preserve tie breaks. Cover attack, approach and any ranged target selection that uses this focus. A hidden keeper's movement or survival cannot change party decisions or trace text.
- Keepers never earn adventurer progression or credit a kill to the party. Keeper kills, including routed or delayed damage, must yield no party kill count, bounty credit, XP, Trophies, Mastery or kill award. Audit `death.ts`, `track.kills`, XP, kill triggers, bounty matchers and the ETH-308 marked prize, which currently pays on any death. Keep normal death and removal behavior, including corpses and what a monster already carries, separate from kill awards. Existing ETH-026 Slay contracts track the foe's death itself and do not assign a party kill when somebody else deals the blow.
- Keep the ETH-116 `encounter.grove_keepers` outcome and one shared use per Grove. An eligible living keeper gives the full benefit to one claim, regardless of casualties. The offer fully heals every living party member on the floor, places two mending draughts and two foods beside the claim, and awards five Chart Fragments. If all keepers die before the claim, the offer is lost. A death after the claim does not remove items or undo the grant. Resolve and revalidate the provider at execution so a queued greeting against a fallen or displaced keeper cannot consume or duplicate the offer. Cautious and Reckless still pick up what they want, can carry and can reach from the actual claim site before leaving.
- Give visible keepers a distinct moving glyph and a friendly label in inspection and targeting. Keep them out of foe lists, adventurer cards, monster sighting and adventurer near-death highlights. Reuse party visibility for the map and for witness checks on keeper exchanges of blows, deaths and related map effects. Keep live keeper count, travel, harm and offer availability out of map memory, encounter previews, Codex discoveries, events and log text until observed. Party AI can use a visible provider and ordinary known terrain, and can discover a moved or absent provider through observation. It must neither path to unseen current positions nor leave early because of an unseen death. Explain witnessed falls and why a known offer can no longer be received when the party can tell.

### Approved choices

- **Where to greet.** Recommend greeting any visible adjacent living keeper through the existing `interact` action, with one shared encounter state and a remembered claim location. The player can claim in the ring or clearing, and one keeper moving or dying cannot strand the offer. Keep `sectionReward.ts`, `sectionVerdict.ts` and `collectReward` in charge of the visit and item pickup. A fixed welcome spot would keep the old route but would need the keeper to return before greeting. That adds waiting and a risk of a blocked visit. Keep the old encounter and Codex IDs for saved discoveries.
- **Predator pressure.** Recommend simple melee, modest threat relative to a same-floor predator, and retreat at the existing baseline flee threshold. Once a keeper retreats, let it stay sheltered until the entrance is clear and the party is still in the Grove. When the party leaves, have survivors return to shelter when they can. Permanently retreating after the first wound would shorten their role in a fight. Fighting until death would make surviving keepers depend more on the first patrol contact. Keep predator budgets and the offer amounts at their ETH-305 values.
- **Friendly support.** Recommend letting ordinary beneficial effects that already target living combat allies reach visible keepers and keeping member-only healing, resurrection and support restricted to adventurers. An alternative is limiting the relationship to combat protection and excluding keepers from all party heals or buffs, which requires separate targeting labels.

### Save and documentation impact

Bump `STATE_VERSION` for the keeper role and per-Grove activation and offer state, and add the next migration in `serialize.ts` and `migrate.ts` as needed. Rebase the migration if ETH-225 bumps the same version. Recommend preserving the legacy static offer on already-joined Groves in migrated runs, including its spent state and memory, while unopened Groves can add keepers through the new join path. A retroactive spawn would require reconstructing entry and choosing free spots mid-visit. Store the new Grove marker separately from its live keeper count so a Grove with no survivors cannot revert to the old scenery. Verify deterministic continuation with keepers sheltered, active, partly lost, all lost and after redemption. Keep the profile shape compatible through the same encounter/Codex IDs. Version and migrate any profile slice whose stored shape changes.

Update the Grove chart, encounter and `Protect allies` Codex/tooltip wording, log text, `GAME-DESIGN.md`, `VISUAL-DESIGN.md`, `DIFFICULTY_PHILOSOPHY.md` and the relevant architecture sections. The scope is the Elder Grove and reusable faction checks. Companion lifecycle, ghosts and new rewards are separate items.

## Acceptance criteria

- [x] Fixed seeds cover two and three keepers and both Grove orientations. Gate opening, mapping and visiting the tunnel leave keepers sheltered. A living adventurer's actual entry activates them once, including manual control and movement by another actor. Keepers patrol, fight, yield at chokepoints and retreat without blocking a living party's visit, exit or stairs.
- [x] Hand-built combat cases cover visible keeper aggro, all three factions, the curtain's two-way LOS and hostile exclusion for pathing, spawn, forced movement and zones. Party bump, shot, cast, splash and delayed or forced damage cannot harm keepers. Monster damage can defeat them in the ring.
- [x] Mixed-target tests prove Protect allies ranks party threats first, then visible keeper threats, then the existing fallback. Tests verify the enemy list, map, log, Codex, targeting preview and AI do not disclose unseen keepers or actions. A visible keeper is identified as friendly.
- [x] The party can claim once with any one survivor, after others fall, and gets the same heal, drops and five Fragments in every valid case. Cover stale targets, no survivors, return visits, full packs, Cautious and Reckless collection, and deaths after the offer was claimed.
- [x] A keeper kill does not advance a matching kill bounty or award any party kill credit. Verify death/removal, marked-prize behavior and a normal adventurer finishing blow. Keepers do not affect party membership, party wipe, roster or stairs.

### Implementation checks

Round-trip and old-state migration tests cover sealed and opened Groves, spent and lost outcomes, RNG, and keeper activation. After implementation, run `npm run check`, the paired 20-seed T0 with Grove access unowned and a 20-seed Grove-on smoke per the wave cap. Record any version-only hash difference separately from gameplay differences, plus any stuck visits, pathing or economy deltas.

## Log
- 2026-12-14: Created from the M5.5 review with Nate.
- 2026-12-25: Nate kept this in M6. M6 wave 7, beside ETH-225 (Nate approved the wave plan).
- 2026-12-26: Codex claimed ETH-310 for specifications in M6 wave 7 (ETH-225 and ETH-310), branch `eth-310` in `.claude/worktrees/eth-310` from and into `m6-wave-7`. Nate chose one independent review on the combined wave PR. Spec approval pending.
- 2026-12-26: Nate chose two or three friendly keepers. Once the party enters the Grove, they can leave shelter and fight monsters. The party cannot harm them. Protect allies puts adventurers first. Any survivor preserves the full offer.
- 2026-12-26: Drafted the ETH-310 spec for Nate's approval. Peer review is High for faction targeting, AI/pathing, hidden-state exposure and run-state migration. Nate chose one independent review for the combined M6 wave 7 PR covering ETH-225 and ETH-310.
- 2026-12-27: Nate approved the full spec and recommendations for implementation.
- 2026-12-27: Implementation self-review restricted Last Bastion to adventurers, aligned zone-cast reports with keeper visibility at the curtain, and labeled visible keepers friendly in the targeting HUD. Typecheck, lint and 175 focused tests across 11 files passed, covering the Grove, encounter rewards, combat abilities, targeting, Cartographer text and chronicle fixtures.
- 2026-12-27: A clean `npm run check` with two Vitest workers passed typecheck, lint and all 6,507 tests across 479 files. The earlier run started before the Last Bastion fix and reproduced that regression alone.
- 2026-12-27: All 20 Old Delve hashes matched 3f28c728 with Grove access unowned and versions aligned. In 20 progressed Reckless runs with all Reaches placed and only the Grove open, ten Groves were entered and all ten offers claimed. Edge showed two visible keepers and a friendly tile label on a staged Grove. No console errors. Extended checks remain deferred.
- 2026-12-27: Self-review of [#441](https://github.com/nk3668/ethuathia/pull/441) at 802ff51 against 3f28c728. Checked keeper AI, faction and roster separation, hidden events, hostile and friendly effects, the shared offer and legacy Groves. No new item blockers, review threads or CI checks. Wave integration must preserve both migrations and both event hooks in step.ts. Independent review awaits the combined PR.
- 2026-12-27: The Wave 7 review now covers ETH-310 alone. ETH-225 is held separately in draft #443. The keeper migration remains version 76.
- 2026-12-27: Self-reviewed [Wave 7 #444](https://github.com/nk3668/ethuathia/pull/444) at 62780715 against 22db7a17. All changes outside the backlog match the tested #441 diff. Content validation passed. No new findings, comments, threads or hosted checks. #441 landed on the wave at d89a70e8 and its clean worktree was removed. Independent review and approval from Nate remain pending before merging to main.
- 2026-12-27: Nate waived independent review of [Wave 7 #444](https://github.com/nk3668/ethuathia/pull/444) and authorized merging to main. The keeper changes passed typecheck, lint and 6,507 tests at 655def78. Extended runs remain deferred. ETH-225 stays on hold outside the wave. Before Wave 8 (ETH-141 and ETH-105), revisit the ETH-141 dependency on ETH-225.
