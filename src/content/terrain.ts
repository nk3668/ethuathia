/**
 * Terrain: what a tile is made of. The sim stores terrain as small codes in a grid and maps each
 * code to one of these ids (`TERRAIN_IDS` in `src/sim/state.ts`); names, glyphs and Codex text
 * live here.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape, glyphSchema } from './schema';
import type { Glyph } from './schema';

export interface TerrainDef extends Def {
  readonly glyph: Glyph;
}

export const TERRAIN = new Registry<TerrainDef>('terrain');

export const TERRAIN_KIND: ContentKind<TerrainDef> = {
  registry: TERRAIN,
  schema: z.strictObject({ ...defShape('terrain'), glyph: glyphSchema }),
};

/** Registers a terrain def and returns it. Its shape is checked by `validateContent`. */
export function defineTerrain(def: TerrainDef): TerrainDef {
  return TERRAIN.register(def);
}

export const TERRAIN_WALL = defineTerrain({
  id: 'terrain.wall',
  name: 'Wall',
  description: 'Solid rock. Nothing walks through it and nothing sees past it.',
  tags: ['solid'],
  glyph: { ch: '#', color: '#b9c2ce' },
});

export const TERRAIN_FLOOR = defineTerrain({
  id: 'terrain.floor',
  name: 'Floor',
  description: 'Bare stone underfoot, worn smooth by whoever came this way before.',
  tags: [],
  glyph: { ch: '.', color: '#6f7a89' },
});

export const TERRAIN_DEEP_WATER = defineTerrain({
  id: 'terrain.deep_water',
  name: 'Deep water',
  description:
    'Water too deep to stand in, but not deep enough to drown in. Wading through it takes twice as long as walking, ' +
    'and nothing is lost or harmed by it. Sight and shots cross it. Swimmers ignore the slowdown.',
  tags: ['wet'],
  glyph: { ch: '≈', color: '#2f6fb0' },
});

export const TERRAIN_FIRE_VENT = defineTerrain({
  id: 'terrain.fire_vent',
  name: 'Fire vent',
  description:
    'A grate over a channel of furnace heat. It can be walked, seen and shot across, but entering one, or starting a turn ' +
    'on one, sets the walker Burning for 2 turns, and status resistance does not shorten it. Parties and most monsters go ' +
    'round, cross only when there is no other way or while fleeing with the health for it, and step off rather than stand on one. Ember-touched monsters are not burned.',
  tags: ['fire'],
  glyph: { ch: '^', color: '#e2602c' },
});

export const TERRAIN_SPORE_BED = defineTerrain({
  id: 'terrain.spore_bed',
  name: 'Spore bed',
  description:
    'Soft fungal ground that gives under your boots. A step onto it takes half again as long as walking, and stepping ' +
    'on from firm ground makes the walker Drowsy for 3 turns, shoved or swapped on included. Status resistance can ' +
    'shorten that. Nothing is harmed by it, and sight and shots cross it. Fungi and Mossfolk live on it and feel neither.',
  tags: ['fungal'],
  glyph: { ch: '•', color: '#a27fc4' },
});
