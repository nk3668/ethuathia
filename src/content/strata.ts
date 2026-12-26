/**
 * Dungeon strata (ETH-229): themed bands of a few floors. A dungeon lists its strata top to
 * bottom (`DungeonDef.strata`) and each stratum names its theme (monster ecology, floor type, name
 * and flavor for the Codex) plus an optional mini-boss slot for the last floor of the band. How
 * many floors each band gets is rolled per run from the seed and stays hidden (`src/sim/floors/stratum.ts`).
 */
import { z } from 'zod';
import { contractFoes } from './contracts';
import { Registry } from '../core';
import type { Def } from '../core';
import { LOST_CHARTS } from './charts';
import { FAMILIES, familyKey } from './families';
import type { DungeonDef, DungeonEcology, DungeonEncounterProfile } from './dungeons';
import { DUNGEONS, ecologySchema, encountersSchema } from './dungeons';
import type { ContentKind } from './kind';
import { MONSTERS } from './monsters';
import { defShape, idSchema, positiveInt } from './schema';

/** A stratum's mini-boss (ETH-041): the unique that guards its last floor, and the monsters that stand with it. */
export interface MiniBossDef {
  /** A `unique` monster def. */
  readonly monster: string;
  /** The guard around it: each entry is `count.min` to `count.max` of a (non-unique) monster. */
  readonly guards: readonly { readonly monster: string; readonly count: { readonly min: number; readonly max: number } }[];
}

export interface StratumDef extends Def {
  /** Replaces the dungeon's ecology on this stratum's floors (never merged). */
  readonly ecology?: DungeonEcology;
  /** The floor type its floors are built from, else the dungeon's. */
  readonly floorType?: string;
  /** The unique that guards the stairs down on the stratum's last floor, with its guard (ETH-041). */
  readonly miniBoss?: MiniBossDef;
  /** Chart Fragments paid for first reaching this stratum in a run (ETH-300). */
  readonly arrivalFragments?: number;
  /** The Lost Chart its mini-boss carries (`chart.*`, ETH-300). */
  readonly lostChart?: string;
  /**
   * Encounter fields for this stratum's floors, merged field by field over the dungeon's own
   * (ETH-230): a field left out keeps the dungeon's value, and a whole object such as
   * `templateRamp` replaces it.
   */
  readonly encounters?: DungeonEncounterProfile;
  /**
   * Placeholder stopgap (ETH-230, removed by ETH-315 or the strata items): monsters on these floors are
   * drawn as if the Danger were at most this, because the bestiary is thin above Danger 16.
   */
  readonly dangerCap?: number;
  /** The share of a floor's open tiles that spore beds cover (ETH-325); none without it. */
  readonly sporeShare?: number;
}

export const STRATA = new Registry<StratumDef>('stratum');

export const STRATUM_KIND: ContentKind<StratumDef> = {
  registry: STRATA,
  schema: z.strictObject({
    ...defShape('stratum'),
    ecology: ecologySchema.optional(),
    floorType: idSchema('floor').optional(),
    encounters: encountersSchema.optional(),
    dangerCap: positiveInt.optional(),
    sporeShare: z.number().gt(0).max(0.5).optional(),
    arrivalFragments: positiveInt.optional(),
    lostChart: idSchema('chart').optional(),
    miniBoss: z
      .strictObject({
        monster: idSchema('monster'),
        guards: z.array(
          z
            .strictObject({ monster: idSchema('monster'), count: z.strictObject({ min: positiveInt, max: positiveInt }) })
            .refine((g) => g.count.min <= g.count.max, { message: 'count.min must not be above count.max', path: ['count'] }),
        ),
      })
      .optional(),
  }),
  refs: (def) => [
    ...(def.lostChart === undefined ? [] : [{ path: 'lostChart', kind: 'lost chart', id: def.lostChart }]),
    ...(def.floorType === undefined ? [] : [{ path: 'floorType', kind: 'floor type', id: def.floorType }]),
    ...(def.miniBoss === undefined
      ? []
      : [
          { path: 'miniBoss.monster', kind: 'monster', id: def.miniBoss.monster },
          ...def.miniBoss.guards.map((g, i) => ({ path: `miniBoss.guards[${i}].monster`, kind: 'monster', id: g.monster })),
        ]),
  ],
  // The mini-boss is a unique and its guard never is (a unique may stand only once). The boss flag (ETH-238)
  // marks exactly the mini-bosses and the slay contracts' foes (ETH-026): every one has it, and no other monster does.
  check: (defs) => {
    // The whole registry, not `defs`: the check is also run on one stratum at a time (test/sim/uniques.test.ts), which would flag every other boss.
    const placed = new Set([...STRATA.all().flatMap((d) => (d.miniBoss === undefined ? [] : [d.miniBoss.monster])), ...contractFoes().map((f) => f.monster)]);
    const stray = MONSTERS.all()
      .filter((m) => m.boss === true && !placed.has(m.id))
      .map((m) => `monster "${m.id}": has the boss flag but no stratum places it as its mini-boss`);
    return [...stray, ...miniBossProblems(defs), ...lostChartProblems(defs)];
  },
};

function miniBossProblems(defs: readonly StratumDef[]): string[] {
  return defs.flatMap((d) => {
    const boss = d.miniBoss;
    if (boss === undefined) return [];
    const out: string[] = [];
    if (MONSTERS.has(boss.monster) && MONSTERS.get(boss.monster).unique === true && MONSTERS.get(boss.monster).boss !== true) out.push(`stratum "${d.id}": mini-boss "${boss.monster}" lacks the boss flag`);
    if (MONSTERS.has(boss.monster) && MONSTERS.get(boss.monster).unique !== true) out.push(`stratum "${d.id}": mini-boss "${boss.monster}" is not a unique`);
    for (const g of boss.guards) {
      if (MONSTERS.has(g.monster) && MONSTERS.get(g.monster).unique === true) out.push(`stratum "${d.id}": guard "${g.monster}" is a unique`);
    }
    return out;
  });
}

/**
 * The families that live in a stratum (ETH-417), as family keys in the order its ecology lists them: every one it
 * allows by family, whatever its weight. A single monster let in from a neighbor is named by its own key, so it
 * doesn't count.
 */
export function stratumFamilyKeys(def: StratumDef): string[] {
  const families = new Set(FAMILIES.all().map((f) => familyKey(f.id)));
  return (def.ecology?.allowTags ?? []).filter((tag) => families.has(tag));
}

/**
 * True if some dungeon offers one of the two strata as the other's alternate, so a run only ever has one of them,
 * and no dungeon has both on its main line, where a run would pass through both.
 */
function areAlternates(a: string, b: string): boolean {
  const lists = DUNGEONS.all().map((d) => d.strata ?? []);
  const paired = lists.some((refs) => refs.some((r) => (r.stratum === a && r.alternate === b) || (r.stratum === b && r.alternate === a)));
  return paired && !lists.some((refs) => [a, b].every((id) => refs.some((r) => r.stratum === id)));
}

/**
 * A Lost Chart needs a mini-boss to carry it, and only one stratum carries each chart, except that
 * an alternate carries the chart of the stratum it replaces (ETH-297).
 */
function lostChartProblems(defs: readonly StratumDef[]): string[] {
  const carriers = new Map<string, string[]>();
  return defs.flatMap((d) => {
    if (d.lostChart === undefined) return [];
    const out = d.miniBoss === undefined ? [`stratum "${d.id}": has a Lost Chart but no mini-boss`] : [];
    if (LOST_CHARTS.has(d.lostChart)) {
      const others = carriers.get(d.lostChart) ?? [];
      if (!others.every((id) => areAlternates(id, d.id))) out.push(`stratum "${d.id}": "${d.lostChart}" is carried by two strata`);
      carriers.set(d.lostChart, [...others, d.id]);
    }
    return out;
  });
}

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
  return (dungeon.strata ?? []).flatMap((r) => {
    const span = { stratum: r.stratum, from: min + 1, to: max + r.length.max };
    min += r.length.min;
    max += r.length.max;
    return r.alternate === undefined ? [span] : [span, { ...span, stratum: r.alternate }];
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
    // The Cisterns' swimmer and wader are Bogkin too, but live only in the Underfold (ETH-137).
    // The Warren's new Fungi live only in the Underfold (ETH-138).
    denyTags: ['sluice_eel', 'basin_snapper', 'mulch_wallow', 'threadlurker'],
    tagWeights: { vermin: 1.5, mossfolk: 1.5, fungi: 1.5, bogkin: 1.5 },
  },
  miniBoss: {
    monster: 'monster.gran_hollowmoss',
    guards: [
      { monster: 'monster.mossling', count: { min: 3, max: 4 } },
      { monster: 'monster.moss_tender', count: { min: 1, max: 2 } },
    ],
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
    // The Kilns' stoker and flue (ETH-139) join Delvers and Constructs by family and would leak up here.
    denyTags: ['sluice_eel', 'basin_snapper', 'kiln_stoker', 'cinder_flue'],
  },
  miniBoss: {
    monster: 'monster.foreman_dunmarrow',
    guards: [
      { monster: 'monster.delver_sapper', count: { min: 1, max: 1 } },
      { monster: 'monster.delver_pickman', count: { min: 2, max: 2 } },
      { monster: 'monster.gloomchanter', count: { min: 1, max: 1 } },
    ],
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
  miniBoss: {
    monster: 'monster.vigil_keeper',
    guards: [
      { monster: 'monster.vigil_lector', count: { min: 2, max: 2 } },
      { monster: 'monster.vigil_warden', count: { min: 1, max: 1 } },
    ],
  },
});

/**
 * The Old Delve's other second band (ETH-414): the Wickfolk, with Vermin and Tunnel beasts. It runs
 * beside the Lampless Galleries at a fork (ETH-298). It takes their length and
 * Danger, and pays what they pay: nothing on arrival and no Lost Chart.
 */
export const STRATUM_CHANDLERY = defineStratum({
  id: 'stratum.chandlery',
  name: 'The Chandlery',
  description:
    'Where the mine’s candles were made. Every light the Galleries lost is burning down here, and the wax has started to walk.',
  hint: 'A warm smell of tallow from a passage that should be cold.',
  tags: ['stratum'],
  floorType: 'floor.halls',
  ecology: {
    allowTags: ['wickfolk', 'vermin', 'tunnel_beasts'],
    // Too weak to matter at Danger 4.
    denyTags: ['gloam_rat', 'pit_badger'],
    // A moth belongs near candles, but it snuffs lights just as the Snuffer does.
    tagWeights: { wickfolk: 2, vermin: 1, tunnel_beasts: 1, lamp_eater_moth: 0.3 },
  },
  miniBoss: {
    monster: 'monster.last_chandler',
    guards: [
      { monster: 'monster.taper', count: { min: 3, max: 4 } },
      { monster: 'monster.snuffer', count: { min: 1, max: 1 } },
    ],
  },
});
