/**
 * The class-only roles (ETH-038, CLAUDE.md §5.2): one signature role per class, free from the
 * start and each the class's own default. A class-only option lists its class in `requires`; a
 * talent that grants an option (`{ kind: 'tactic' }`, `talents.ts`) gates more of them for the
 * adventurers who hold it (themed roles per talent tree come with the tree items).
 *
 * Like every option these name ability tags, never a spell: *Bulwark* asks for the best `control`
 * source, *Warden* the best `heal` and `control`. *Skirmisher* uses the plain ranged weapon.
 * The Mistcaller (ETH-198) adds its own the same way: one `defineTactic` with `requires`.
 */
import { CASTER_DAMAGE_GEAR_WEIGHTS, DAMAGE_GEAR_WEIGHTS, HEALER_GEAR_WEIGHTS, SCOUT_GEAR_WEIGHTS, TANK_GEAR_WEIGHTS } from './gearWeights';
import { defineTactic, ROLE_HEALER } from './tactics';
import { ROLE_TANK } from './tacticsRoles';

/** Vanguard: Tank, and uses control on the most dangerous threat in reach. */
export const ROLE_BULWARK = defineTactic({
  id: 'tactic.bulwark',
  name: 'Bulwark',
  description:
    'A Tank that also locks the biggest threat down: steps up between an ally and the enemy as Tank does, holding behind the ally or taking a ' +
    'fleeing one’s place when there is no room to pass, then uses the best thing it has that ' +
    'controls (such as a stun or slow) on the most dangerous enemy it can reach and still affect, before ordinary blows. Skips stunned foes. Steadied blocks another stun but allows a slow. ' +
    'With nothing that controls it says so in the log and fights as a Tank would. Vanguard only. Prefers gear that adds armor and HP.',
  hint: 'The wall that answers back.',
  tags: [],
  axis: 'role',
  gearWeights: TANK_GEAR_WEIGHTS,
  rows: [
    ...(ROLE_TANK.rows ?? []),
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'control' } } },
  ],
  requires: { classes: ['class.vanguard'] },
  favors: [{ classes: ['class.vanguard'], bonus: [{ stat: 'armor', op: 'add', value: 1 }] }],
});

/** Outrider: shoots before it steps. */
export const ROLE_SKIRMISHER = defineTactic({
  id: 'tactic.skirmisher',
  name: 'Skirmisher',
  description:
    'Shoots before it moves: with a ranged weapon in hand and an enemy in its line of fire, none next to it, it uses the best ranged ability that is ready ' +
    'and otherwise shoots (choosing by its focus), rather than stepping back to keep distance, so every turn at range is a shot. ' +
    'With no ranged weapon wielded it plays as a Damage adventurer (pair it with Back line or Keep away to wield the bow). Outrider only. Prefers gear that adds damage and accuracy.',
  hint: 'Never wastes a turn walking when it could be shooting.',
  tags: [],
  axis: 'role',
  gearWeights: DAMAGE_GEAR_WEIGHTS,
  rows: [
    // The ready ranged ability first (a role's rows run before the baseline's own casting), then the plain shot, both ahead of any stepping.
    { condition: { id: 'cond.shot_clear' }, action: { id: 'act.cast_ability' } },
    { condition: { id: 'cond.shot_clear' }, action: { id: 'act.shoot' } },
  ],
  requires: { classes: ['class.outrider'] },
});

/** How many times the formation's leash a Trailblazer may range from the party's lead (a Scout: 2). */
const TRAILBLAZER_LEASH_FACTOR = 4;

/**
 * Outrider, talent-gated (ETH-201): the Pathfinder's Lay of the Land unlocks it (`{ kind: 'tactic' }`
 * grant). A Scout that ranges twice as far from the party.
 */
export const ROLE_TRAILBLAZER = defineTactic({
  id: 'tactic.trailblazer',
  name: 'Trailblazer',
  description:
    'A Scout that blazes the trail: backs away from enemies that are not yet next to it, as Scout does, and keeps exploring ahead of the party up to ' +
    `${TRAILBLAZER_LEASH_FACTOR} times the formation’s leash from its lead (a Scout: 2). Cornered, or with an enemy next to it, it fights as normal. ` +
    'Needs the Lay of the Land talent (Outrider, Pathfinder tree). Prefers gear that adds evasion.',
  hint: 'Goes first, and goes far.',
  tags: [],
  axis: 'role',
  gearWeights: SCOUT_GEAR_WEIGHTS,
  rows: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.avoid_fight' } },
    { condition: { id: 'cond.party_scattered' }, action: { id: 'act.scout_ahead', params: { factor: TRAILBLAZER_LEASH_FACTOR } } },
  ],
  requires: { classes: ['class.outrider'] },
});

/** Reaver: seeks the fight, since kills heal it. */
export const ROLE_BERSERKER = defineTactic({
  id: 'tactic.berserker',
  name: 'Berserker',
  description:
    'Goes looking for the fight: walks straight at the nearest enemy that can hurt the party, as the Reckless stance does, but only for this adventurer. ' +
    'Never while running away, in need of the healing it carries or overloaded. Each kill heals a Reaver, so the faster the next foe is reached the better. Reaver only. Prefers gear that adds damage and accuracy.',
  hint: 'Why wait for it to come?',
  tags: [],
  axis: 'role',
  gearWeights: DAMAGE_GEAR_WEIGHTS,
  rows: [{ condition: { id: 'cond.reckless_charge' }, action: { id: 'act.charge' } }],
  requires: { classes: ['class.reaver'] },
});

/**
 * Reaver, from the Dread tree's Menace node (ETH-202): frightens before it charges. Uses the best `debuff` (Menace)
 * and the best `control` (Bellow, Cowing Blow) on the most dangerous foe, then goes looking for the fight as a
 * Berserker does. Talent-gated: only a Reaver who holds Menace may pick it (`tacticFit.ts`).
 */
export const ROLE_DREADBRINGER = defineTactic({
  id: 'tactic.dreadbringer',
  name: 'Dreadbringer',
  description:
    'Frightens before it charges: uses the best thing it has that weakens, then the best that controls (a fear), on the most dangerous enemy in sight within 5 tiles ' +
    'that it can still affect, and then goes looking for the fight as a Berserker does. With nothing that weakens or controls it says so in the log and charges. ' +
    'Reaver only, and it needs the Menace talent. Prefers gear that adds damage and accuracy.',
  hint: 'Lets the dread arrive first.',
  tags: [],
  axis: 'role',
  gearWeights: DAMAGE_GEAR_WEIGHTS,
  rows: [
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'debuff' } } },
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'control' } } },
    { condition: { id: 'cond.reckless_charge' }, action: { id: 'act.charge' } },
  ],
  requires: { classes: ['class.reaver'] },
});

/** Lorekeeper: Healer, and throws what it carries that controls once nobody needs mending. */
export const ROLE_WARDEN = defineTactic({
  id: 'tactic.warden',
  name: 'Warden',
  description:
    'A Healer that also keeps the dark off the party: heals first as Healer does, then uses the best control it has (such as a Thunderpod or Hobbling tar) on the ' +
    'most dangerous enemy in sight within 5 tiles it can still affect, before it keeps back from the fight. Skips stunned foes. Steadied blocks another stun but allows a slow. ' +
    'With nothing that controls it says so in the log and plays as a Healer. Lorekeeper only. Prefers gear that adds MP and HP.',
  hint: 'Reads the room, then closes the book on the loudest thing in it.',
  tags: [],
  axis: 'role',
  gearWeights: HEALER_GEAR_WEIGHTS,
  rows: [
    ...(ROLE_HEALER.rows ?? []).filter((row) => row.action.id !== 'act.hang_back'),
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'control' } } },
    ...(ROLE_HEALER.rows ?? []).filter((row) => row.action.id === 'act.hang_back'),
  ],
  requires: { classes: ['class.lorekeeper'] },
  favors: [{ classes: ['class.lorekeeper'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] }],
});

/** Runeward: Tank, and locks down the biggest threat it can reach with control. */
export const ROLE_AEGIS = defineTactic({
  id: 'tactic.aegis',
  name: 'Aegis',
  description:
    'A Tank that pairs the shield wall with wardcraft: steps up between an ally and the enemy as Tank does, holding behind the ally or taking a ' +
    'fleeing one’s place when there is no room to pass, then uses the best thing it has that ' +
    'controls (such as a stun or slow) on the most dangerous foe in reach it can still affect, before ordinary blows. Skips stunned foes. Steadied blocks another stun but allows a slow. ' +
    'With nothing that controls it says so in the log and fights as a Tank would. Runeward only. Prefers gear that adds armor and HP.',
  hint: 'Stands in the breach and seals the worst threat before it swings.',
  tags: [],
  axis: 'role',
  gearWeights: TANK_GEAR_WEIGHTS,
  rows: [
    ...(ROLE_TANK.rows ?? []),
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'control' } } },
  ],
  requires: { classes: ['class.runeward'] },
  favors: [{ classes: ['class.runeward'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] }],
});

/**
 * Lorekeeper, from the Hexcraft tree's Frailty node (ETH-203): a Healer that curses and silences. Heals first as
 * Healer does, then uses the best `debuff` (Frailty) and the best `control` (Hush) on the most dangerous foe, then
 * keeps back. Talent-gated: only a Lorekeeper who holds Frailty may pick it (`tacticFit.ts`).
 */
export const ROLE_HEXER = defineTactic({
  id: 'tactic.hexer',
  name: 'Hexer',
  description:
    'A Healer that hexes: heals first as Healer does, then uses the best thing it has that weakens, and the best that controls, on the most dangerous ' +
    'enemy in sight within 5 tiles that it can still affect, before it keeps back from the fight. With nothing that weakens or controls it says so in the log ' +
    'and plays as a Healer. Lorekeeper only, and it needs the Frailty talent. Prefers gear that adds MP and HP.',
  hint: 'Curses first, then closes the book.',
  tags: [],
  axis: 'role',
  gearWeights: HEALER_GEAR_WEIGHTS,
  rows: [
    ...(ROLE_HEALER.rows ?? []).filter((row) => row.action.id !== 'act.hang_back'),
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'debuff' } } },
    { condition: { id: 'cond.control_ready' }, action: { id: 'act.disable_foe', params: { tag: 'control' } } },
    ...(ROLE_HEALER.rows ?? []).filter((row) => row.action.id === 'act.hang_back'),
  ],
  requires: { classes: ['class.lorekeeper'] },
  favors: [{ classes: ['class.lorekeeper'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] }],
});

/**
 * Mistcaller: a proactive Healer built for heals over time. Tends allies at 80% HP (so Spring Rain
 * lands ahead of damage) before falling back to keep distance or letting baseline casts/shots fire.
 */
export const ROLE_TIDEWEAVER = defineTactic({
  id: 'tactic.tideweaver',
  name: 'Tideweaver',
  description:
    'A proactive Healer built for heals over time: uses self-healing below half HP, tends an ally below 80% HP with the best healing it has ' +
    'ahead of the heavy blows, and keeps back from a fight its allies are already in so it can cast or shoot from range. With no healing that fits ' +
    'it says so in the log and carries on as normal. Mistcaller only. Prefers gear that adds MP and HP.',
  hint: 'Sends the mist ahead of the blade, not after it.',
  tags: [],
  axis: 'role',
  gearWeights: HEALER_GEAR_WEIGHTS,
  rows: [
    { condition: { id: 'cond.wounded', params: { percent: 50 } }, action: { id: 'act.use_ability', params: { tag: 'heal' } } },
    { condition: { id: 'cond.wounded', params: { percent: 50 } }, action: { id: 'act.consume_corpse' } },
    { condition: { id: 'cond.ally_hurt', params: { percent: 80 } }, action: { id: 'act.tend_ally', params: { tag: 'heal' } } },
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.hang_back' } },
  ],
  requires: { classes: ['class.mistcaller'] },
  favors: [{ classes: ['class.mistcaller'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] }],
});

/**
 * Mistcaller: offensive ranged caster built for sustained fire and sling tempo. Casts (with any or
 * no weapon) or shoots (with a ranged one) whenever it is clear to, before stepping, prefers caster-damage gear over heavy armor,
 * and recovers combat MP faster (+3 MP recovery: 5 turns instead of 8).
 */
export const ROLE_PYRECASTER = defineTactic({
  id: 'tactic.pyrecaster',
  name: 'Pyrecaster',
  description:
    'Casts or shoots before it steps: with an enemy in sight and none next to it, it uses the best ready spell that reaches (casting needs no weapon) ' +
    'and otherwise shoots (the plain shot needs a ranged weapon in hand and the enemy within its range) rather than stepping back, so every clear turn pushes damage. ' +
    'Mistcaller only. Prefers gear that adds damage, accuracy, MP, HP and evasion over heavy armor.',
  hint: 'Keeps the ember flying while the mist holds.',
  tags: [],
  axis: 'role',
  gearWeights: CASTER_DAMAGE_GEAR_WEIGHTS,
  rows: [
    { condition: { id: 'cond.cast_clear' }, action: { id: 'act.cast_ability' } },
    { condition: { id: 'cond.shot_clear' }, action: { id: 'act.shoot' } },
  ],
  requires: { classes: ['class.mistcaller'] },
  favors: [{ classes: ['class.mistcaller'], bonus: [{ stat: 'mpRecovery', op: 'add', value: 3 }] }],
});
