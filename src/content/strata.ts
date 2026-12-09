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

// Each stratum keeps its ETH-229 placeholder id; the name, text and ecology are final (ETH-235, ETH-236, ETH-237).
// Danger decides what can spawn, never these weights.

/**
 * Ecology rule for a stratum (ETH-235, shared with ETH-236): `allowTags` lists the families that live
 * here (family keys) and `tagWeights` boosts those to 1.5. Anything not listed is cut, and a family
 * added later is cut too, because `allowTags` is closed by default (a zero weight would leak it in
 * at the default 1). A monster from a neighboring stratum that may drift in is named by its own
 * monster key in `allowTags`, with about 0.3 in `tagWeights`, which replaces its family's weight.
 * The Weeping Outworks has no inbound edges: its neighbors live below it.
 */
export const STRATUM_UPPER_WORKINGS = defineStratum({
  id: 'stratum.upper_workings',
  name: 'The Weeping Outworks',
  description:
    'Water drips from every beam, and the lamplight shows green on the walls. Crowds of small things have settled ' +
    'among the old tool racks and fungus beds, and a fresh company learns here to fight a room, not just a corridor.',
  hint: 'Dripping timbers and green lamplight in the shallow workings.',
  tags: ['stratum'],
  ecology: {
    allowTags: ['vermin', 'mossfolk', 'fungi', 'bogkin'],
    tagWeights: { vermin: 1.5, mossfolk: 1.5, fungi: 1.5, bogkin: 1.5 },
  },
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

/**
 * The third band (ETH-237). The Restless dead and Giants are the core families (by family key), the
 * Sablewing swarm is the page's one bat family member (by monster key, so no other Vermin leaks in),
 * and the deep Constructs come in only as edge monsters at 0.3. Every other monster is cut.
 */
export const STRATUM_LOWER_WORKINGS = defineStratum({
  id: 'stratum.lower_workings',
  name: 'The Buried Vigil',
  description:
    'A sealed hall under the mine, where something was kept and the keepers never left. Few foes live here, ' +
    'and each of them is heavy; the dead hold their posts and a chant still rises from somewhere below.',
  hint: 'A sealed hall of pillars, with a chant somewhere in the dark.',
  tags: ['stratum'],
  ecology: {
    allowTags: ['restless_dead', 'giants', 'sablewing_swarm', 'clinker_automaton', 'shoring_post_brace'],
    tagWeights: { restless_dead: 1.5, giants: 1.5, sablewing_swarm: 1.5, clinker_automaton: 0.3, shoring_post_brace: 0.3 },
  },
});
