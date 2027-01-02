/**
 * The bounty givers (ETH-030, CLAUDE.md §6, Quests): things found in the dungeon that hand the party a
 * bounty when used, a caged captive, a leaning shrine and a dead delver's last letter. Each is an
 * ordinary encounter with the `bounty` outcome; which bounty it holds is secret until it is used.
 *
 * What they ask is in `foundBounties.ts`, where they are placed is the sim's
 * `src/sim/quests/bountyGivers.ts`, and how often is `BOUNTY_GIVER_WINDOWS` here.
 */
import { defineEncounter } from './encounters';
import type { EncounterDef } from './encounters';
import { defineFeature } from './features';
import type { Glyph } from './schema';

/** One independent chance of a giver on one of the floors `from` to `to`, never on a stratum's last floor. */
export interface BountyGiverWindow {
  readonly from: number;
  readonly to: number;
  readonly chance: number;
}

/** Each dungeon's windows. A dungeon not listed has no givers. */
export const BOUNTY_GIVER_WINDOWS: Readonly<Record<string, readonly BountyGiverWindow[]>> = {
  'dungeon.old_delve': [{ from: 2, to: 7, chance: 0.5 }],
  'dungeon.underfold': [
    { from: 2, to: 8, chance: 0.5 },
    { from: 9, to: 16, chance: 0.5 },
  ],
};

/** The share of a shrine's or letter's requests that are kills; a captive's always is. */
export const BOUNTY_GIVER_KILL_SHARE = 0.6;

const TAKEN = 'The party takes the bounty on at once: it costs nothing, uses no bounty slot, and failing it costs nothing.';
const WALKS = 'A calm party walks up to 8 steps out of its way for it, and a Bounty hunter up to 30.';

const CAGE_SHUT: Glyph = { ch: 'Ĥ', color: '#e89a5a', bold: true };
const SHRINE_WAITING: Glyph = { ch: 'Ŧ', color: '#c58be0', bold: true };
const LETTER_UNREAD: Glyph = { ch: 'Ŀ', color: '#ece3c8', bold: true };

export const FEATURE_CAPTIVE_CAGE = defineFeature({
  id: 'feature.captive_cage',
  name: 'Captive’s cage',
  description:
    'A cage of lashed timber and scrap iron with somebody still alive inside. Open its latch from beside it: the captive ' +
    'names the creatures that took them, asks the party to pay them back, and leaves by its own road. It never joins the party.',
  hint: 'Somebody rattling bars in the dark.',
  tags: ['bounty_giver'],
  glyph: CAGE_SHUT,
  states: { ready: CAGE_SHUT, spent: { ch: 'ĥ', color: '#85705f' } },
});

export const FEATURE_LEANING_SHRINE = defineFeature({
  id: 'feature.leaning_shrine',
  name: 'Leaning shrine',
  description:
    'A waist-high stone shrine, tipped on its footing, with old offerings still in the dust. Kneel beside it once and it ' +
    'asks for something: a death, a taste of water, or the dungeon’s hidden snares brought to light.',
  hint: 'A tipped stone with a bowl at its foot, waiting to be asked.',
  tags: ['bounty_giver'],
  glyph: SHRINE_WAITING,
  states: { ready: SHRINE_WAITING, spent: { ch: 'ŧ', color: '#776b80' } },
});

export const FEATURE_LAST_LETTER = defineFeature({
  id: 'feature.last_letter',
  name: 'Last letter',
  description:
    'A delver who got no further, and a sealed letter still in their hand. Read it from beside them, once: it asks the ' +
    'party to avenge them, carry it deeper than they managed to go, or collect gold on different floors.',
  hint: 'A fallen delver holding something they meant to deliver.',
  tags: ['bounty_giver'],
  glyph: LETTER_UNREAD,
  states: { ready: LETTER_UNREAD, spent: { ch: 'ŀ', color: '#8a8474' } },
});

function giver(def: Omit<EncounterDef, 'reach' | 'uses' | 'outcome' | 'ai' | 'tags'>): EncounterDef {
  // `desire` 0: only the bounty rules walk to one (`cond.bounty_target`), never "use something".
  return defineEncounter({ ...def, reach: 'adjacent', uses: 1, outcome: { kind: 'bounty' }, ai: { desire: 0 }, tags: ['bounty_giver'] });
}

export const ENCOUNTER_CAPTIVE_CAGE = giver({
  id: 'encounter.captive_cage',
  name: FEATURE_CAPTIVE_CAGE.name,
  description: `Open the cage you are standing beside. The captive asks for the death of some of its captors. ${TAKEN} ${WALKS}`,
  feature: FEATURE_CAPTIVE_CAGE.id,
  verb: { base: 'open', present: 'opens', gerund: 'opening' },
  spent: { reason: 'stands empty', log: 'stands empty' },
});

export const ENCOUNTER_LEANING_SHRINE = giver({
  id: 'encounter.leaning_shrine',
  name: FEATURE_LEANING_SHRINE.name,
  description: `Kneel at the shrine you are standing beside and hear what it asks. ${TAKEN} ${WALKS}`,
  feature: FEATURE_LEANING_SHRINE.id,
  verb: { base: 'kneel at', present: 'kneels at', gerund: 'kneeling at' },
  spent: { reason: 'has fallen silent', log: 'falls silent' },
});

export const ENCOUNTER_LAST_LETTER = giver({
  id: 'encounter.last_letter',
  name: FEATURE_LAST_LETTER.name,
  description: `Read the letter you are standing beside. ${TAKEN} ${WALKS}`,
  feature: FEATURE_LAST_LETTER.id,
  verb: { base: 'read', present: 'reads', gerund: 'reading' },
  spent: { reason: 'has been read', log: 'has been read' },
});

/** The three givers' encounter ids. The order feeds the placement shuffle. */
export const BOUNTY_GIVER_IDS: readonly string[] = [ENCOUNTER_CAPTIVE_CAGE.id, ENCOUNTER_LEANING_SHRINE.id, ENCOUNTER_LAST_LETTER.id];

/** What the log says when each giver hands its bounty over. */
export const BOUNTY_GIVER_PLEAS: Readonly<Record<string, string>> = {
  [ENCOUNTER_CAPTIVE_CAGE.id]: 'The captive asks the party to pay back its captors, and slips away into the dark.',
  [ENCOUNTER_LEANING_SHRINE.id]: 'A voice under the stone names what it wants.',
  [ENCOUNTER_LAST_LETTER.id]: 'The letter asks one last thing of whoever finds it.',
};
