/**
 * The Underfold's seven strata (ETH-230), as placeholders: ecologies from existing monster families, the
 * page's stratum ids and names, a placeholder floor size each (the Cisterns and the Fathoms already use the flooded floor types, ETH-313), and the page's starting encounter
 * profile (for ETH-166 to tune). The Warren (ETH-138) and the Kilns (ETH-139) are already replaced in place. The theme items (ETH-137 to ETH-140, ETH-251 to ETH-253) replace each
 * stratum's ecology, floor type, mini-boss and encounters in place; ETH-251 and ETH-315 took the placeholder `dangerCap` off strata 5 to 7.
 * Design: docs/design/m55-deep.html.
 */
import { CHART_BELL_LEDGER, CHART_CHAMPION_WRIT, CHART_GLASSBLOWER, CHART_LAST_PAGE, CHART_QUENCH_STAMP, CHART_ROOTWARDEN, CHART_STRONGROOM } from './charts';
import type { DungeonEncounterProfile } from './dungeons';
import { FLOOR_FLOODED, FLOOR_FLOODED_VAST } from './floors';
import { defineStratum } from './strata';

function deepEncounters(
  budgetMul: number,
  rampMax: number,
  sleepChance: number,
  oodChance: number,
  minDanger = 4,
  rampBase = 0.12,
): DungeonEncounterProfile {
  return {
    budgetMul,
    templateRamp: { minDanger, base: rampBase, perDanger: 0.03, max: rampMax },
    ood: { minDanger, chance: oodChance, boost: 2 },
    sleepChance,
  };
}

export const STRATUM_MYCELIAL_WARREN = defineStratum({
  id: 'stratum.mycelial_warren',
  name: 'The Mycelial Warren',
  description: 'Soft light and softer footing: a warren of fungus beds, moss and burrows under the old workings.',
  hint: 'Pale light and soft footing at the top of the Underfold.',
  tags: ['stratum'],
  // The page's Cisterns foreshadow: the mire toad (Danger 1 to 5) drifts up from below at 0.3 by monster key, so no other Bogkin leaks in.
  ecology: {
    allowTags: ['fungi', 'mossfolk', 'vermin', 'mire_toad'],
    tagWeights: { fungi: 1.5, mossfolk: 1.5, vermin: 1.5, mire_toad: 0.3 },
  },
  floorType: 'floor.caves',
  sporeShare: 0.1,
  lostChart: CHART_ROOTWARDEN.id,
  miniBoss: {
    monster: 'monster.elder_brightcap',
    guards: [
      { monster: 'monster.spore_puff', count: { min: 4, max: 6 } },
      { monster: 'monster.dustcap', count: { min: 1, max: 2 } },
    ],
  },
  encounters: deepEncounters(1.5, 0.35, 0.25, 0.06),
});

export const STRATUM_DROWNED_CISTERNS = defineStratum({
  id: 'stratum.drowned_cisterns',
  name: 'The Drowned Cisterns',
  description: 'Cut stone under a slow black tide. Something is always moving just under the surface.',
  hint: 'Cut stone halls half under black water.',
  tags: ['stratum'],
  ecology: {
    // The two shallow Floodborn by monster key, not the family: the Deepmaw (to Danger 21) would match the
    // return surge's deep Danger window here (ETH-314 review).
    // moss_tender is the page's edge spawn from above; the Sluice-eel and Basin snapper join through bogkin (ETH-137).
    allowTags: ['bogkin', 'vermin', 'tunnel_beasts', 'silt_lamprey', 'reedwhip', 'moss_tender'],
    tagWeights: { bogkin: 1.5, vermin: 1.5, tunnel_beasts: 1.5, silt_lamprey: 1.5, reedwhip: 1.5, moss_tender: 0.3 },
  },
  floorType: FLOOR_FLOODED.id,
  lostChart: CHART_GLASSBLOWER.id,
  miniBoss: {
    monster: 'monster.sump_matron',
    guards: [
      { monster: 'monster.mire_toad', count: { min: 3, max: 4 } },
      { monster: 'monster.tarn_spitter', count: { min: 1, max: 2 } },
    ],
  },
  encounters: deepEncounters(1.65, 0.45, 0.22, 0.06),
});

export const STRATUM_ASH_KILNS = defineStratum({
  id: 'stratum.ash_kilns',
  name: 'The Ash Kilns',
  description: 'Small hot rooms packed behind thick walls, where armored fighters hold every door.',
  hint: 'Close, hot rooms and heavy doors.',
  tags: ['stratum'],
  // The Old Delve's Delvers, Constructs and Giants by family key; the stoker and the flue join through them (ETH-139).
  // Cured husk and grave-sexton edge in from below (ETH-166) so Danger 13–14 in Kilns always has a deep pool.
  ecology: {
    allowTags: ['delvers', 'constructs', 'giants', 'cured_husk', 'grave_sexton'],
    tagWeights: { delvers: 1.5, constructs: 1.5, giants: 1.5, cured_husk: 0.3, grave_sexton: 0.3 },
  },
  floorType: 'floor.fortress',
  lostChart: CHART_BELL_LEDGER.id,
  miniBoss: {
    monster: 'monster.kilnmaster_orsolt',
    guards: [
      { monster: 'monster.cinder_flue', count: { min: 2, max: 2 } },
      { monster: 'monster.kiln_stoker', count: { min: 1, max: 2 } },
      { monster: 'monster.clinker_automaton', count: { min: 1, max: 1 } },
    ],
  },
  encounters: deepEncounters(1.8, 0.5, 0.22, 0.06),
});

/**
 * The Ash Kilns' alternate (ETH-415): the Larderkin, with Saltbound and Giants. It takes the Kilns'
 * encounter settings, length, Danger and Lost Chart, and like them pays nothing on arrival.
 */
export const STRATUM_RIME_LARDERS = defineStratum({
  id: 'stratum.rime_larders',
  name: 'The Rime Larders',
  description: 'Cold stores for a garrison nobody remembers. The meat is still hanging, and some of it is still owed to someone.',
  hint: 'A breath of cold from a passage that should be warm.',
  tags: ['stratum'],
  ecology: {
    allowTags: ['larderkin', 'saltbound', 'giants'],
    tagWeights: { larderkin: 2, saltbound: 1, giants: 1 },
  },
  floorType: 'floor.fortress',
  lostChart: CHART_BELL_LEDGER.id,
  miniBoss: {
    monster: 'monster.provisioner',
    guards: [
      { monster: 'monster.hookhand', count: { min: 2, max: 3 } },
      { monster: 'monster.brinewife', count: { min: 1, max: 1 } },
    ],
  },
  encounters: deepEncounters(1.8, 0.5, 0.22, 0.06),
});

export const STRATUM_SALT_CATACOMBS = defineStratum({
  id: 'stratum.salt_catacombs',
  name: 'The Salt Catacombs',
  description: 'The dead were cured in brine and stacked in niches, and keepers still walk the aisles with censers.',
  hint: 'Long aisles of brine-cured dead.',
  tags: ['stratum'],
  // Edge spawns: basalt_giant and kiln_stoker (above, ETH-139) and barkreaver (below, ETH-251).
  // The weeping shade and grave cantor are restless dead who wander in from the older graves (ETH-321): floor 10 had
  // only two drawable monsters before them.
  ecology: {
    allowTags: ['saltbound', 'sextons', 'basalt_giant', 'kiln_stoker', 'barkreaver', 'weeping_shade', 'grave_cantor'],
    tagWeights: { saltbound: 1.5, sextons: 1.5, basalt_giant: 0.3, kiln_stoker: 0.3, barkreaver: 0.3, weeping_shade: 0.3, grave_cantor: 0.3 },
  },
  floorType: 'floor.halls_wide',
  arrivalFragments: 4,
  lostChart: CHART_STRONGROOM.id,
  miniBoss: {
    monster: 'monster.reliquarian',
    guards: [
      { monster: 'monster.cured_husk', count: { min: 2, max: 2 } },
      { monster: 'monster.thurifer', count: { min: 2, max: 2 } },
      { monster: 'monster.grave_sexton', count: { min: 1, max: 1 } },
    ],
  },
  encounters: deepEncounters(1.55, 0.5, 0.2, 0.06),
});

export const STRATUM_PETRIFIED_GROVE = defineStratum({
  id: 'stratum.petrified_grove',
  name: 'The Petrified Grove',
  description: 'A forest turned to stone and still growing, slow wood-folk among the roots and things that drink from them.',
  hint: 'Stone trunks and a roof of roots.',
  tags: ['stratum'],
  // The page's edge spawns: grave_sexton (from above) and anvil_crab (below, ETH-252).
  ecology: {
    allowTags: ['rootkin', 'sapfeeders', 'grave_sexton', 'anvil_crab', 'deepkin'],
    tagWeights: { rootkin: 1.5, sapfeeders: 1.5, grave_sexton: 0.3, anvil_crab: 0.3, deepkin: 0.3 },
  },
  floorType: 'floor.caves_vast',
  arrivalFragments: 6,
  lostChart: CHART_LAST_PAGE.id,
  miniBoss: {
    monster: 'monster.old_ironbole',
    guards: [
      { monster: 'monster.barkreaver', count: { min: 2, max: 2 } },
      { monster: 'monster.thornsower', count: { min: 2, max: 2 } },
    ],
  },
  encounters: deepEncounters(1.48, 0.58, 0.18, 0.07),
});

/**
 * The Petrified Grove's alternate (ETH-416): the Duskwings, with Sapfeeders and Deepkin. It takes the Grove's
 * floor type, encounter settings, length, Danger, arrival pay and Lost Chart.
 */
export const STRATUM_PALE_ORCHARD = defineStratum({
  id: 'stratum.pale_orchard',
  name: 'The Pale Orchard',
  description: 'Trees that fruit without light. The moths keep them, and the fruit is not for the party.',
  hint: 'A sweet, stale smell, and pale shapes hanging in the dark.',
  tags: ['stratum'],
  ecology: {
    allowTags: ['duskwings', 'sapfeeders', 'deepkin'],
    tagWeights: { duskwings: 2, sapfeeders: 1, deepkin: 1 },
  },
  floorType: 'floor.caves_vast',
  arrivalFragments: 6,
  lostChart: CHART_LAST_PAGE.id,
  miniBoss: {
    monster: 'monster.orchard_queen',
    guards: [
      { monster: 'monster.husk_nurse', count: { min: 1, max: 1 } },
      { monster: 'monster.orchard_drover', count: { min: 1, max: 1 } },
    ],
  },
  encounters: deepEncounters(1.48, 0.58, 0.18, 0.07),
});

export const STRATUM_BLACK_FATHOMS = defineStratum({
  id: 'stratum.black_fathoms',
  name: 'The Black Fathoms',
  description: 'A whole level under a lake whose surface never lifts. Half the floor is water.',
  hint: 'Drowned halls under a still black lake.',
  tags: ['stratum'],
  // Edge spawns: thornsower (above), oathshield (below, ETH-253) and deepkin. The Deepmaw rides in on floodborn.
  ecology: {
    allowTags: ['fathomkin', 'tidewrights', 'floodborn', 'thornsower', 'oathshield', 'deepkin'],
    tagWeights: { fathomkin: 1.5, tidewrights: 1.5, floodborn: 1, thornsower: 0.3, oathshield: 0.3, deepkin: 0.3 },
  },
  floorType: FLOOR_FLOODED_VAST.id,
  arrivalFragments: 8,
  lostChart: CHART_QUENCH_STAMP.id,
  miniBoss: {
    monster: 'monster.tidemarshal',
    guards: [
      { monster: 'monster.harpooner', count: { min: 2, max: 2 } },
      { monster: 'monster.dread_psalmist', count: { min: 2, max: 2 } },
      { monster: 'monster.anvil_crab', count: { min: 1, max: 1 } },
    ],
  },
  encounters: deepEncounters(1.7, 0.65, 0.15, 0.08),
});

export const STRATUM_HOLLOW_COURT = defineStratum({
  id: 'stratum.hollow_court',
  name: 'The Hollow Court',
  description: 'A sealed order of zealots and the dark they keep. The relic lies on its last floor.',
  hint: 'A sealed court of cold halls at the very bottom.',
  tags: ['stratum'],
  // Edge spawns: harpooner (from above) and the Deepkin wanderers (ETH-315); the Oathshield also reaches the Fathoms (ETH-253).
  ecology: {
    allowTags: ['sworn', 'umbral', 'harpooner', 'deepkin'],
    tagWeights: { sworn: 1.5, umbral: 1.5, harpooner: 0.3, deepkin: 0.3 },
  },
  floorType: 'floor.fortress_vast',
  arrivalFragments: 12,
  lostChart: CHART_CHAMPION_WRIT.id,
  miniBoss: {
    monster: 'monster.unsworn_castellan',
    guards: [
      { monster: 'monster.oathshield', count: { min: 2, max: 2 } },
      { monster: 'monster.vow_keeper', count: { min: 2, max: 2 } },
      { monster: 'monster.oathblade', count: { min: 1, max: 1 } },
    ],
  },
  encounters: deepEncounters(2.05, 0.75, 0.12, 0.09),
});
