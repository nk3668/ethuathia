/**
 * Dungeon-exclusive artifacts (ETH-294): named gear that drops only in the dungeon it belongs to.
 *
 * Each is an ordinary `ArtifactDef` with a `dungeon` and `weight: 0`, so the cache roll and the shared drop
 * roll never see it. `minDepth` is the depth gate: it drops only from a monster on a floor at least that
 * deep (the floor's own number, never Danger). `maxDepth` bounds the one seeded drop floor each def gets
 * per run (`src/sim/items/exclusive.ts`) and stays at or below the dungeon's shallowest roll, so the
 * drop floor exists in every run. The Old Delve has four, the Underfold nine in three tiers (floors 7, 13
 * and 19). A future dungeon gets its own pool by naming itself here.
 *
 * Hints name no floor and no depth: an undiscovered Codex entry shows only the hint. Numbers are first
 * guesses, tuned in ETH-166.
 *
 * Six of the Underfold's have a unique effect (ETH-351, `legendary`): three of the nine above and three more,
 * registered last (`legendary.only`), so a run without legendaries rolls the nine as before. Nine more that
 * exist only for their effect (ETH-461), three of them the Old Delve's, are in `legendaryArtifacts.ts`.
 */
import { defineArtifact } from './artifacts';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from './dungeons';

/** The chance a monster of each loot tier carries the exclusive whose drop floor it stands on (Nate, 2026-12-17). Tuned in ETH-166. */
export const EXCLUSIVE_CARRY_CHANCES = { tier1: 0.06, tier2: 0.12, miniBoss: 0.5 } as const;

/** The chance a def's drop floor is one of its dungeon's mini-boss floors (when one lies in its window), else any floor in the window. */
export const EXCLUSIVE_BOSS_FLOOR_SHARE = 0.5;

/** The chance a monster of loot tier `tier` (1 to 3, a stratum mini-boss being 3) carries an exclusive: 0 for tier 0. */
export function exclusiveCarryChance(tier: number): number {
  if (tier >= 3) return EXCLUSIVE_CARRY_CHANCES.miniBoss;
  if (tier === 2) return EXCLUSIVE_CARRY_CHANCES.tier2;
  return tier === 1 ? EXCLUSIVE_CARRY_CHANCES.tier1 : 0;
}

const OLD_DELVE = DUNGEON_OLD_DELVE.id;
const UNDERFOLD = DUNGEON_UNDERFOLD.id;

// The Old Delve: four, windows inside floors 3 to 9.

export const ARTIFACT_SHIFTBELL = defineArtifact({
  id: 'artifact.shiftbell',
  name: 'Shiftbell',
  description: 'The foreman’s mace, rung against the rail to end a shift. Whatever it strikes feels the day was long.',
  hint: 'A foreman’s tool said to lie with whatever guards the stairs.',
  tags: ['weapon'],
  base: 'item.flanged_mace',
  bundle: {
    modifiers: [{ stat: 'damage', op: 'add', value: 1 }],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.hobbled', turns: 2, to: 'other' }] }],
  },
  value: 150,
  minDepth: 4,
  maxDepth: 8,
  weight: 0,
  dungeon: OLD_DELVE,
});

export const ARTIFACT_TALLOWJACK = defineArtifact({
  id: 'artifact.tallowjack',
  name: 'Tallowjack',
  description: 'A miner’s coat soaked in lamp tallow until it turns heat and blows.',
  hint: 'A miner’s coat that something large has taken for its own.',
  tags: ['armor'],
  base: 'item.quilted_jerkin',
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'hp', op: 'add', value: 6 },
      { stat: 'statusResist', op: 'add', value: 15 },
    ],
  },
  value: 130,
  minDepth: 3,
  maxDepth: 7,
  weight: 0,
  dungeon: OLD_DELVE,
});

export const ARTIFACT_PICKWRIGHTS_EYE = defineArtifact({
  id: 'artifact.pickwrights_eye',
  name: 'Pickwright’s Eye',
  description: 'Ground from the lens of the last surveyor’s lamp. It finds the seam in anything.',
  hint: 'A surveyor’s ring, lost in a fight underground.',
  tags: ['jewelry'],
  base: 'item.owl_eye_ring',
  bundle: {
    modifiers: [
      { stat: 'accuracy', op: 'add', value: 3 },
      { stat: 'damage', op: 'add', value: 1 },
    ],
  },
  value: 140,
  minDepth: 6,
  maxDepth: 9,
  weight: 0,
  dungeon: OLD_DELVE,
});

export const ARTIFACT_HAULERS_GRIPS = defineArtifact({
  id: 'artifact.haulers_grips',
  name: 'Haulers’ Grips',
  description: 'Gloves worn through at the palm by a thousand ore-cart ropes. They have never once let go.',
  hint: 'Rope-worn gloves, carried off from the haul-ways.',
  tags: ['armor'],
  base: 'item.grip_gloves',
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 1 },
      { stat: 'armor', op: 'add', value: 1 },
      { stat: 'statusResist', op: 'add', value: 15 },
    ],
  },
  value: 130,
  minDepth: 5,
  maxDepth: 9,
  weight: 0,
  dungeon: OLD_DELVE,
});

// The Underfold, tier I: floors 7 and deeper (the kilns and the stone below the Old Delve's reach).

export const ARTIFACT_FLUEGLASS = defineArtifact({
  id: 'artifact.flueglass',
  name: 'Flueglass',
  description: 'A bead of kiln glass that never cooled. A foe it touches goes on smouldering.',
  hint: 'A glowing bead of glass, said to be worn by the kilns’ keepers.',
  tags: ['jewelry'],
  base: 'item.garnet_signet',
  bundle: {
    modifiers: [{ stat: 'accuracy', op: 'add', value: 2 }],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 3, to: 'other' }] }],
  },
  value: 190,
  minDepth: 7,
  maxDepth: 12,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_CLINKERPLATE = defineArtifact({
  id: 'artifact.clinkerplate',
  name: 'Clinkerplate',
  description: 'Armor beaten from slag by a smith who wanted something to hold.',
  hint: 'Slag-black mail that rings when it is struck.',
  tags: ['armor'],
  base: 'item.riveted_mail',
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 3 },
      { stat: 'hp', op: 'add', value: 10 },
    ],
  },
  legendary: {
    text: 'Struck while below 40% HP, its wearer gains a Ward of 5 for 3 turns.',
    gearPoints: 5,
    bundle: { triggers: [{ on: 'trigger.struck', belowHpPct: 40, effects: [{ kind: 'ward', amount: 5, turns: 3 }] }] },
    line: '{name}’s Clinkerplate rings, and the slag closes over the wound.',
  },
  value: 210,
  minDepth: 7,
  maxDepth: 12,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_BELLOWS_LID = defineArtifact({
  id: 'artifact.bellows_lid',
  name: 'Bellows-Lid',
  description: 'The iron lid of a kiln bellows, still warm on the inside. Blows that land on it come back hotter.',
  hint: 'A round iron lid, warm to the touch.',
  tags: ['armor'],
  base: 'item.round_shield',
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'statusResist', op: 'add', value: 10 },
    ],
    triggers: [{ on: 'trigger.struck', adjacentOnly: true, effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2, to: 'other' }] }],
  },
  value: 200,
  minDepth: 7,
  maxDepth: 12,
  weight: 0,
  dungeon: UNDERFOLD,
});

// Tier II: floors 13 and deeper (the catacombs and the grove).

export const ARTIFACT_SALTCUT = defineArtifact({
  id: 'artifact.saltcut',
  name: 'Saltcut',
  description: 'Kept dry in a niche for a thousand years; it has never needed sharpening. Its cuts do not close.',
  hint: 'A blade kept in a niche, still bright.',
  tags: ['weapon'],
  base: 'item.arming_sword',
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 5 },
      { stat: 'accuracy', op: 'add', value: 3 },
    ],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 4, to: 'other' }] }],
  },
  enchant: 2,
  value: 290,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_ROOTBOUND_CUIRASS = defineArtifact({
  id: 'artifact.rootbound_cuirass',
  name: 'Rootbound Cuirass',
  description: 'Wood that grew into the plate and stayed. Each blow it takes wakes a slow mending.',
  hint: 'A breastplate with living wood grown through it.',
  tags: ['armor'],
  base: 'item.forged_breastplate',
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 5 },
      { stat: 'hp', op: 'add', value: 22 },
      { stat: 'statusResist', op: 'add', value: 12 },
    ],
    triggers: [{ on: 'trigger.struck', effects: [{ kind: 'applyStatus', status: 'status.regenerating', turns: 3, to: 'self' }] }],
  },
  enchant: 2,
  value: 310,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_SAPDRAWN = defineArtifact({
  id: 'artifact.sapdrawn',
  name: 'Sapdrawn',
  description: 'Strung with something that was not made to be a string. Arrows loosed from it carry the taste of the grove.',
  hint: 'A bow strung with something that is not gut.',
  tags: ['weapon'],
  base: 'item.recurve_shortbow',
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 5 },
      { stat: 'accuracy', op: 'add', value: 3 },
    ],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.poisoned', turns: 4, to: 'other' }] }],
  },
  enchant: 2,
  value: 280,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

// Tier III: floors 19 and deeper (the fathoms and the court).

export const ARTIFACT_TIDEWRIGHTS_CROWN = defineArtifact({
  id: 'artifact.tidewrights_crown',
  name: 'Tidewright’s Crown',
  description: 'A lead-weighted circlet. Whoever wore it drowned on purpose.',
  hint: 'A heavy circlet that is always damp.',
  tags: ['armor'],
  base: 'item.iron_cap',
  bundle: {
    modifiers: [
      { stat: 'statusResist', op: 'add', value: 25 },
      { stat: 'mp', op: 'add', value: 12 },
      { stat: 'armor', op: 'add', value: 3 },
      { stat: 'hp', op: 'add', value: 12 },
    ],
  },
  legendary: {
    text: 'When its wearer kills, every running cooldown drops by 2 turns and 3 MP returns.',
    gearPoints: 6,
    bundle: { triggers: [{ on: 'trigger.kill', effects: [{ kind: 'cutCooldowns', turns: 2 }, { kind: 'restoreMp', amount: 3 }] }] },
  },
  enchant: 2,
  value: 340,
  minDepth: 19,
  maxDepth: 21,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_OATHLESS = defineArtifact({
  id: 'artifact.oathless',
  name: 'Oathless',
  description: 'The Court’s blade, from a knight who broke the vow it was made for. It still drinks a little for whoever holds it.',
  hint: 'A knight’s sword that was never given back.',
  tags: ['weapon'],
  base: 'item.longsword',
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 6 },
      { stat: 'accuracy', op: 'add', value: 3 },
    ],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'heal', amount: 2 }] }],
  },
  enchant: 2,
  value: 390,
  minDepth: 19,
  maxDepth: 21,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_HUSHCORD = defineArtifact({
  id: 'artifact.hushcord',
  name: 'Hushcord',
  description: 'A cord knotted by the Court’s sealers, one knot per forbidden word. Its wearer is hard to find in the dark.',
  hint: 'A knotted cord of unknown make.',
  tags: ['jewelry'],
  base: 'item.knotwork_pendant',
  bundle: {
    modifiers: [
      { stat: 'evasion', op: 'add', value: 5 },
      { stat: 'statusResist', op: 'add', value: 20 },
      { stat: 'hp', op: 'add', value: 16 },
      { stat: 'mp', op: 'add', value: 6 },
    ],
  },
  legendary: {
    text: 'Once per run, a blow that would kill its wearer leaves them at 50% HP. The save goes with the cord, not the wearer.',
    gearPoints: 12,
    fatalSave: { hpShare: 0.5 },
  },
  enchant: 2,
  value: 330,
  minDepth: 19,
  maxDepth: 21,
  weight: 0,
  dungeon: UNDERFOLD,
});

// The legendary three (ETH-351). Registered last: `rollExclusive` takes the first that hits, so they move none of the others.

export const ARTIFACT_CINDERFORK = defineArtifact({
  id: 'artifact.cinderfork',
  name: 'Cinderfork',
  description: 'An axe split along its edge by the heat that made it. The two tongues of the blade never agree on where to stop.',
  hint: 'An axe with a forked, blackened edge.',
  tags: ['weapon'],
  base: 'item.bearded_axe',
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] },
  legendary: {
    only: true,
    text: 'A hit also deals 3 damage to one other foe beside the target.',
    gearPoints: 8,
    bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'arc', amount: 3 }] }] },
    line: '{name}’s Cinderfork forks across to {other}.',
  },
  value: 220,
  minDepth: 7,
  maxDepth: 12,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_MUSTER_BOARD = defineArtifact({
  id: 'artifact.muster_board',
  name: 'Muster-Board',
  description: 'A shield with a shift roster scratched into its back. Most of the names are struck through; the rest still answer.',
  hint: 'A shield with names cut into the back of it.',
  tags: ['armor'],
  base: 'item.banded_shield',
  bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 8 }] },
  legendary: {
    only: true,
    text: 'When its wearer kills, they and the allies beside them gain a Ward of 6 for 3 turns.',
    gearPoints: 7,
    bundle: {
      triggers: [{ on: 'trigger.kill', effects: [{ kind: 'ward', amount: 6, turns: 3, alliesWithin: 1 }] }],
    },
    line: '{name} raises the Muster-Board, and its Ward goes up.',
  },
  value: 260,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_SHORT_STRAW = defineArtifact({
  id: 'artifact.short_straw',
  name: 'The Short Straw',
  description: 'A ring twisted from a bent brass pin. Whoever drew it was the one sent to finish the job.',
  hint: 'A crooked ring of brass, smaller than it looks.',
  tags: ['jewelry'],
  base: 'item.copper_band',
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 2 }] },
  legendary: {
    only: true,
    text: 'Its wearer’s blows and abilities deal 50% more damage to foes below 35% HP.',
    gearPoints: 8,
    bundle: { conditional: [{ stat: 'damage', op: 'mul', value: 1.5, when: [{ kind: 'hpBelow', pct: 35 }], abilities: 'all' }] },
  },
  value: 250,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});
