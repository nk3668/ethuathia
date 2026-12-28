/**
 * The habits (ETH-194, CLAUDE.md §5.2): small behaviors an adventurer stacks, limited by habit
 * slots (`habitSlots`, the Guild Hall's Habit Tutor; 1 to start). A habit is either **rule rows**
 * (condition -> action, checked ahead of the baseline in pick order) or a **parameter** the
 * baseline reads (`healBelow`, see `src/sim/ai/habitParams.ts`), never both.
 *
 * Every habit is neutral when it has nothing to act on: its action says so in the trace and the
 * baseline carries on. Their conditions and actions are in `src/sim/combat/habitRules.ts` and
 * `src/sim/items/habitRules.ts`. *Softens targets* (ETH-195) is in `src/sim/combat/controlRules.ts`,
 * *Ambusher* and *Light-footed* with sleeping monsters (ETH-097) and *Secret seeker* with secrets (M8).
 */
import { defineTactic } from './tactics';

/** Quaff healing at 60% rather than 35%. Exclusive with Sparing with potions. */
export const HABIT_QUICK_TO_QUAFF = defineTactic({
  id: 'tactic.quick_to_quaff',
  name: 'Quick to quaff',
  description:
    'Drinks the best healing it carries as soon as HP drops below 60%, rather than waiting for the usual 35%. ' +
    'Can’t be taken with Sparing with potions.',
  hint: 'Never lets the wounds pile up.',
  tags: [],
  axis: 'habit',
  params: { healBelow: 60 },
  exclusiveWith: ['tactic.sparing_with_potions'],
});

/** Quaff healing only at 20%. Exclusive with Quick to quaff. */
export const HABIT_SPARING_WITH_POTIONS = defineTactic({
  id: 'tactic.sparing_with_potions',
  name: 'Sparing with potions',
  description:
    'Saves its healing for real danger: drinks it only once HP drops below 20%, rather than the usual 35%. ' +
    'Can’t be taken with Quick to quaff.',
  hint: 'Potions are for the last moment.',
  tags: [],
  axis: 'habit',
  params: { healBelow: 20 },
  exclusiveWith: ['tactic.quick_to_quaff'],
});

export const HABIT_TREASURE_HUNTER = defineTactic({
  id: 'tactic.treasure_hunter',
  name: 'Treasure hunter',
  description:
    'Goes out of its way for loot: walks up to 30 steps (the usual is 8) to an item it has seen and wants, while no enemy ' +
    'is in sight and nothing more urgent is going on. Leaves junk and corpses alone.',
  hint: 'Can smell a coin through a wall.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.calm' }, action: { id: 'act.pick_up', params: { maxDetour: 30 } } }],
});

export const HABIT_AVOIDS_COMBAT = defineTactic({
  id: 'tactic.avoids_combat',
  name: 'Avoids combat',
  description:
    'Steers clear of fights it can: backs away from an enemy that is not yet next to it while an ally nearer the enemy is ' +
    'already fighting. Cornered, alone, or with an enemy next to it, it fights as normal. Can’t be taken with Finisher.',
  hint: 'Somebody else can be the hero today.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.enemy_visible' }, action: { id: 'act.avoid_fight' } }],
  exclusiveWith: ['tactic.finisher'],
});

export const HABIT_FINISHER = defineTactic({
  id: 'tactic.finisher',
  name: 'Finisher',
  description:
    'Goes for the kill: with nothing next to it, walks up to a wounded enemy (35% HP or less) within 6 tiles to finish it. ' +
    'Can’t be taken with Avoids combat.',
  hint: 'Smells blood and does not let it go.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.finisher_target' }, action: { id: 'act.finish_wounded' } }],
  exclusiveWith: ['tactic.avoids_combat'],
  favors: [{ classes: ['class.reaver'], bonus: [{ stat: 'accuracy', op: 'add', value: 1 }] }],
});

export const HABIT_BODYGUARD = defineTactic({
  id: 'tactic.bodyguard',
  name: 'Bodyguard',
  description:
    'Stays near the party’s Healer: when the Healer is more than 3 tiles away and nothing is next to it, walks back to ' +
    'them. With no Healer in the party it does nothing.',
  hint: 'Whoever keeps the others alive needs keeping alive too.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.healer_far' }, action: { id: 'act.stay_by_healer' } }],
});

export const HABIT_SOFTENS_TARGETS = defineTactic({
  id: 'tactic.softens_targets',
  name: 'Softens targets',
  description:
    'Weakens a foe before the fight: throws the best thing it carries that weakens (slows) at the enemy it is about to fight, ' +
    'once per enemy while the effect lasts, then attacks as normal. With nothing that weakens it says so in the log and just attacks.',
  hint: 'A little tar in the right place wins the argument early.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.soften_ready' }, action: { id: 'act.soften_target', params: { tag: 'debuff' } } }],
});

export const HABIT_CURIOUS = defineTactic({
  id: 'tactic.curious',
  name: 'Curious',
  description:
    'Tests unknown potions when it is calm: with no enemy in sight, at 70% HP or more and a known way out, drinks a potion ' +
    'whose type it does not know yet, to learn what it is. It may drink something harmful.',
  hint: 'Never met a mystery it could leave corked.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.curious_ready' }, action: { id: 'act.test_unknown' } }],
});

/** Read Scrolls of Identify on gear only (ETH-155). A parameter the baseline reads (`identifyGearOnly`). */
export const HABIT_GEAR_FIRST = defineTactic({
  id: 'tactic.gear_first',
  name: 'Gear first',
  description:
    'Spends its Scrolls of Identify on unidentified gear only: what it wears, then what it could wear, then untrained gear it would wear once named, and (with Quartermaster’s Cache) ' +
    'stash gear in the same way, for it or a living ally. It keeps the scrolls rather than reading them on potions or scrolls, even when nothing ' +
    'else is left to name. Without this habit the baseline reads gear first, then unknown potions and scrolls, then the rest, and never reads ' +
    'a scroll on another Identify scroll.',
  hint: 'A good blade is worth more than knowing what is in the bottle.',
  tags: [],
  axis: 'habit',
  params: { identifyGearOnly: 1 },
});

/** Light-footed: the stealth points it adds (waking sleepers), a habit parameter. */
export const LIGHT_FOOTED_STEALTH = 25;

/** Ambusher: how far it will walk to reach a sleeper it has seen. */
export const AMBUSHER_RANGE = 12;

/** Strike first at a sleeper (ETH-097). Exclusive with Light-footed. */
export const HABIT_AMBUSHER = defineTactic({
  id: 'tactic.ambusher',
  name: 'Ambusher',
  description:
    `Strikes first: with nothing awake in sight, walks up to a sleeping monster it has seen (within ${AMBUSHER_RANGE} tiles) and attacks it in its sleep. ` +
    'A blow on a sleeper always hits and does double damage, but the fight starts: the sleeper and its whole group wake. Without this habit ' +
    'a party leaves sleepers alone unless one blocks the way, is a contract target, or is a bounty target and nothing more urgent is going on. Can’t be taken with Light-footed.',
  hint: 'The best fight is the one that is over before it starts.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.sleeper_target' }, action: { id: 'act.ambush' } }],
  exclusiveWith: ['tactic.light_footed'],
});

/** How many steps a party goes out of its way for a bounty (ETH-031), and a Bounty hunter. */
export const BOUNTY_DETOUR = 8;
export const BOUNTY_HUNTER_DETOUR = 30;

export const HABIT_BOUNTY_HUNTER = defineTactic({
  id: 'tactic.bounty_hunter',
  name: 'Bounty hunter',
  description:
    `Goes out of its way for the bounties the party took: walks up to ${BOUNTY_HUNTER_DETOUR} steps to a new fountain (the usual is ${BOUNTY_DETOUR}), ` +
    'or to a monster a bounty wants dead, asleep or awake and in sight. Drinking uses up a draught and can roll a bad one. ' +
    'Those who keep their distance, hang back or scout don’t walk up to a foe while anything awake that can hurt them is about. ' +
    'With Avoids combat it walks to no monster at all. ' +
    'A bounty for finding traps or reaching a floor has nothing to walk to, so the habit does nothing for it. Contract work and ' +
    'anything more urgent come first.',
  hint: 'Reads every notice on the board twice.',
  tags: [],
  axis: 'habit',
  rows: [{ condition: { id: 'cond.bounty_target' }, action: { id: 'act.seek_bounty', params: { maxDetour: BOUNTY_HUNTER_DETOUR } } }],
});

/** Sneak past sleepers (ETH-097). Exclusive with Ambusher. */
export const HABIT_LIGHT_FOOTED = defineTactic({
  id: 'tactic.light_footed',
  name: 'Light-footed',
  description:
    `Treads softly: adds ${LIGHT_FOOTED_STEALTH} points of stealth, which cut the chance that a sleeping monster wakes as this adventurer passes, ` +
    'and plans routes that keep clear of the sleepers it has seen when there is another way. The noise of a fight still wakes them. Can’t be taken with Ambusher.',
  hint: 'Some doors are best left unwoken.',
  tags: [],
  axis: 'habit',
  params: { stealthBonus: LIGHT_FOOTED_STEALTH },
  exclusiveWith: ['tactic.ambusher'],
});
