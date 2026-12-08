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

/** A ranged blow with the monster's own accuracy and damage at up to `range` tiles. */
function boltAbility(id: string, name: string, range: number, hint: string): AbilityDef {
  return defineAbility({
    id,
    name,
    description: `Hurled at an adventurer in sight up to ${range} tiles away, with the same chance to hit and damage as a blow. Creatures in between don’t block it.`,
    hint,
    tags: ['monster'],
    abilityTags: ['damage', 'ranged'],
    target: 'enemy',
    range,
    cooldown: 0,
    strike: { weapon: 'natural' },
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
export const ABILITY_M_SPORE_FLASH = boltAbility('ability.m_spore_flash', 'Glimmering spore-flash', 4, 'A pale glow, then a stinging flare.');
export const ABILITY_M_TARN_BILE = boltAbility('ability.m_tarn_bile', 'Clot of tarn-bile', 5, 'A hollow splash, then sour bile through the dark.');
export const ABILITY_M_GRAVE_CHILL = boltAbility('ability.m_grave_chill', 'Lance of grave-chill', 5, 'A silver thread of cold across the chamber.');
export const ABILITY_M_SOUR_HEX = boltAbility('ability.m_sour_hex', 'Sour hex', 4, 'A muttered curse that lands like a thrown stone.');

export const ABILITY_M_MOSS_PACK = mendAbility('ability.m_moss_pack', 'Moss pack', 3, 2, 3, 'Wet green moss pressed into a wound.');
export const ABILITY_M_MINE_SALVE = mendAbility('ability.m_mine_salve', 'Mine salve', 4, 2, 3, 'Deep-mine moss worked into torn flesh.');
export const ABILITY_M_BONE_KNIT = mendAbility('ability.m_bone_knit', 'Bone-knit', 6, 2, 3, 'A cold bell-note that draws shattered bone together.');

export const ABILITY_M_MOSS_CROAK = spurAbility('ability.m_moss_croak', 'Hoarse croak', 'status.emboldened', 5, 1, 6, 'A croak from the back of the crowd.');
export const ABILITY_M_MINE_DRUM = spurAbility('ability.m_mine_drum', 'Mine drum', 'status.emboldened', 6, 1, 7, 'A low drumming that stirs a warband.');
export const ABILITY_M_QUICKEN = spurAbility('ability.m_quicken', 'Quickening toll', 'status.hasted', 4, 1, 5, 'A voiceless toll that quickens dead hands.');
