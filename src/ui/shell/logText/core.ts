/** Log wording for the core domain's events (`src/sim/coreEvents.ts`). */
import { FEATURE_DOOR, TACTICS, TERRAIN_DEEP_WATER, TERRAIN_FIRE_VENT, TERRAIN_SPORE_BED } from '../../../content';
import type { CoreEvent, RuleRef } from '../../../sim';
import { who as monsterWho } from './combat';
import { defineHighlight, mention } from './types';
import { onFloor } from './types';
import type { LogTextRecord, MomentTextRecord } from './types';

/** An adventurer made no progress and dropped its goal: often a sign of a bad rule or a blocked path. */
export const HIGHLIGHT_STUCK = defineHighlight({
  id: 'stuck',
  label: 'An adventurer gets stuck',
  description: 'An adventurer made no progress for several turns and gave up on its goal for a while.',
});

/**
 * Where a decision came from, in plain words: `tactic`, `player` (the player's own order, or a
 * command while possessing, ETH-066), `baseline` for the built-in rules, and so on. Never a rule's
 * number (ETH-396): the sim's trace keeps the indexes, for the balance tools.
 */
export function ruleLabel(rule: RuleRef): string {
  if (rule.set === 'player') return 'player';
  // A row built from a tactic option (ETH-162): the log line's detail already names the option.
  if (rule.option !== undefined) return 'tactic';
  return rule.set === 'own' ? 'own rule' : rule.set;
}

export const CORE_LOG_TEXT: LogTextRecord<CoreEvent> = {
  moved: { category: 'system', quiet: true, text: (e, nameOf) => `${nameOf(e.actor)} moves.` },
  waited: { category: 'system', quiet: true, text: (e, nameOf) => `${nameOf(e.actor)} waits.` },
  waded: {
    category: 'discovery',
    text: (e, nameOf) => [`${nameOf(e.actor)} wades into `, mention(TERRAIN_DEEP_WATER.id, 'deep water'), '. Each step takes twice as long.'],
  },
  sporeBedCrossed: {
    category: 'discovery',
    text: (e, nameOf) => [`${nameOf(e.actor)} sinks into a `, mention(TERRAIN_SPORE_BED.id, 'spore bed'), '. Each step onto one is slow, and going in brings on drowsiness.'],
  },
  ventScorched: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [...monsterWho(e.actor, e.actorDef ?? '', nameOf, true, e.names), ' is scorched by a ', mention(TERRAIN_FIRE_VENT.id, 'fire vent'), '.'],
  },
  swapped: { category: 'system', text: (e, nameOf) => `${nameOf(e.actor)} squeezes past ${nameOf(e.other)}.` },
  doorOpened: {
    category: 'discovery',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => [...monsterWho(e.actor, e.actorDef ?? '', nameOf, true, e.names), ' opens a ', mention(FEATURE_DOOR.id, 'door'), '.'],
  },
  actionFailed: {
    category: 'system',
    quietWhen: (e) => e.visible === false,
    // A possessed adventurer's movement key is a `bump` (ETH-066): say it in words.
    text: (e, nameOf) => {
      const tail = ` can't ${e.action === 'bump' ? 'go that way' : e.action === 'interact' ? 'use that' : e.action} (${e.reason})`;
      return e.actorDef === undefined ? `${nameOf(e.actor)}${tail}` : [...monsterWho(e.actor, e.actorDef, nameOf, true, e.names), tail];
    },
  },
  // Routine unless it carries out the player's own order or command.
  ruleFired: { category: 'ai', routine: (e) => e.rule.set !== 'player', text: (e, nameOf) => `${nameOf(e.actor)}: ${e.detail} (${ruleLabel(e.rule)})` },
  stuck: { category: 'ai', routine: false, highlight: HIGHLIGHT_STUCK, text: (e, nameOf) => `${nameOf(e.actor)}: ${e.detail} (${ruleLabel(e.rule)})` },
  recovering: { category: 'ai', routine: true, text: (e, nameOf) => `${nameOf(e.actor)}: ${e.detail} (${ruleLabel(e.rule)})` },
  zoneTolerated: { category: 'ai', routine: true, text: (e, nameOf) => `${nameOf(e.actor)}: ${e.detail} (${ruleLabel(e.rule)})` },
  zoneHoldEnded: { category: 'ai', routine: true, text: (e, nameOf) => `${nameOf(e.actor)}: ${e.detail} (${ruleLabel(e.rule)})` },
  // Party-wide: it overrides the flee and chase rules, so it stays in All.
  floorBudgetSpent: { category: 'ai', routine: false, text: (e, nameOf) => `${nameOf(e.actor)}: ${e.detail} (${ruleLabel(e.rule)})` },
  possessed: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => `You take control of ${nameOf(e.actor)}. Their turns now wait for your commands.`,
  },
  released: { category: 'ai', routine: false, text: (e, nameOf) => `You release ${nameOf(e.actor)}; the AI takes over again.` },
  tacticsSet: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => {
      const names = e.options.length === 0 ? 'none' : e.options.map((id) => (TACTICS.has(id) ? TACTICS.get(id).name : id)).join(', ');
      const what = e.axis === 'habit' ? 'habits' : e.axis;
      return e.actor === null ? `You set the party’s ${what} to ${names}.` : `You set ${nameOf(e.actor)}’s ${what} to ${names}.`;
    },
  },
  gearOrdered: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => {
      // An item of unknown type is named by its appearance and never linked, so the Codex isn't spoiled (ETH-215).
      const thing = e.item === undefined ? (e.name ?? 'the item') : mention(e.item, e.name);
      const who = nameOf(e.actor);
      switch (e.order) {
        case 'equip':
          return [`You order ${who} to put on `, thing, e.replaced === true ? ' (instead of the earlier order).' : ' on their next turn.'];
        case 'unequip':
          return [`You order ${who} to take off `, thing, e.replaced === true ? ' (instead of the earlier order).' : ' on their next turn.'];
        case 'use':
          return [`You order ${who} to use `, thing, e.replaced === true ? ' (instead of the earlier order).' : ' on their next turn.'];
        case 'throw': {
          const end = e.replaced === true ? ' (instead of the earlier order).' : ' on their next turn.';
          const aim = e.throwAt;
          const at =
            aim === undefined || aim.mode === 'nearest'
              ? ['the nearest enemy']
              : aim.mode === 'held'
                ? ['the first enemy in sight']
                : monsterWho(aim.target, aim.targetDef, nameOf, false, aim.names);
          return [`You order ${who} to throw `, thing, ' at ', ...at, aim?.mode === 'held' ? ', when one comes into view' : '', end];
        }
        case 'cancel':
          return `You cancel the order for ${who}.`;
        case 'keep':
          return [`The AI will keep ${who}’s choice of `, thing, ' for the run.'];
        case 'free':
          return [`The AI may change ${who}’s choice of `, thing, ' once something strictly better turns up.'];
        case 'release':
          return [`You let the AI decide about ${who}’s `, thing, '.'];
      }
    },
  },
  // "Bram throws at the gloam rat instead: the Gnoll is dead." (ETH-246)
  throwOrderRedirected: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => [
      `${nameOf(e.actor)} throws at `,
      ...monsterWho(e.to, e.toDef, nameOf, false, e.names),
      ' instead: ',
      ...monsterWho(e.from, e.fromDef, nameOf, false, e.names),
      e.why === 'dead' ? ' is dead.' : ' is out of sight or range.',
    ],
  },
  gearOrderDropped: { category: 'ai', routine: false, text: (e, nameOf) => `${nameOf(e.actor)} drops your gear order: ${e.note}.` },
  giveOrdered: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => {
      // An item of unknown type is named by its appearance and never linked, so the Codex isn't spoiled (ETH-216).
      const thing = e.item === undefined ? (e.name ?? 'the item') : mention(e.item, e.name);
      const who = nameOf(e.actor);
      const to = nameOf(e.to);
      switch (e.order) {
        case 'now':
          return [`You order ${who} to hand `, thing, ` to ${to} on their next turn.`];
        case 'queue':
          return [`You order ${who} to pass `, thing, ` to ${to} at the next stairs.`];
        case 'unqueue':
          return e.item === undefined && e.name === undefined ? `You cancel ${who}’s queued give to ${to}.` : [`You cancel ${who}’s queued give of `, thing, ` to ${to}.`];
        case 'cancel':
          return `You cancel ${who}’s hand-over to ${to}.`;
      }
    },
  },
  giveDropped: { category: 'ai', routine: false, text: (e, nameOf) => `${nameOf(e.actor)} doesn’t hand it over: ${e.note}.` },
  stashOrdered: {
    category: 'ai',
    routine: false,
    text: (e, nameOf) => {
      // An item of unknown type is named by its appearance and never linked, so the Codex isn't spoiled (ETH-245).
      const thing = e.item === undefined ? (e.name ?? 'the item') : mention(e.item, e.name);
      const who = nameOf(e.actor);
      switch (e.order) {
        case 'deposit':
          return [`You order ${who} to put `, thing, ' in the party stash on their next turn.'];
        case 'withdraw':
          return [`You order ${who} to take `, thing, ' from the party stash on their next turn.'];
        case 'equip':
          return [`You order ${who} to put on `, thing, ' from the party stash on their next turn.'];
        case 'queueDeposit':
          return [`You order ${who} to stash `, thing, ' at the next stairs.'];
        case 'queueWithdraw':
          return [`You order ${who} to take `, thing, ' from the stash at the next stairs.'];
        case 'unqueue':
          return e.item === undefined && e.name === undefined ? `You cancel ${who}’s queued stash move.` : [`You cancel ${who}’s queued stash move of `, thing, '.'];
      }
    },
  },
  stashOrderDropped: { category: 'ai', routine: false, text: (e, nameOf) => `${nameOf(e.actor)} can’t do that with the stash: ${e.note}.` },
  commandRejected: { category: 'system', text: (e) => `Command "${e.command}" ignored (${e.reason})` },
};

/** How the core chronicle moments read (ETH-120). */
export const CORE_MOMENT_TEXT: MomentTextRecord = {
  stuck: {
    kind: HIGHLIGHT_STUCK,
    category: 'ai',
    text: (m, nameOf) => `${nameOf(m.actors[0] ?? 0)} got stuck${onFloor(m.depth)} and gave up on a goal for a while.`,
  },
};
