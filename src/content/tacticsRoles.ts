/**
 * The rest of the roles, ranges and focuses (ETH-193, CLAUDE.md §5.2). *Damage*, *Healer*, *Front
 * line*, *Back line*, *Weakest* and *Strongest* are in `tactics.ts`; this file adds the options
 * that need the new rule actions of `src/sim/ai/roleActions.ts` and `src/sim/combat/focus.ts`.
 *
 * Roles contribute rule rows. Ranges and focuses are parameters the combat actions read
 * (`engage` in `act.hold_range` and `act.approach_enemy`, `prefer` in `chooseTarget`).
 */
import { CONTROLLER_GEAR_WEIGHTS, SCOUT_GEAR_WEIGHTS, TANK_GEAR_WEIGHTS } from './gearWeights';
import { defineTactic } from './tactics';

export const ROLE_TANK = defineTactic({
  id: 'tactic.tank',
  name: 'Tank',
  description:
    'Holds the front: when an ally in sight is nearer an enemy than you are, steps up between the two so the ' +
    'blows land on you. With no room to get past the ally it holds behind them, and takes the place of one who is fleeing or feared with an enemy close to them or able to hit them, where that is safe. ' +
    'Blocked like that and hurt, it heals in a healing ground zone in reach first. ' +
    'With no ally ahead of you it fights as normal. Prefers gear that adds armor and HP.',
  hint: 'The shield the others stand behind.',
  tags: [],
  axis: 'role',
  gearWeights: TANK_GEAR_WEIGHTS,
  rows: [{ condition: { id: 'cond.ally_ahead' }, action: { id: 'act.guard_front' } }],
  favors: [
    { classes: ['class.vanguard'], bonus: [{ stat: 'armor', op: 'add', value: 1 }] },
    { classes: ['class.runeward'], bonus: [{ stat: 'mp', op: 'add', value: 2 }] },
  ],
});

export const ROLE_SCOUT = defineTactic({
  id: 'tactic.scout',
  name: 'Scout',
  description:
    'Ranges ahead and keeps out of fights it can walk away from: backs away from enemies that are not yet next to ' +
    'it, and keeps exploring instead of falling back to the party, up to twice the formation’s leash from the ' +
    'lead. Cornered, or with an enemy next to it, it fights as normal. Prefers gear that adds evasion.',
  hint: 'First to see the way, last to be caught.',
  tags: [],
  axis: 'role',
  gearWeights: SCOUT_GEAR_WEIGHTS,
  rows: [
    { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.avoid_fight' } },
    { condition: { id: 'cond.party_scattered' }, action: { id: 'act.scout_ahead' } },
  ],
});

export const ROLE_CONTROLLER = defineTactic({
  id: 'tactic.controller',
  name: 'Controller',
  description:
    'Locks the biggest threat down: throws the best thing it carries that controls (stuns or slows) at the most dangerous enemy in sight within 5 tiles, ' +
    'skipping stunned enemies and any target the control cannot affect again while it lasts, so it moves on to the next. With nothing that controls it says so in the log ' +
    'and fights as a Damage adventurer would. Prefers gear that adds accuracy and MP.',
  hint: 'Takes the loudest thing in the room out of the fight first.',
  tags: [],
  axis: 'role',
  gearWeights: CONTROLLER_GEAR_WEIGHTS,
  rows: [{ condition: { id: 'cond.control_target' }, action: { id: 'act.disable_foe', params: { tag: 'control' } } }],
});

export const RANGE_CLOSE_SUPPORT = defineTactic({
  id: 'tactic.close_support',
  name: 'Close support',
  description: 'Prefers to engage from two tiles back, one step behind whoever holds the front. With no one in front it fights up close.',
  hint: 'Fights over a friend’s shoulder.',
  tags: [],
  axis: 'range',
  params: { engage: 2 },
});

export const RANGE_KEEP_AWAY = defineTactic({
  id: 'tactic.keep_away',
  name: 'Keep away',
  description:
    'Prefers to engage from six tiles away, and steps back from an enemy another ally is already fighting. With no one in front ' +
    'it fights up close. Wields a ranged weapon if it has one and shoots from there.',
  hint: 'Never within arm’s reach if someone else can take it.',
  tags: [],
  axis: 'range',
  params: { engage: 6 },
  favors: [{ classes: ['class.outrider'], bonus: [{ stat: 'evasion', op: 'add', value: 1 }] }],
});

export const FOCUS_NEAREST = defineTactic({
  id: 'tactic.nearest',
  name: 'Nearest',
  description: 'Strikes the closest enemy, whatever its health.',
  hint: 'Whatever is in front of the blade.',
  tags: [],
  axis: 'focus',
  params: { prefer: 'nearest' },
});

export const FOCUS_CASTERS = defineTactic({
  id: 'tactic.casters',
  name: 'Casters',
  description:
    'Goes for enemies that attack from range, heal or strengthen allies, or hatch reinforcements. When none is in reach it strikes the weakest ' +
    'and says so in the log.',
  hint: 'Silence the one behind the line first.',
  tags: [],
  axis: 'focus',
  params: { prefer: 'casters' },
});

export const FOCUS_MELEE = defineTactic({
  id: 'tactic.melee',
  name: 'Melee',
  description: 'Goes for enemies that fight up close, leaving ranged ones for later. When none is in reach it strikes the weakest.',
  hint: 'Deal with the ones at the door first.',
  tags: [],
  axis: 'focus',
  params: { prefer: 'melee' },
});

export const FOCUS_RANGED = defineTactic({
  id: 'tactic.ranged',
  name: 'Ranged',
  description: 'Goes for enemies that attack from a distance. When none is in reach it strikes the weakest and says so.',
  hint: 'The archer comes before the axeman.',
  tags: [],
  axis: 'focus',
  params: { prefer: 'ranged' },
});

export const FOCUS_PROTECT_ALLIES = defineTactic({
  id: 'tactic.protect_allies',
  name: 'Protect allies',
  description:
    'Goes for enemies threatening another adventurer first, then enemies threatening a Grove keeper in sight. If none ' +
    'match, it strikes the weakest in reach or closes on the nearest in sight.',
  hint: 'Whoever lays a hand on a friend answers to you.',
  tags: [],
  axis: 'focus',
  params: { prefer: 'protect' },
  favors: [
    { classes: ['class.vanguard'], bonus: [{ stat: 'accuracy', op: 'add', value: 1 }] },
    { classes: ['class.runeward'], bonus: [{ stat: 'evasion', op: 'add', value: 1 }] },
  ],
});
