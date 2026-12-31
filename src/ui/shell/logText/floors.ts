/** Log wording for the floors domain's events (`src/sim/floors/`). One entry per event type. */
import { BONUS_SECTIONS, chartHeld, chartNeeded, encounterArticle, ENCOUNTERS, findDef, STRATA } from '../../../content';
import type { BranchSign, FloorsEvent } from '../../../sim';
import { who as monsterWho } from './combat';
import { defineHighlight, mention } from './types';
import type { LogTextRecord, MomentTextRecord } from './types';

export const HIGHLIGHT_CURSED_BARGAIN = defineHighlight({
  id: 'cursedBargainTaken',
  label: 'Cursed bargain taken',
  description: 'The party accepted a mid-run cursed modifier for a higher reward multiplier.',
});

/** An encounter by the name of its feature, linked to its Codex entry. */
function thing(encounter: string) {
  if (!ENCOUNTERS.has(encounter)) return encounter;
  const def = ENCOUNTERS.get(encounter);
  return mention(def.feature, def.name.toLowerCase());
}

/** "a snare": a trap with its article, linked to its Codex entry. */
function trapOf(trap: string) {
  const name = (findDef(trap)?.name ?? 'trap').toLowerCase();
  return [`${/^[aeiou]/.test(name) ? 'an' : 'a'} `, mention(trap, name)];
}

/** A section's gate by its feature's name, linked to its Codex entry, and the section's name. */
function gateOf(section: string) {
  const def = BONUS_SECTIONS.has(section) ? BONUS_SECTIONS.get(section) : undefined;
  if (def === undefined) return { gate: 'gate', way: section };
  return { gate: mention(def.gate, (findDef(def.gate)?.name ?? 'gate').toLowerCase()), way: def.name };
}

/** "The Chandlery, by the Laden Way": a branch as its sign names it. The stratum isn't linked, since a sign doesn't discover it. */
function signText(sign: BranchSign) {
  const stratum = STRATA.has(sign.stratum) ? STRATA.get(sign.stratum).name : sign.stratum;
  return [`${stratum}, by the `, mention(sign.routeType, findDef(sign.routeType)?.name ?? sign.routeType)];
}

export const FLOORS_LOG_TEXT: LogTextRecord<FloorsEvent> = {
  tookStairs: {
    category: 'discovery',
    text: (e, nameOf) =>
      e.dir === 'down' ? `${nameOf(e.actor)} goes down the stairs to floor ${e.depth}.` : `${nameOf(e.actor)} climbs the stairs to floor ${e.depth}.`,
  },
  routeChosen: {
    category: 'discovery',
    text: (e, nameOf) =>
      e.reason === undefined
        ? [`${nameOf(e.actor)} leads the party down to `, mention(e.stratum, e.name), '.']
        : ['The party takes the stairs to ', mention(e.stratum, e.name), `. ${e.reason}.`],
  },
  routeOrdered: {
    category: 'discovery',
    text: (e) =>
      e.fails === undefined
        ? `You send the party to the stairs to ${e.name}.`
        : [`You send the party to the stairs to ${e.name}. That way fails your contract: `, ...e.fails.flatMap((id, i) => [...(i === 0 ? [] : [' and ']), mention(id)]), '.'],
  },
  routeOrderCancelled: {
    category: 'discovery',
    text: () => 'You leave the route to the party.',
  },
  stairsCollapsed: {
    category: 'discovery',
    text: (e, nameOf) => `The other stairs collapse behind ${nameOf(e.actor)}. There is only one way on now.`,
  },
  forkSignsRead: {
    category: 'discovery',
    text: (e) => ['Two stairs lead down. The signs read: ', ...signText(e.usual), ', and ', ...signText(e.alternate), '.'],
  },
  forkScouted: {
    category: 'discovery',
    // Mid-sentence, so a stratum's leading "The" is lower case.
    text: (e) => {
      const [usual, ...restUsual] = signText(e.usual);
      const [alternate, ...restAlternate] = signText(e.alternate);
      const lower = (part: unknown) => String(part).replace(/^The /, 'the ');
      return ['Your survey of the way ahead: below this stratum the stairs part, to ', lower(usual), ...restUsual, ', and ', lower(alternate), ...restAlternate, '.'];
    },
  },
  routeFollowed: {
    category: 'discovery',
    text: (e) => ['The party follows the ', mention(e.routeType, e.name), '.'],
  },
  // `tookStairs` already says it; this is the hook other systems react to.
  floorEntered: {
    category: 'discovery',
    quiet: true,
    text: (e, nameOf) => `${nameOf(e.actor)} ${e.firstVisit ? 'discovers' : 'returns to'} floor ${e.depth}.`,
  },
  stratumEntered: {
    category: 'discovery',
    text: (e) => ['The party enters ', mention(e.stratum, e.name), e.fragments === undefined ? '.' : `. +${e.fragments} Chart Fragments.`],
  },
  leftDungeon: {
    category: 'discovery',
    text: (e, nameOf) =>
      e.party.length > 1 ? `${nameOf(e.actor)} leads the party up the stairs and out of the dungeon.` : `${nameOf(e.actor)} climbs the stairs and walks out of the dungeon.`,
  },
  gateSighted: {
    category: 'discovery',
    text: (e, nameOf) => {
      const { gate, way } = gateOf(e.section);
      return [`${nameOf(e.actor)} finds the `, gate, `, sealed, on the way to the ${way}. ${e.charted === true ? chartHeld(e.section) : chartNeeded(e.section)}`];
    },
  },
  gateOpened: {
    category: 'discovery',
    text: (e, nameOf) => {
      const { gate, way } = gateOf(e.section);
      return [`${nameOf(e.actor)} opens the `, gate, `. The way to the ${way} is open.`];
    },
  },
  sectionEntered: {
    category: 'discovery',
    text: (e) => `The party goes into the ${gateOf(e.section).way}.`,
  },
  sectionLeft: {
    category: 'discovery',
    text: (e) => `The party leaves the ${gateOf(e.section).way} (${e.reason}).`,
  },
  sectionGivenUp: {
    category: 'discovery',
    text: (e, nameOf) => {
      const { way } = gateOf(e.section);
      return e.reason === 'fled' ? `${nameOf(e.actor)} flees the ${way}. The party won’t go back this run.` : `The party is getting nowhere and gives up on the ${way}.`;
    },
  },
  floorCharted: {
    category: 'discovery',
    text: (e, nameOf) => `${nameOf(e.actor)} finds floor ${e.depth}, the one below, charted in the survey notes.`,
  },
  floorMapped: {
    category: 'discovery',
    text: (e) => `The survey notes map floor ${e.depth}: its walls, doors, stairs and gates are on the map, not seen yet.`,
  },
  ambushSprung: {
    category: 'discovery',
    text: (e, nameOf) => `The rubble walls of the camp burst as ${nameOf(e.actor)} steps in: ${e.count} ${e.count === 1 ? 'thing digs' : 'things dig'} out of them!`,
  },
  gateRefused: {
    category: 'system',
    text: (e, nameOf) => `${nameOf(e.actor)} can’t open it. ${e.reason}`,
  },
  groveOfferLost: {
    category: 'combat',
    text: () => 'The last Grove keeper falls. Their offer is lost.',
  },
  encounterSighted: {
    category: 'discovery',
    // Fountains have never announced themselves: the map shows them.
    quietWhen: (e) => e.encounter === 'encounter.fountain',
    text: (e, nameOf) => {
      const article = encounterArticle(ENCOUNTERS.has(e.encounter) ? ENCOUNTERS.get(e.encounter) : { name: e.encounter });
      return [`${nameOf(e.actor)} sees ${article} `, thing(e.encounter), '.'];
    },
  },
  trapFound: {
    category: 'discovery',
    text: (e, nameOf) => {
      const trap = trapOf(e.trap);
      if (e.how === 'marked') return ['The Tripwire Ledger marks ', ...trap, ' on this floor.'];
      return e.how === 'searched' ? [`${nameOf(e.actor)}'s search turns up `, ...trap, '.'] : [`${nameOf(e.actor)} notices `, ...trap, '.'];
    },
  },
  trapSprung: {
    category: 'combat',
    quietWhen: (e) => e.visible === false,
    text: (e, nameOf) => {
      const subject = monsterWho(e.actor, e.actorDef, nameOf, true, e.names);
      return e.disarming === true ? [...subject, ' fails to disarm ', ...trapOf(e.trap), ', and it springs.'] : [...subject, ' springs ', ...trapOf(e.trap), '.'];
    },
  },
  trapDisarmed: {
    category: 'discovery',
    text: (e, nameOf) => [`${nameOf(e.actor)} disarms `, ...trapOf(e.trap), '.'],
  },
  scenerySighted: {
    category: 'discovery',
    quietWhen: () => true,
    text: (e, nameOf) => [`${nameOf(e.actor)} sees a `, mention(e.def, (findDef(e.def)?.name ?? 'thing').toLowerCase()), '.'],
  },
  curtainSighted: {
    category: 'discovery',
    text: (e, nameOf) => [
      `${nameOf(e.actor)} sees the `,
      mention(e.def, (findDef(e.def)?.name ?? 'curtain').toLowerCase()),
      '. Its boughs hide what lies beyond, and nothing hostile will pass under them.',
    ],
  },
  encounterUsed: {
    category: 'discovery',
    text: (e, nameOf) => {
      const def = ENCOUNTERS.has(e.encounter) ? ENCOUNTERS.get(e.encounter) : undefined;
      const [one, many] = def?.unit ?? ['use', 'uses'];
      const left = e.left === null || e.left === 0 ? '.' : ` (${e.left} ${e.left === 1 ? one : many} left).`;
      const choice = def?.choices?.find((c) => c.id === e.choice);
      return [
        `${nameOf(e.actor)} ${def?.verb.present ?? 'uses'} the `,
        thing(e.encounter),
        ...(e.outcomeId === undefined
          ? [choice === undefined ? '' : `: ${choice.label}`]
          : [': ', findDef(e.outcomeId) === undefined ? e.outcomeId : mention(e.outcomeId, (findDef(e.outcomeId)?.name ?? e.outcomeId).toLowerCase())]),
        left,
        e.why === undefined ? '' : ` ${e.why}.`,
      ];
    },
  },
  tempered: {
    category: 'discovery',
    text: (e, nameOf) => [
      `${nameOf(e.actor)}’s gear is tempered at the `,
      thing(e.encounter),
      e.enchant === 0 ? ', and comes out plain and clean: ' : ': ',
      mention(e.item, e.name),
      '.',
    ],
  },
  temperSalvaged: {
    category: 'discovery',
    text: (e, nameOf) => [`Nothing of ${nameOf(e.actor)}’s takes a temper. The party salvages ${e.gold} gold at the `, thing(e.encounter), '.'],
  },
  encounterGranted: {
    category: 'discovery',
    text: (e, nameOf) => {
      if (e.item === undefined) return [`${nameOf(e.actor)} finds ${e.gold ?? 0} gold in the `, thing(e.encounter), '.'];
      const name = e.name ?? findDef(e.item)?.name ?? e.item;
      const count = e.qty === 1 ? '' : ` ×${e.qty}`;
      const what = e.identified === false ? name : mention(e.item, name);
      const [before, after] = (ENCOUNTERS.has(e.encounter) ? ENCOUNTERS.get(e.encounter).grantText : undefined)?.split('{item}') ?? [];
      // Item names take no article in the log (`combat.ts`).
      if (before !== undefined) return [before, what, `${count}${after ?? ''}`];
      return [`${nameOf(e.actor)} finds `, what, `${count} in the `, thing(e.encounter), '.'];
    },
  },
  encounterSpawned: {
    category: 'discovery',
    text: (e) => ['Something stirs near the ', thing(e.encounter), '.'],
  },
  encounterWoke: {
    category: 'discovery',
    text: (e, nameOf) => ['The ', thing(e.encounter), ` wakes whatever stood dormant, and draws it to ${nameOf(e.actor)}.`],
  },
  encounterSpent: {
    category: 'discovery',
    text: (e) => ['The ', thing(e.encounter), ` ${ENCOUNTERS.has(e.encounter) ? (ENCOUNTERS.get(e.encounter).spent?.log ?? 'is used up') : 'is used up'}.`],
  },
  stairsRevealed: {
    category: 'discovery',
    text: (e, nameOf) => [`${nameOf(e.actor)} marks the way down (`, mention(e.source, findDef(e.source)?.name ?? e.source), ').'],
  },
  cursedBargainTaken: {
    category: 'discovery',
    highlight: HIGHLIGHT_CURSED_BARGAIN,
    text: (e, nameOf) => [
      `${nameOf(e.actor)} takes on ${e.label} at the `,
      thing(e.encounter),
      ` (+${Math.round(e.rewardBonus * 100)}% rewards).`,
    ],
  },
  dungeonStirred: {
    category: 'discovery',
    text: () => 'The dungeon stirs.',
  },
  floorTimeLow: {
    category: 'discovery',
    text: (e) => `Time runs short on floor ${e.depth}: ${e.left} ${e.left === 1 ? 'turn' : 'turns'} before hunters come.`,
  },
  huntersArrived: {
    category: 'discovery',
    text: (e) => `Hunters have taken up the party’s trail on floor ${e.depth}.`,
  },
  unquietArrived: {
    category: 'discovery',
    text: (e) => `Something new is moving about on floor ${e.depth}.`,
  },
  floorRespawned: {
    category: 'discovery',
    quiet: true,
    text: (e) =>
      e.surged === true
        ? `${e.count} deep ${e.count === 1 ? 'creature surges' : 'creatures surge'} onto floor ${e.depth}.`
        : `${e.count} new ${e.count === 1 ? 'creature stirs' : 'creatures stir'} on floor ${e.depth}.`,
  },
};

export const FLOORS_MOMENT_TEXT: MomentTextRecord = {
  cursedBargainTaken: {
    kind: HIGHLIGHT_CURSED_BARGAIN,
    category: 'discovery',
    text: (m, nameOf) => {
      const what = m.ids[0] !== undefined && ENCOUNTERS.has(m.ids[0]) ? ENCOUNTERS.get(m.ids[0]).name.toLowerCase() : 'cursed bargain';
      const pct = m.amount === undefined ? '' : ` (+${m.amount}% rewards)`;
      return `${nameOf(m.actors[0] ?? 0)} took a bargain at the ${what}${pct}${m.depth > 0 ? ` on floor ${m.depth}` : ''}.`;
    },
  },
};
