/**
 * Dungeon strata (ETH-229): themed bands of a few floors. A dungeon lists its strata top to
 * bottom (`DungeonDef.strata`) and each stratum names its theme (monster ecology, floor type, name
 * and flavor for the Codex) plus an optional mini-boss slot for the last floor of the band. How
 * many floors each band gets is rolled per run from the seed and stays hidden (`src/sim/floors/stratum.ts`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { DungeonDef, DungeonEcology } from './dungeons';
import { ecologySchema } from './dungeons';
import type { ContentKind } from './kind';
import { defShape, idSchema } from './schema';

export interface StratumDef extends Def {
  /** Replaces the dungeon's ecology on this stratum's floors (never merged). */
  readonly ecology?: DungeonEcology;
  /** The floor type its floors are built from, else the dungeon's. */
  readonly floorType?: string;
  /** The monster that guards the stairs down on the stratum's last floor. Filled in by ETH-041 / ETH-052. */
  readonly miniBoss?: { readonly monster: string };
}

export const STRATA = new Registry<StratumDef>('stratum');

export const STRATUM_KIND: ContentKind<StratumDef> = {
  registry: STRATA,
  schema: z.strictObject({
    ...defShape('stratum'),
    ecology: ecologySchema.optional(),
    floorType: idSchema('floor').optional(),
    miniBoss: z.strictObject({ monster: idSchema('monster') }).optional(),
  }),
  refs: (def) => [
    ...(def.floorType === undefined ? [] : [{ path: 'floorType', kind: 'floor type', id: def.floorType }]),
    ...(def.miniBoss === undefined ? [] : [{ path: 'miniBoss.monster', kind: 'monster', id: def.miniBoss.monster }]),
  ],
};

/** Registers a stratum and returns it. Its shape is checked by `validateContent`. */
export function defineStratum(def: StratumDef): StratumDef {
  return STRATA.register(def);
}

/**
 * The floors each stratum can possibly cover on any roll: from one past the sum of the earlier
 * minimums to the sum of the earlier maximums plus its own. For content checks (ETH-143); never
 * used by a run, which knows its rolled spans.
 */
export function stratumPossibleSpans(dungeon: DungeonDef): { stratum: string; from: number; to: number }[] {
  let min = 0;
  let max = 0;
  return (dungeon.strata ?? []).map((r) => {
    const span = { stratum: r.stratum, from: min + 1, to: max + r.length.max };
    min += r.length.min;
    max += r.length.max;
    return span;
  });
}

// Placeholder themes for the Old Delve: ETH-235, ETH-236 and ETH-237 give them their final names and monster families.
// Today's Old Delve has no ecology, so each only leans the spawn weights toward the families whose
// Danger bands it covers (Danger decides what can spawn, never these weights).
export const STRATUM_UPPER_WORKINGS = defineStratum({
  id: 'stratum.upper_workings',
  name: 'The Mossy Galleries',
  description: 'Cut galleries where small folk and beasts have settled among the old tool racks and fungus beds.',
  hint: 'Galleries where something has made a home among the tool racks.',
  tags: ['stratum'],
  ecology: { tagWeights: { beast: 1.5, small_folk: 1.5, fungus: 1.5, swarm: 1.5 } },
});

/**
 * The second band (ETH-236). Core families (Delvers, Constructs, Tunnel beasts, Bogkin) are boosted
 * by family key; the page's edge spawns from the neighboring strata come in at 0.3 by monster key;
 * every other monster is cut (allowTags). Danger still decides what can spawn.
 */
export const STRATUM_MIDDLE_WORKINGS = defineStratum({
  id: 'stratum.middle_workings',
  name: 'The Lampless Galleries',
  description:
    'The miners’ own tunnels. Their lanterns went out, and something fed on the light. Warbands still work their old shifts here, beside the mine’s own machines.',
  hint: 'Tunnels where the lamps have all gone out.',
  tags: ['stratum'],
  ecology: {
    allowTags: [
      'delvers', 'constructs', 'tunnel_beasts', 'bogkin',
      'moss_tender', 'ashmite_swarm', 'bone_gnawer', 'lantern_cap', 'tuskback_boar', 'crypt_sentinel', 'cavern_brute', 'sablewing_swarm',
    ],
    tagWeights: {
      delvers: 1.5, constructs: 1.5, tunnel_beasts: 1.5, bogkin: 1.5,
      moss_tender: 0.3, ashmite_swarm: 0.3, bone_gnawer: 0.3, lantern_cap: 0.3, tuskback_boar: 0.3, crypt_sentinel: 0.3, cavern_brute: 0.3, sablewing_swarm: 0.3,
    },
  },
});

export const STRATUM_LOWER_WORKINGS = defineStratum({
  id: 'stratum.lower_workings',
  name: 'The Hollow Cuts',
  description: 'Cuts hollowed wider than any crew could have dug. Whatever is down here is big, and has been waiting.',
  hint: 'Cuts far wider than a pick could make.',
  tags: ['stratum'],
  ecology: { tagWeights: { giant: 1.5, undead: 1.5 } },
});
