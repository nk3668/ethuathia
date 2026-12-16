---
id: ETH-252
title: "Stratum 6: The Black Fathoms (vast flooded halls, Danger 16 to 21)"
type: content
status: in-progress
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-313, ETH-314, ETH-251, ETH-254]
created: 2026-12-10
updated: 2026-12-16
---

## Summary
Stratum 6 of The Underfold, **The Black Fathoms**: `floor.flooded_vast` (108x54), floors 16 to 21; new families Fathomkin and Tidewrights, all swimmers. Monsters: Anvil crab (`Q`), Needlefin school (`ξ`), Harpooner (`Ψ`), Trench-gulper (`Ω`), Dread-psalmist (`Φ`, Drowning dread fear). Mini-boss: The Tidemarshal (`Ψ`, hits very hard; guard 2 harpooners, 2 psalmists, 1 anvil crab). Deep encounter profile: budget 2.0.

## Why
Part of the second dungeon (ETH-230); see [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawns (thornsower above, oathshield below) and encounter profile from the page.
- [ ] Five new monsters with hint, description and Codex text (the page's glyphs, Greek ones from ETH-254) and Drowning dread as an ability that applies the existing `status.feared` (added in M4 by ETH-199; check that adventurers react to it the way the page expects); the mini-boss with tier 3 loot and the boss mark.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Design note (ETH-314 review): act.tether_wander sends a swimmer pulled outside its room back to Floor-only goals, so swimmers leave the water after a chase. Keep in mind when tuning this stratum's water encounters.
- Trench-gulper stays distinct from the Deepmaw (Nate, 2026-12-15, ETH-314 Q1 B): the gulper is the fast skirmisher at 17+; the Deepmaw (ETH-314, Danger 12 / 17 / 21, already in this stratum's ecology) is the slow brute. ETH-314 left the stratum's `dangerCap` alone (Deepmaw min 12 so it spawns under it); removing the cap is this item's or ETH-315's.
- Page label "231f". Needs the Grove (ETH-251) for its edge spawns. The Floodborn (ETH-314) join its ecology; the Deepmaw is the deep one.
- ETH-313 (Nate, Q4 B, 2026-12-14) already points this stratum at `floor.flooded_vast` (108x54, 35% water). It is unbalanced until this item and ETH-314 land: monsters cannot spawn on water yet (`newMonster` rejects any non-Floor tile, `monsters.ts`).

- Mini-boss placement on flooded floors (ETH-313 review): `combat/miniBoss.ts` searches only dry tiles within `POST_RADIUS` (6) of the down stairs and silently stops when it runs out of tiles, so on a flooded floor a big guard may be cut short. Check the boss guard placement here (or raise `dryPerRoom` for the boss room, or widen the search).

- ETH-315 review (2026-12-15): xi and Xi (Needlefin school, Deepkin Unraveller) and Omega and omega (Trench-gulper, Deepkin Wickhound) will share the Fathoms and differ only by case, so give them a non-colour cue or pick other glyphs at spec time. The Deepkin Vault-shell (beta, HP 62, armor 6, speed 75) nearly duplicates the planned Anvil crab, so differentiate them (stats, behaviour or drop one).
- Deepkin (ETH-315, Nate 2026-12-15): ETH-315 added six shared Deepkin wanderers (family.deepkin) to this stratum's ecology at weight 1 and removed its dangerCap. When you replace the ecology, keep deepkin as a 0.3 edge family (or your own monsters must cover every Danger 16 to 21 with at least 4 drawable); test/content/deepkin.test.ts enforces the coverage. The Deepmaw no longer has the pool to itself.
## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Sizing with Nate: the planned split was to move the feared status out, but `status.feared` already exists (ETH-199), so nothing is left to split. Confirmed size M and ready. If the spec finds adventurers don't respond to feared properly, split that fix out then.
- 2026-12-15: ETH-313 wired `floor.flooded_vast` into this stratum now (Nate, Q4 B); unbalanced until this item and ETH-314 land.
- 2026-12-15: Replanned to M5.5 Wave 5 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 5 (lane A, branch eth-252-black-fathoms off m55-wave-5).
