/**
 * Legendary artifacts (ETH-461): nine dungeon exclusives that exist only for their unique effect, three in the Old
 * Delve and six in the Underfold. All are `legendary.only`, so a run without legendaries has none of them. They are
 * registered after `exclusiveArtifacts.ts`: `rollExclusive` takes the first that hits, so they move none of the
 * others' rolls.
 *
 * As there, hints name no floor and no depth, plain stats stay below the others of the tier, and numbers are first
 * guesses, tuned later.
 */
import { defineArtifact } from './artifacts';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD } from './dungeons';

const OLD_DELVE = DUNGEON_OLD_DELVE.id;
const UNDERFOLD = DUNGEON_UNDERFOLD.id;

// The Old Delve.

export const ARTIFACT_QUITTING_TIME = defineArtifact({
  id: 'artifact.quitting_time',
  name: 'Quitting Time',
  description: 'A short blade a miner kept for the walk home. Whoever finishes a job with it breathes a little easier.',
  hint: 'A short blade with a handle worn pale by one grip.',
  tags: ['weapon'],
  base: 'item.trail_dirk',
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] },
  legendary: {
    only: true,
    text: 'When its wearer kills, they heal 5 HP.',
    gearPoints: 6,
    bundle: { triggers: [{ on: 'trigger.kill', effects: [{ kind: 'heal', amount: 5 }] }] },
  },
  value: 110,
  minDepth: 4,
  maxDepth: 7,
  weight: 0,
  dungeon: OLD_DELVE,
});

export const ARTIFACT_EMBERWICK = defineArtifact({
  id: 'artifact.emberwick',
  name: 'Emberwick',
  description: 'A stave with a coal bedded in its crown. The coal brightens near anything already hurting.',
  hint: 'A stave with a live coal set in its head.',
  tags: ['weapon'],
  base: 'item.ironshod_staff',
  bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 4 }] },
  legendary: {
    only: true,
    text: 'Its wearer’s blows and abilities deal 30% more damage to Burning, Bleeding or Poisoned foes. Damage over time and harmful ground get nothing extra.',
    gearPoints: 7,
    bundle: {
      conditional: [
        { stat: 'damage', op: 'mul', value: 1.3, when: [{ kind: 'status', statuses: ['status.burning', 'status.bleeding', 'status.poisoned'] }], abilities: 'all' },
      ],
    },
  },
  value: 130,
  minDepth: 4,
  maxDepth: 8,
  weight: 0,
  dungeon: OLD_DELVE,
});

export const ARTIFACT_CANDLEMOTHER = defineArtifact({
  id: 'artifact.candlemother',
  name: 'Candlemother',
  description: 'A stone rubbed smooth by someone who sat up with the sick. It is warmest when things are worst.',
  hint: 'A warm stone that smells faintly of candle wax.',
  tags: ['jewelry'],
  base: 'item.hearthstone_amulet',
  bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 4 }] },
  legendary: {
    only: true,
    healersOnly: true,
    text: 'When its wearer casts an ability that restores HP at once, anyone below 40% HP gets 40% more from it. Healing over time and healing ground get nothing extra.',
    gearPoints: 6,
    bundle: { conditional: [{ stat: 'healing', op: 'mul', value: 1.4, when: [{ kind: 'hpBelow', pct: 40 }], abilities: 'all' }] },
  },
  value: 130,
  minDepth: 5,
  maxDepth: 9,
  weight: 0,
  dungeon: OLD_DELVE,
});

// The Underfold.

export const ARTIFACT_TRIPWRIGHTS_GLOVES = defineArtifact({
  id: 'artifact.tripwrights_gloves',
  name: 'Tripwright’s Gloves',
  description: 'The gloves of someone who set snares for a living and meant to keep all their fingers.',
  hint: 'Stiff gloves, scarred all over and never torn.',
  tags: ['armor'],
  base: 'item.grip_gloves',
  bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 1 }] },
  legendary: {
    only: true,
    text: 'Traps its wearer sets off do nothing to them. The trap is still used up, and a clatter line still wakes what is near.',
    gearPoints: 4,
    trapProof: true,
    line: '{name}’s Tripwright’s Gloves turn the trap aside: {name} takes nothing from it.',
  },
  value: 200,
  minDepth: 7,
  maxDepth: 12,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_ARMS_LENGTH = defineArtifact({
  id: 'artifact.arms_length',
  name: 'Arm’s Length',
  description: 'A long staff, notched where its owner measured how close was too close.',
  hint: 'A long staff with a single notch cut near one end.',
  tags: ['weapon'],
  base: 'item.ironshod_staff',
  bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 6 }] },
  legendary: {
    only: true,
    text: 'When a blow from beside them leaves its wearer below 50% HP, or lands while they are already there, they shove the attacker back up to 2 tiles.',
    gearPoints: 5,
    bundle: { triggers: [{ on: 'trigger.struck', adjacentOnly: true, belowHpPct: 50, effects: [{ kind: 'pushBack', tiles: 2, to: 'other' }] }] },
    line: '{name} thrusts Arm’s Length out at whoever came too close.',
  },
  value: 220,
  minDepth: 7,
  maxDepth: 12,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_RUNNERS_DUE = defineArtifact({
  id: 'artifact.runners_due',
  name: 'Runner’s Due',
  description: 'A courier’s bow. It pays out in speed, and only for a shot that settles something.',
  hint: 'A light bow with a courier’s mark burned into it.',
  tags: ['weapon'],
  base: 'item.recurve_shortbow',
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] },
  legendary: {
    only: true,
    text: 'When its wearer kills, they are Hasted for 3 turns.',
    gearPoints: 6,
    bundle: { triggers: [{ on: 'trigger.kill', effects: [{ kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'self' }] }] },
    line: '{name}’s Runner’s Due pays out, and their feet quicken.',
  },
  value: 240,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_GRUDGE_TALLY = defineArtifact({
  id: 'artifact.grudge_tally',
  name: 'Grudge-Tally',
  description: 'A signet scored with small cuts, one for every foe hit while it could not hit back properly.',
  hint: 'A dark ring covered in tiny scratches.',
  tags: ['jewelry'],
  base: 'item.garnet_signet',
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] },
  legendary: {
    only: true,
    text: 'Its wearer’s blows and abilities deal 30% more damage to Weakened, Exposed, Hobbled, Chilled or Rooted foes. Damage over time and harmful ground get nothing extra.',
    gearPoints: 7,
    bundle: {
      conditional: [
        {
          stat: 'damage',
          op: 'mul',
          value: 1.3,
          when: [{ kind: 'status', statuses: ['status.weakened', 'status.exposed', 'status.hobbled', 'status.chilled', 'status.rooted'] }],
          abilities: 'all',
        },
      ],
    },
  },
  value: 240,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_MENDERS_THIMBLE = defineArtifact({
  id: 'artifact.menders_thimble',
  name: 'Mender’s Thimble',
  description: 'A thimble worn thin with stitching, hung on a cord. It picks out what the wound left behind.',
  hint: 'A dented thimble hanging from a cord.',
  tags: ['jewelry'],
  base: 'item.hearthstone_amulet',
  bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 6 }] },
  legendary: {
    only: true,
    healersOnly: true,
    text: 'Whoever its wearer heals at once with an ability they cast also loses one harmful status. Healing over time and healing ground lift nothing.',
    gearPoints: 7,
    bundle: { triggers: [{ on: 'trigger.ability_heal', effects: [{ kind: 'removeStatus', which: 'harmful', max: 1, to: 'other' }] }] },
  },
  value: 240,
  minDepth: 13,
  maxDepth: 18,
  weight: 0,
  dungeon: UNDERFOLD,
});

export const ARTIFACT_ASHEN_LITANY = defineArtifact({
  id: 'artifact.ashen_litany',
  name: 'Ashen Litany',
  description: 'A pale stave cut with the names of the burned. Each death near it is read out in fire.',
  hint: 'A pale stave written over in soot.',
  tags: ['weapon'],
  base: 'item.salt_runed_staff',
  bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 8 }] },
  legendary: {
    only: true,
    text: 'When its wearer kills, the ground where the foe fell burns for 3 turns: 4 damage a turn to foes within 1 tile.',
    gearPoints: 8,
    bundle: {
      triggers: [
        { on: 'trigger.kill', effects: [{ kind: 'createZone', name: 'Ashen Litany fire', radius: 1, turns: 3, affects: 'foes', effects: [{ kind: 'damage', amount: 4 }] }] },
      ],
    },
    line: '{name}’s Ashen Litany is read over the fallen.',
  },
  enchant: 1,
  value: 320,
  minDepth: 19,
  maxDepth: 21,
  weight: 0,
  dungeon: UNDERFOLD,
});
