/**
 * Features: things built into a tile, such as doors and stairs (later altars, graves and
 * fountains). In the sim each one is an entity whose `def` is one of these ids.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape, glyphSchema } from './schema';
import type { Glyph } from './schema';

export interface FeatureDef extends Def {
  /** The look in the Codex, and on the map when no state below applies. */
  readonly glyph: Glyph;
  /**
   * The look in each state, keyed by state name: a door is `closed` or `open`. The map draws a
   * feature in state `s` with glyph id `<def id>.<s>`.
   */
  readonly states?: Readonly<Record<string, Glyph>>;
}

export const FEATURES = new Registry<FeatureDef>('feature');

export const FEATURE_KIND: ContentKind<FeatureDef> = {
  registry: FEATURES,
  schema: z.strictObject({
    ...defShape('feature'),
    glyph: glyphSchema,
    states: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/, 'state names must be lowercase'), glyphSchema).optional(),
  }),
};

/** Registers a feature def and returns it. Its shape is checked by `validateContent`. */
export function defineFeature(def: FeatureDef): FeatureDef {
  return FEATURES.register(def);
}

const DOOR_CLOSED: Glyph = { ch: '+', color: '#c08a4a' };

export const FEATURE_DOOR = defineFeature({
  id: 'feature.door',
  name: 'Door',
  description:
    'A heavy plank door on iron hinges. Shut, it blocks sight and has to be opened before anyone can pass. ' +
    'A doorway can only be entered or left straight on, never diagonally.',
  hint: 'Iron hinges in a stone threshold, holding the next room’s secret shut.',
  tags: ['door'],
  glyph: DOOR_CLOSED,
  states: { closed: DOOR_CLOSED, open: { ch: "'", color: '#c08a4a' } },
});

export const FEATURE_STAIRS_UP = defineFeature({
  id: 'feature.stairs_up',
  name: 'Stairs up',
  description: 'Steps climbing back toward the surface. On the first floor they lead out of the dungeon.',
  hint: 'Worn steps rising toward paler air and the way home.',
  tags: ['stairs'],
  glyph: { ch: '<', color: '#ffffff', bold: true },
});

export const FEATURE_STAIRS_DOWN = defineFeature({
  id: 'feature.stairs_down',
  name: 'Stairs down',
  description: 'Steps descending to the next floor, where the dark is deeper and the danger greater.',
  hint: 'Cut stone steps sinking into colder dark below.',
  tags: ['stairs'],
  glyph: { ch: '>', color: '#ffffff', bold: true },
});

/** The staircase a route fork's choice brought down, and its twin where the branches rejoin (ETH-297). Walked over freely. */
export const FEATURE_COLLAPSED_STAIRS = defineFeature({
  id: 'feature.collapsed_stairs',
  name: 'Collapsed stairs',
  description: 'Rubble where a staircase used to be. Nobody is getting through.',
  hint: 'A slope of broken stone where steps once ran.',
  tags: ['stairs'],
  glyph: { ch: ':', color: '#a39a8c' },
});

const FOUNTAIN_FLOWING: Glyph = { ch: '{', color: '#4f8fd9' };

/** A fountain (ETH-072): drink from it while standing on it, for a draught from `DRAUGHTS`. */
export const FEATURE_FOUNTAIN = defineFeature({
  id: 'feature.fountain',
  name: 'Fountain',
  description:
    'A stone basin fed by a spring deep in the rock. Anyone standing on it can drink, and each drink is a draught ' +
    'of chance: most often it mends wounds, sometimes it sharpens the eyes or turns the stomach, and sometimes it ' +
    'is only water. A fountain holds a few draughts before it runs dry. Adventurers drink when hurt and carrying ' +
    'no healing potion, and skip fountains whose last tasted draught was harmful.',
  hint: 'A brimming stone basin whose water may mend or sicken.',
  tags: ['fountain'],
  glyph: FOUNTAIN_FLOWING,
  states: { flowing: FOUNTAIN_FLOWING, dry: { ch: '{', color: '#5b6573' } },
});

const CACHE_GUARDED: Glyph = { ch: '&', color: '#e0b84a', bold: true };

/**
 * A guarded cache (ETH-045): a marker over a stash of one named artifact, with a pack of monsters
 * set to guard the room. It has no behavior of its own: the artifact is an ordinary floor item on
 * the tile, and the marker turns `open` once it is taken.
 */
export const FEATURE_CACHE = defineFeature({
  id: 'feature.cache',
  name: 'Guarded cache',
  description:
    'A hidden stash, and something is guarding it. Every cache holds one named artifact, lying on the marked tile, ' +
    'and a pack of monsters set to guard the room it is in. A party that wants the artifact has to fight for it, ' +
    'and a cautious or hurried one steers clear of the room unless it is the only way on. When the party first sees one, you are asked whether ' +
    'to go for it or steer around; unanswered, the party’s stance decides.',
  hint: 'A glint of gold in a chamber that someone, or something, is watching over.',
  tags: ['cache'],
  glyph: CACHE_GUARDED,
  states: { guarded: CACHE_GUARDED, open: { ch: '&', color: '#6b5f3a' } },
});

/** Active-floor turns before a slain monster's corpse decays away (ETH-179). */
export const CORPSE_DECAY_TURNS = 25;

/** A slain living monster's remains (ETH-179): Codex entry and map glyph for `CombatState.corpses`. */
export const FEATURE_CORPSE = defineFeature({
  id: 'feature.corpse',
  name: 'Corpse',
  description:
    'The fresh remains of a slain living foe. Folk bound to the briar-woods can spend a turn on or beside a body ' +
    `to consume it and mend their wounds. Bodies decay after ${CORPSE_DECAY_TURNS} turns on an active floor. Undead, ` +
    'constructs, swarms and creatures of stone leave no body to consume.',
  hint: 'Warm remains left behind by the living, quick to fade back into the dark.',
  tags: ['corpse'],
  glyph: { ch: '%', color: '#c9887a' },
});

/** Codex entry for the companion combat system (ETH-123). */
export const FEATURE_COMPANION = defineFeature({
  id: 'feature.companion',
  name: 'Companion',
  description:
    'A temporary ally with its own turns. Companions defend their leader and follow nearby leaders through stairs when able. ' +
    'They use party-wide modifiers and are unaffected by monster-only modifiers. Their kills earn the party Trophies and share XP among nearby adventurers. ' +
    'Companions have no XP share or loot drops. The party can leave, descend or wipe even while a companion is elsewhere or still alive.',
  hint: 'Fight alongside an ally such as a summon, a pet, a ghost, a recruit or an escort.',
  tags: ['companion'],
  glyph: { ch: '+', color: '#4ad295' },
});

/** A lasting floor zone placed by an ability (ETH-209): Codex entry for hover inspect and log links. */
export const FEATURE_GROUND_ZONE = defineFeature({
  id: 'feature.ground_zone',
  name: 'Ground zone',
  description:
    'A lasting area laid across floor tiles in line of sight of its center, clipped by stone walls and closed doors. ' +
    'Each active turn it acts on living allies, foes, or both within its reach before fading away; vacated floors ' +
    'freeze until the party returns. Zones of different kinds stack freely, while overlapping zones of the same kind ' +
    'apply only their longest-lasting instance.',
  hint: 'Lingering ground touched by steel or spell, blessing allies or burning foes each turn.',
  tags: ['zone'],
  glyph: { ch: '~', color: '#4ad295' },
});
