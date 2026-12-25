/**
 * Monster abilities (ETH-228): what casters and supports do beyond a blow, as ordinary abilities
 * on the ability engine (ETH-037) with ids `ability.m_*`. A monster def lists them in `abilities`,
 * and a template can add more. The AI reaches them through the role rule actions
 * (`act.cast_bolt` for `damage` + `ranged`, `act.mend_ally` for `heal`, `act.bolster_ally` for
 * `buff`), which pick the best ready ability of that tag.
 *
 * Every number here is a tuning knob (starting values, ETH-166 balances them): `mp` is the cost,
 * `cooldown` the monster's own turns before it can use the same ability again (`0`: none), and the
 * pool a monster pays from is its `mp` stat. Bolts are free and have no cooldown; healing is not.
 */
import { defineAbility } from './abilities';
import type { AbilityDef } from './abilities';
import type { ZoneTickEffect } from './bundles';

/** What `hexAbility` takes: a status put on one foe, with no damage (ETH-042). */
export interface HexSpec {
  readonly id: string;
  readonly name: string;
  /** The effect as a sentence start, e.g. "Slows the nearest adventurer in sight within 4 tiles". */
  readonly effect: string;
  readonly status: string;
  readonly turns: number;
  readonly range: number;
  readonly mp: number;
  readonly cooldown: number;
  /** `debuff` for a slow or an accuracy loss, `control` for a blind; plus `ranged`. */
  readonly tags: readonly ('debuff' | 'control' | 'ranged')[];
  readonly hint: string;
  /** Aim only at a foe the status would land on: one that lacks it and is not blocked by a status such as Resolved (ETH-252). */
  readonly skipBlocked?: boolean;
}

/** A hex: a status on the nearest foe in sight that doesn't have it yet. No damage; costs MP and recovers. */
export function hexAbility(spec: HexSpec): AbilityDef {
  return defineAbility({
    id: spec.id,
    name: spec.name,
    description: `${spec.effect} for ${spec.turns} turns, unless they already have it. It does no damage. Costs ${spec.mp} MP and then needs ${spec.cooldown} turns before it can be used again.`,
    hint: spec.hint,
    tags: ['monster'],
    abilityTags: [...spec.tags],
    target: 'enemy',
    range: spec.range,
    cooldown: spec.cooldown,
    mp: spec.mp,
    effects: [{ effect: { kind: 'applyStatus', status: spec.status, turns: spec.turns, to: 'other' } }],
    useWhen: [[{ kind: 'foesInSight' }, spec.skipBlocked === true ? { kind: 'statusWouldLand', status: spec.status } : { kind: 'lacksStatus', status: spec.status }]],
    prefer: ['nearest', 'earliest'],
  });
}

/** What `blastAbility` takes: damage to one foe and those around it (ETH-042). */
export interface BlastSpec {
  readonly id: string;
  readonly name: string;
  readonly damage: number;
  readonly range: number;
  /** Tiles around the target that are hit as well. */
  readonly radius: number;
  readonly mp: number;
  readonly cooldown: number;
  readonly hint: string;
}

/** A blast: hurts the nearest foe in reach and every foe in sight around it. No free use: it costs MP and recovers. */
export function blastAbility(spec: BlastSpec): AbilityDef {
  return defineAbility({
    id: spec.id,
    name: spec.name,
    description: `Thrown at an adventurer in sight up to ${spec.range} tiles away: ${spec.damage} damage to them and to everyone within ${spec.radius} tiles of them. Costs ${spec.mp} MP and then needs ${spec.cooldown} turns before it can be used again.`,
    hint: spec.hint,
    tags: ['monster'],
    abilityTags: ['damage', 'area', 'ranged'],
    target: 'enemy',
    range: spec.range,
    radius: spec.radius,
    cooldown: spec.cooldown,
    mp: spec.mp,
    effects: [{ effect: { kind: 'damage', amount: spec.damage, to: 'other' } }],
    useWhen: [[{ kind: 'foesInSight' }]],
    prefer: ['nearest', 'earliest'],
  });
}

/** What `wardAbility` takes: a shield on one ally (ETH-042). */
export interface WardSpec {
  readonly id: string;
  readonly name: string;
  readonly amount: number;
  readonly turns: number;
  readonly mp: number;
  readonly cooldown: number;
  readonly hint: string;
}

/** A ward: a shield on an ally in sight within 4 tiles that is fighting and has none. Costs MP and recovers. */
export function wardAbility(spec: WardSpec): AbilityDef {
  return defineAbility({
    id: spec.id,
    name: spec.name,
    description: `Puts a shield of ${spec.amount} HP on an ally in sight within 4 tiles who is fighting an enemy, for ${spec.turns} turns, unless they already have one. Costs ${spec.mp} MP and recovers for ${spec.cooldown} turns.`,
    hint: spec.hint,
    tags: ['monster'],
    abilityTags: ['buff'],
    target: 'ally',
    notSelf: true,
    range: 4,
    cooldown: spec.cooldown,
    mp: spec.mp,
    effects: [{ effect: { kind: 'ward', amount: spec.amount, turns: spec.turns, to: 'other' } }],
    useWhen: [[{ kind: 'engaged' }, { kind: 'lacksStatus', status: 'status.warded' }]],
    prefer: ['nearest', 'earliest'],
  });
}

/** What `cleanseAbility` takes: every harmful status off one ally (ETH-253). */
export interface CleanseSpec {
  readonly id: string;
  readonly name: string;
  /** The harmful statuses worth cleansing: the ability is used only on an ally that has one of them. */
  readonly statuses: readonly string[];
  readonly mp: number;
  readonly cooldown: number;
  readonly hint: string;
}

/** A cleanse: strips every harmful status from an ally in sight within 4 tiles that has one. Costs MP and recovers. */
export function cleanseAbility(spec: CleanseSpec): AbilityDef {
  return defineAbility({
    id: spec.id,
    name: spec.name,
    description: `Strips every harmful status (a stun, a slow, a snuffed light, a fear) from one ally in sight within 4 tiles that has one. Costs ${spec.mp} MP and then needs ${spec.cooldown} turns before it can be used again.`,
    hint: spec.hint,
    tags: ['monster'],
    abilityTags: ['buff'],
    target: 'ally',
    notSelf: true,
    range: 4,
    cooldown: spec.cooldown,
    mp: spec.mp,
    effects: [{ effect: { kind: 'removeStatus', which: 'harmful', to: 'other' } }],
    useWhen: [[{ kind: 'hasStatus', statuses: spec.statuses }]],
    prefer: ['lowestHp', 'earliest'],
  });
}

/** A ranged blow with the monster's own accuracy and damage at up to `range` tiles; ignores armor (ETH-166). */
export function boltAbility(id: string, name: string, range: number, hint: string, cooldown = 0): AbilityDef {
  const cdText = cooldown > 0 ? ` Recovers for ${cooldown} ${cooldown === 1 ? 'turn' : 'turns'}.` : '';
  return defineAbility({
    id,
    name,
    description: `Hurled at an adventurer in sight up to ${range} tiles away, with the same chance to hit and damage as a blow, ignoring armor. Creatures in between don’t block it.${cdText}`,
    hint,
    tags: ['monster'],
    abilityTags: ['damage', 'ranged'],
    target: 'enemy',
    range,
    cooldown,
    strike: { weapon: 'natural', ignoreArmor: true },
    effects: [],
    useWhen: [[{ kind: 'foesInSight' }]],
    prefer: ['nearest', 'earliest'],
  });
}

/** Heals one hurt ally in sight within 4 tiles. */
function mendAbility(id: string, name: string, amount: number, mp: number, cooldown: number, hint: string): AbilityDef {
  return defineAbility({
    id,
    name,
    description: `Heals the most hurt ally in sight within 4 tiles for ${amount} HP. Costs ${mp} MP and then needs ${cooldown} turns before it can heal again, so a healer runs dry.`,
    hint,
    tags: ['monster'],
    abilityTags: ['heal'],
    target: 'ally',
    notSelf: true,
    range: 4,
    cooldown,
    mp,
    effects: [{ effect: { kind: 'heal', amount, to: 'other' } }],
    useWhen: [[{ kind: 'hpBelow', percent: 100 }]],
    prefer: ['lowestHp', 'earliest'],
  });
}

/** Spurs on one ally in sight within 4 tiles that is being hit and doesn’t have the status yet. */
function spurAbility(id: string, name: string, status: string, turns: number, mp: number, cooldown: number, hint: string): AbilityDef {
  return defineAbility({
    id,
    name,
    description: `Spurs on an ally in sight within 4 tiles who is fighting an enemy, for ${turns} turns, unless they already have it. Costs ${mp} MP and recovers for ${cooldown} turns.`,
    hint,
    tags: ['monster'],
    abilityTags: ['buff'],
    target: 'ally',
    notSelf: true,
    range: 4,
    cooldown,
    mp,
    effects: [{ effect: { kind: 'applyStatus', status, turns, to: 'other' } }],
    useWhen: [[{ kind: 'engaged' }, { kind: 'lacksStatus', status }]],
    prefer: ['nearest', 'earliest'],
  });
}

export const ABILITY_M_BOG_SLIME = boltAbility('ability.m_bog_slime', 'Gob of bog-slime', 4, 'A wet croak, then slime across the room.');
export const ABILITY_M_SPORE_DAZZLE = hexAbility({
  id: 'ability.m_spore_dazzle',
  name: 'Dazzling spore-flash',
  effect: 'Dazzles the nearest adventurer in sight within 4 tiles',
  status: 'status.dazzled',
  turns: 4,
  range: 4,
  mp: 2,
  cooldown: 4,
  tags: ['control', 'ranged'],
  hint: 'A pale glow from the crown, then a flare that leaves spots dancing before your eyes.',
});
export const ABILITY_M_DROWSING_SPORES = hexAbility({
  id: 'ability.m_drowsing_spores',
  name: 'Drowsing spores',
  effect: 'Puffs a drowsing cloud at the nearest adventurer in sight within 4 tiles, slowing them',
  status: 'status.drowsy',
  turns: 4,
  range: 4,
  mp: 2,
  cooldown: 5,
  tags: ['debuff', 'ranged'],
  hint: 'A pale puff from the cap, then a heavy drowsy fog around your boots.',
});
export const ABILITY_M_TARN_BILE = boltAbility('ability.m_tarn_bile', 'Clot of tarn-bile', 5, 'A hollow splash, then sour bile through the dark.', 2);
export const ABILITY_M_GRAVE_CHILL = hexAbility({
  id: 'ability.m_grave_chill',
  name: 'Grave-chill',
  effect: 'Chills the nearest adventurer in sight within 5 tiles, slowing them',
  status: 'status.chilled',
  turns: 4,
  range: 5,
  mp: 2,
  cooldown: 3,
  tags: ['debuff', 'ranged'],
  hint: 'A silver thread of cold across the chamber that numbs the limbs.',
});
export const ABILITY_M_SOUR_HEX = boltAbility('ability.m_sour_hex', 'Sour hex', 4, 'A muttered curse that lands like a thrown stone.');

export const ABILITY_M_MOSS_PACK = mendAbility('ability.m_moss_pack', 'Moss pack', 3, 2, 3, 'Wet green moss pressed into a wound.');
export const ABILITY_M_MINE_SALVE = mendAbility('ability.m_mine_salve', 'Mine salve', 4, 2, 3, 'Deep-mine moss worked into torn flesh.');
export const ABILITY_M_BONE_KNIT = mendAbility('ability.m_bone_knit', 'Bone-knit', 6, 2, 3, 'A cold bell-note that draws shattered bone together.');

export const ABILITY_M_MOSS_CROAK = spurAbility('ability.m_moss_croak', 'Hoarse croak', 'status.emboldened', 5, 1, 6, 'A croak from the back of the crowd.');
export const ABILITY_M_MINE_DRUM = spurAbility('ability.m_mine_drum', 'Mine drum', 'status.emboldened', 6, 1, 7, 'A low drumming that stirs a warband.');
export const ABILITY_M_QUICKEN = spurAbility('ability.m_quicken', 'Quickening toll', 'status.hasted', 4, 1, 5, 'A voiceless toll that quickens dead hands.');

export const ABILITY_M_SATCHEL_CHARGE = blastAbility({
  id: 'ability.m_satchel_charge',
  name: 'Satchel charge',
  damage: 3,
  range: 5,
  radius: 1,
  mp: 3,
  cooldown: 5,
  hint: 'A fizzing satchel arcs over the crew and bursts on the stone.',
});
export const ABILITY_M_FLOOD_BURST = blastAbility({
  id: 'ability.m_flood_burst',
  name: 'Flood-burst',
  damage: 12,
  range: 5,
  radius: 2,
  mp: 4,
  cooldown: 8,
  hint: 'The cistern water heaves up in a wall and breaks over everyone near her target.',
});
export const ABILITY_M_REGRET_CHILL = hexAbility({
  id: 'ability.m_regret_chill',
  name: 'Chill of regret',
  effect: 'Casts a chill of regret on the nearest adventurer in sight within 5 tiles, throwing off their aim',
  status: 'status.faltering',
  turns: 5,
  range: 5,
  mp: 2,
  cooldown: 4,
  tags: ['debuff', 'ranged'],
  hint: 'A low keening, then a cold that makes your hands doubt the blow.',
});
export const ABILITY_M_WARDING_RITE = wardAbility({
  id: 'ability.m_warding_rite',
  name: 'Warding rite',
  amount: 6,
  turns: 8,
  mp: 3,
  cooldown: 5,
  hint: 'A chanted rite and a pale light that closes around a guardian.',
});
export const ABILITY_M_SNUFF_LIGHT = hexAbility({
  id: 'ability.m_snuff_light',
  name: 'Snuff the light',
  effect: 'Snuffs the light around the nearest adventurer in sight within 5 tiles, shrinking their view',
  status: 'status.snuffed',
  turns: 5,
  range: 5,
  mp: 2,
  cooldown: 6,
  tags: ['control', 'ranged'],
  hint: 'Dusty wings beat once and the lantern dims to an ember.',
});

/** What `zoneAbility` takes: a lasting cloud laid on a group of foes (ETH-140). */
export type ZoneSpec = ZoneBase & ({ readonly status: string; readonly statusTurns: number; readonly damage?: number } | { readonly status?: undefined; readonly statusTurns?: undefined; readonly damage: number });

interface ZoneBase {
  readonly id: string;
  readonly name: string;
  /** The name of the ground zone as the map and log show it. */
  readonly zoneName: string;
  readonly range: number;
  readonly radius: number;
  /** How many turns the cloud lasts. */
  readonly turns: number;
  readonly mp: number;
  readonly cooldown: number;
  readonly hint: string;
  /** The censer weighs down its caster while it recovers from the swing. */
  readonly selfHobbleTurns?: number;
}

/** A zone: a cloud laid on a tile in sight that puts a status on every adventurer inside it each turn. Costs MP and recovers. */
export function zoneAbility(spec: ZoneSpec): AbilityDef {
  return defineAbility({
    id: spec.id,
    name: spec.name,
    description: `Lays a ${spec.zoneName.toLowerCase()} of radius ${spec.radius} on a tile in sight up to ${spec.range} tiles away, where it lasts ${spec.turns} turns. Every adventurer inside it ${zoneTickText(spec)} each turn.${spec.selfHobbleTurns === undefined ? '' : ` The caster is Hobbled for ${spec.selfHobbleTurns} status turns, including the cast (normally ${spec.selfHobbleTurns - 1} slowed turns afterward).`} Costs ${spec.mp} MP and then needs ${spec.cooldown} turns before it can be used again.`,
    hint: spec.hint,
    tags: ['monster'],
    abilityTags: ['control', 'area', 'ranged'],
    target: 'tile',
    range: spec.range,
    radius: spec.radius,
    cooldown: spec.cooldown,
    mp: spec.mp,
    effects: [
      {
        effect: {
          kind: 'createZone',
          name: spec.zoneName,
          radius: spec.radius,
          turns: spec.turns,
          affects: 'foes',
          effects: zoneTicks(spec),
        },
      },
      ...(spec.selfHobbleTurns === undefined ? [] : [{ effect: { kind: 'applyStatus' as const, status: 'status.hobbled', turns: spec.selfHobbleTurns, to: 'self' as const } }]),
    ],
    useWhen: [[{ kind: 'foesInSight' }]],
  });
}

function zoneTicks(spec: ZoneSpec): ZoneTickEffect[] {
  const ticks: ZoneTickEffect[] = [];
  if (spec.damage !== undefined) ticks.push({ kind: 'damage', amount: spec.damage });
  if (spec.status !== undefined && spec.statusTurns !== undefined) ticks.push({ kind: 'applyStatus', status: spec.status, turns: spec.statusTurns });
  return ticks;
}

function zoneTickText(spec: ZoneSpec): string {
  const parts: string[] = [];
  if (spec.damage !== undefined) parts.push(`loses ${spec.damage} HP`);
  if (spec.statusTurns !== undefined) parts.push(`gets the status for ${spec.statusTurns} turns`);
  return parts.join(' and ');
}

export const ABILITY_M_SALTING = hexAbility({
  id: 'ability.m_salting',
  name: 'Salting',
  effect: 'Rubs brine into the nearest adventurer in sight within 5 tiles, so their wounds will not close',
  status: 'status.salted',
  turns: 6,
  range: 5,
  mp: 2,
  cooldown: 5,
  tags: ['debuff', 'ranged'],
  hint: 'A grey veil lifts, and a sting like salt in an open cut.',
});
export const ABILITY_M_SMOTHERING_CENSER = zoneAbility({
  id: 'ability.m_smothering_censer',
  name: 'Smothering censer',
  zoneName: 'Censer smoke',
  selfHobbleTurns: 3,
  status: 'status.queasy',
  statusTurns: 3,
  range: 5,
  radius: 1,
  turns: 5,
  mp: 3,
  cooldown: 6,
  hint: 'A censer swung on its chain, and a sweet, choking smoke that rolls across the floor.',
});

export const ABILITY_M_SOW_THORNSEED = zoneAbility({
  id: 'ability.m_sow_thornseed',
  name: 'Sow thornseed',
  zoneName: 'Thornseed patch',
  damage: 3,
  range: 5,
  radius: 1,
  turns: 6,
  mp: 3,
  cooldown: 6,
  hint: 'A handful of seeds flung from a hollow in the chest, and the ground bristles with thorns where they land.',
});

export const ABILITY_M_GOUT_OF_CINDERS = zoneAbility({
  id: 'ability.m_gout_of_cinders',
  name: 'Gout of cinders',
  zoneName: 'Cinders',
  status: 'status.burning',
  statusTurns: 2,
  range: 5,
  radius: 1,
  turns: 4,
  mp: 3,
  cooldown: 5,
  hint: 'A cough of sparks from a brass throat, and the floor where it lands glows red.',
});

/** The Snuffer's and the Dipper's (ETH-414). */
export const ABILITY_M_PINCH_WICK = hexAbility({
  id: 'ability.m_pinch_wick',
  name: 'Pinch the wick',
  effect: 'Pinches out the light of the nearest adventurer in sight within 5 tiles, shrinking their view',
  status: 'status.snuffed',
  turns: 5,
  range: 5,
  mp: 2,
  cooldown: 6,
  tags: ['control', 'ranged'],
  hint: 'Two waxy fingers close in the air, and your flame shrinks to a bead.',
});
export const ABILITY_M_WAX_COAT = wardAbility({
  id: 'ability.m_wax_coat',
  name: 'Wax coat',
  amount: 4,
  turns: 8,
  mp: 3,
  cooldown: 5,
  hint: 'A ladle of hot wax poured over a companion, setting hard as it runs.',
});

/** The Hookhand's and the Brinewife's (ETH-415). */
export const ABILITY_M_MEAT_HOOK = defineAbility({
  id: 'ability.m_meat_hook',
  name: 'Meat-hook',
  description:
    'Drags the farthest adventurer in sight within 5 tiles up to 3 tiles closer and leaves them Hobbled for 2 turns. It does no damage, and is never used on someone already beside the user. Costs 2 MP and then needs 6 turns before it can be used again.',
  hint: 'A length of iron whips out of the dark and catches at your belt.',
  tags: ['monster'],
  abilityTags: ['control', 'ranged'],
  target: 'enemy',
  range: 5,
  cooldown: 6,
  mp: 2,
  effects: [
    { effect: { kind: 'pull', tiles: 3, to: 'other' } },
    { effect: { kind: 'applyStatus', status: 'status.hobbled', turns: 2, to: 'other' } },
  ],
  useWhen: [[{ kind: 'foesInSight' }, { kind: 'fartherThan', tiles: 1 }]],
  prefer: ['farthest', 'earliest'],
});
export const ABILITY_M_BRINE_MEND = mendAbility('ability.m_brine_mend', 'Brine-mend', 8, 3, 4, 'Coarse salt packed hard into an open wound, and the wound closing.');
export const ABILITY_M_COLD_BRINE = hexAbility({
  id: 'ability.m_cold_brine',
  name: 'Cold brine',
  effect: 'Leaves the nearest adventurer in sight within 5 tiles Chilled',
  status: 'status.chilled',
  turns: 4,
  range: 5,
  mp: 2,
  cooldown: 5,
  tags: ['debuff', 'ranged'],
  hint: 'A ladle of freezing liquor, flung without a word.',
});

/** The Pale Orchard's Duskwings (ETH-416). */
export const ABILITY_M_SILK_SNARE = hexAbility({
  id: 'ability.m_silk_snare',
  name: 'Silk snare',
  effect: 'Winds silk around the feet of the nearest adventurer in sight within 5 tiles, leaving them Rooted',
  status: 'status.rooted',
  turns: 2,
  range: 5,
  mp: 2,
  cooldown: 6,
  tags: ['control', 'ranged'],
  hint: 'A dry rustle, and threads settling across the boots.',
  skipBlocked: true,
});

export const ABILITY_M_DRIVE_ON = spurAbility('ability.m_drive_on', 'Drive on', 'status.hasted', 3, 3, 6, 'The sharp clack of a crook, and the flock quickens.');

export const ABILITY_M_HATCH = defineAbility({
  id: 'ability.m_hatch',
  name: 'Hatch',
  description:
    'Splits a husk and brings out one Ashwing cloud on a free tile beside the user, two clouds at most. A hatched cloud ' +
    'pays no XP, Trophies or loot. It needs an adventurer in sight. Costs 4 MP and then needs 5 turns before it can be used again.',
  hint: 'A dry husk splits, and something grey stirs inside.',
  tags: ['monster'],
  abilityTags: ['utility'],
  target: 'self',
  cooldown: 5,
  mp: 4,
  effects: [{ effect: { kind: 'hatch', monster: 'monster.ashwing_cloud', limit: 2 } }],
  useWhen: [[{ kind: 'foesInSight' }]],
});
