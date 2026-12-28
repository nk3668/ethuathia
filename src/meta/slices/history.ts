/**
 * The `history` slice: lifetime run totals and the most recent runs, for the Stats tab's run
 * history (ETH-048) and the time-away estimate (docs/ARCHITECTURE.md §6.6).
 *
 * Each run is kept as a compact `RunRecord`, enough to show its run summary again: not the full
 * `RunResult`, whose extras grow with every tracker.
 */
import { z } from 'zod';
import { itemValueToTrophies, VALUE_PER_TROPHY } from '../../content';
import { currenciesSchema } from '../currencies';
import type { Currencies } from '../currencies';
import { CHRONICLE_TRACKER, CODEX_TRACKER, BOUNTIES_TRACKER, CONTRACTS_TRACKER, FRAGMENTS_TRACKER, MAX_SHOWN_NAME, recordedRenownExponent, recordedRenownPerFloor, SALVAGE_TRACKER_ID, topMoments } from '../../sim';
import type { ChronicleEntry, RunOutcome, RunResult, SuppliesSettlementRecord } from '../../sim';
import { bankedFromRunResult, currenciesFromRewards } from '../runResult';
import { defineSlice } from '../slice';

/**
 * How many recent runs the profile keeps (tunable). Older runs drop off the end; the lifetime
 * totals still count them. Lowering it trims saved lists on load.
 */
export const HISTORY_LIMIT = 50;

/** How many of a run's chronicle moments its record keeps (ETH-120): the most notable ones. */
export const RUN_RECORD_MOMENTS = 5;

/** One adventurer in a recorded run. */
export interface RunRecordMember {
  readonly name: string;
  readonly classId: string;
  readonly raceId: string;
  /** The adventurer's profile record id (ETH-119); left out for runs recorded before it. */
  readonly recordId?: string;
  /**
   * Where and when they fell, or `null` if they survived the run. `how` words what killed them
   * ("was slain by a slate hound", ETH-075); left out for runs recorded before it.
   */
  readonly fell: { readonly depth: number; readonly turn: number; readonly how?: string } | null;
}

/** One contract of a recorded run (ETH-024). */
export interface RunRecordContract {
  /** The contract def id. */
  readonly id: string;
  readonly complete: boolean;
  /** What it paid (or would have paid) into the run's at-risk total. */
  readonly reward: Currencies;
}

/** Leftover gold conversion record kept on a `RunRecord` (ETH-083). */
export interface RunRecordGold {
  readonly gold: number;
  readonly trophies: number;
  readonly rate: number;
  readonly bonus?: number;
}

/** Carried-item sale (or loss) record kept on a `RunRecord` (ETH-171). */
export interface RunRecordItems {
  readonly items: number;
  readonly value: number;
  readonly trophies: number;
  readonly rate: number;
  readonly bonus?: number;
}

/** In-run salvage tally kept on a `RunRecord` (ETH-188). */
export interface RunRecordSalvage {
  readonly items: number;
  readonly value: number;
  readonly trophies: number;
  readonly rate: number;
}

/** The Omens a run had on and its reward multiplier (ETH-185), plus any mid-run curses taken (ETH-105); left out when neither happened. */
export interface RunRecordOmens {
  readonly omens: readonly { readonly id: string; readonly rank: number }[];
  readonly curses?: readonly { readonly id: string; readonly label: string }[];
  readonly multiplier: number;
}

/** One finished run, as the history keeps it. */
export interface RunRecord {
  /** 1 for the player's first run, counting every run ever finished. */
  readonly run: number;
  readonly outcome: RunOutcome;
  readonly turns: number;
  readonly deepestDepth: number;
  /** Omitted on the original curve, including all records before ETH-427. */
  readonly renownExponent?: number;
  readonly renownPerFloor?: number;
  /** Successful multi-contract extraction, before Omens. */
  readonly contractBonus?: Currencies;
  /** What went into the banked totals. */
  readonly banked: Currencies;
  /** What the wipe took. */
  readonly lost: Currencies;
  /** Leftover gold conversion or loss record (ETH-083); left out for runs recorded before it. */
  readonly gold?: RunRecordGold;
  /** Carried-item sale or loss record (ETH-171); left out for runs recorded before it. */
  readonly items?: RunRecordItems;
  /** Field Salvage Kit breakdown tally (ETH-188); left out when nothing was salvaged. */
  readonly salvage?: RunRecordSalvage;
  /** Omens on and the reward multiplier they paid at (ETH-185); left out when none was on. */
  readonly omens?: RunRecordOmens;
  /** Town supply settlement record (ETH-173); left out when no supplies were carried or lost. */
  readonly supplies?: SuppliesSettlementRecord;
  /** The Lost Charts found (ETH-300): banked, or lost with a wipe; left out when none was found. */
  readonly lostCharts?: readonly string[];
  /** Why the run ended (`RunEnd.cause`); empty for runs recorded before ETH-048. */
  readonly cause: string;
  /** Who set out, in party order; empty for runs recorded before ETH-048. */
  readonly party: readonly RunRecordMember[];
  /** The content ids the Codex met this run. */
  readonly met: readonly string[];
  /** The contracts it took on; empty for runs recorded before ETH-024. */
  readonly contracts: readonly RunRecordContract[];
  /** The bounties it took, finished or failed (ETH-029); left out when it took none. */
  readonly bounties?: readonly RunRecordContract[];
  /**
   * Its most notable chronicle moments (ETH-120, `RUN_RECORD_MOMENTS` at most, in turn order).
   * Party members in `actors` are numbered by their place in `party`; other actors are left out.
   * Empty for runs recorded before ETH-120.
   */
  readonly moments: readonly ChronicleEntry[];
}

export interface History {
  readonly totals: {
    readonly runs: number;
    readonly victories: number;
    readonly retreats: number;
    readonly wipes: number;
    readonly turns: number;
    readonly deepestDepth: number;
  };
  /** The last `HISTORY_LIMIT` runs, newest first. */
  readonly recent: readonly RunRecord[];
}

const count = z.number().int().nonnegative();

/** Longest `cause` kept; longer ones are cut. */
const MAX_CAUSE = 500;

/** Longest `fell.how` kept; longer ones are cut. */
const MAX_HOW = 200;

const memberSchema = z.object({
  name: z.string().max(80),
  classId: z.string().max(80),
  raceId: z.string().max(80),
  recordId: z.string().max(80).optional(),
  fell: z.object({ depth: count, turn: count, how: z.string().max(MAX_HOW).optional() }).nullable(),
});

const posSchema = z.object({ x: z.number().int(), y: z.number().int() });

const momentSchema = z.object({
  kind: z.string().max(80),
  turn: count,
  floor: z.string().max(80).nullable(),
  pos: posSchema.nullable(),
  depth: count,
  actors: z.array(count).max(16),
  ids: z.array(z.string().max(80)).max(16),
  amount: z.number().finite().optional(),
  // ETH-369: how the monster was named, when not its plain kind. Older records have none.
  shown: z.object({ name: z.string().min(1).max(MAX_SHOWN_NAME), proper: z.literal(true).optional() }).optional(),
});

const bonusSchema = z.number().finite().positive();

const goldRecordSchema = z.object({
  gold: z.number().finite().nonnegative(),
  trophies: count,
  rate: z.number().finite().positive(),
  bonus: bonusSchema.optional(),
});

const itemsRecordSchema = z.object({
  items: count,
  value: z.number().finite().nonnegative(),
  trophies: count,
  rate: z.number().finite().positive(),
  bonus: bonusSchema.optional(),
});

const salvageRecordSchema = z.object({
  items: z.number().int().positive(),
  value: z.number().finite().nonnegative(),
  trophies: count,
  rate: z.number().finite().positive(),
});

const omensRecordSchema = z.object({
  omens: z.array(z.object({ id: z.string().max(80), rank: z.number().int().positive() })).max(32),
  curses: z.array(z.object({ id: z.string().max(80), label: z.string().max(80) })).max(32).optional(),
  multiplier: z.number().finite().nonnegative(),
});

const supplyCountMapSchema = z.record(z.string().max(80), count);

const suppliesRecordSchema = z.object({
  returned: supplyCountMapSchema,
  banked: supplyCountMapSchema,
  sold: supplyCountMapSchema,
  lost: supplyCountMapSchema,
});

const recordSchema = z.object({
  run: z.number().int().positive(),
  outcome: z.enum(['victory', 'retreat', 'wipe']),
  turns: count,
  deepestDepth: count,
  renownExponent: z.number().finite().positive().optional(),
  renownPerFloor: z.number().finite().positive().optional(),
  contractBonus: currenciesSchema.optional(),
  banked: currenciesSchema,
  lost: currenciesSchema,
  gold: goldRecordSchema.optional(),
  items: itemsRecordSchema.optional(),
  salvage: salvageRecordSchema.optional(),
  omens: omensRecordSchema.optional(),
  supplies: suppliesRecordSchema.optional(),
  lostCharts: z.array(z.string().max(80)).max(16).optional(),
  cause: z.string().max(MAX_CAUSE),
  party: z.array(memberSchema).max(16),
  met: z.array(z.string().max(80)).max(1000),
  contracts: z.array(z.object({ id: z.string().max(80), complete: z.boolean(), reward: currenciesSchema })).max(16),
  bounties: z.array(z.object({ id: z.string().max(80), complete: z.boolean(), reward: currenciesSchema })).max(8).optional(),
  moments: z.array(momentSchema).transform((moments) => moments.slice(0, RUN_RECORD_MOMENTS)),
});

const historySchema = z.object({
  totals: z.object({
    runs: count,
    victories: count,
    retreats: count,
    wipes: count,
    turns: count,
    deepestDepth: count,
  }),
  recent: z.array(recordSchema).transform((records) => records.slice(0, HISTORY_LIMIT)),
});

const OUTCOME_TOTAL = { victory: 'victories', retreat: 'retreats', wipe: 'wipes' } as const;

// What the record reads from `RunResult.extras`. A missing or odd value just leaves its part out:
// the record is for showing, not for banking.
const partyExtras = z.array(z.object({ actor: z.number(), name: z.string(), classId: z.string(), raceId: z.string(), recordId: z.string().optional() }));
const deathsExtras = z.object({ fallen: z.array(z.object({ actor: z.number(), depth: count, turn: count, how: z.string().optional() })) });
const endExtras = z.object({ cause: z.string() });
const contractsExtras = z.array(z.object({ contract: z.string(), complete: z.boolean(), reward: z.record(z.string(), z.number()) }));
const chronicleExtras = z.array(momentSchema.extend({ actors: z.array(z.number()), ids: z.array(z.string()) }));

const bountiesExtras = z.array(z.object({ bounty: z.string(), complete: z.boolean(), reward: z.record(z.string(), z.number()) }));

const chartExtras = z.object({ found: z.array(z.string().max(80)).max(16) });

/**
 * A run's most notable chronicle moments, as a record keeps them: party members renumbered by
 * their place in `party` (actor ids mean nothing once the run is over), other actors left out.
 */
export function recordMoments(entries: readonly ChronicleEntry[], party: readonly number[]): ChronicleEntry[] {
  return topMoments(entries, RUN_RECORD_MOMENTS).map((m) => ({
    ...m,
    pos: m.pos === null ? null : { ...m.pos },
    actors: m.actors.flatMap((a) => (party.includes(a) ? [party.indexOf(a)] : [])),
    ids: m.ids.slice(0, 16),
    ...(m.shown === undefined ? {} : { shown: { ...m.shown } }),
  }));
}

const salvageExtras = z.object({ items: z.number().int().positive(), value: z.number().finite().nonnegative() });

/** The compact record of a finished run, numbered `run`. */
export function runRecord(run: number, result: RunResult): RunRecord {
  const renownExponent = recordedRenownExponent(result.extras);
  const renownPerFloor = recordedRenownPerFloor(result.extras);
  const bonus = z.record(z.string(), count).safeParse(result.extras['run.contractBonus']);
  const party = partyExtras.safeParse(result.extras['run.party']);
  const deaths = deathsExtras.safeParse(result.extras['track.deaths']);
  const end = endExtras.safeParse(result.extras['run.end']);
  const codex = result.extras[CODEX_TRACKER.id];
  const contracts = contractsExtras.safeParse(result.extras[CONTRACTS_TRACKER.id]);
  const bounties = bountiesExtras.safeParse(result.extras[BOUNTIES_TRACKER.id]);
  const chronicle = chronicleExtras.safeParse(result.extras[CHRONICLE_TRACKER.id]);
  const gold = goldRecordSchema.safeParse(result.extras['run.gold']);
  const items = itemsRecordSchema.safeParse(result.extras['run.items']);
  const salvageRaw = salvageExtras.safeParse(result.extras[SALVAGE_TRACKER_ID]);
  const salvage = salvageRaw.success
    ? {
        items: salvageRaw.data.items,
        value: salvageRaw.data.value,
        trophies: itemValueToTrophies(salvageRaw.data.value, VALUE_PER_TROPHY),
        rate: VALUE_PER_TROPHY,
      }
    : undefined;
  const omens = omensRecordSchema.safeParse(result.extras['run.omens']);
  const suppliesRaw = suppliesRecordSchema.safeParse(result.extras['run.supplies']);
  const supplies =
    suppliesRaw.success &&
    (Object.keys(suppliesRaw.data.returned).length > 0 ||
      Object.keys(suppliesRaw.data.banked).length > 0 ||
      Object.keys(suppliesRaw.data.sold).length > 0 ||
      Object.keys(suppliesRaw.data.lost).length > 0)
      ? suppliesRaw.data
      : undefined;
  const charts = chartExtras.safeParse(result.extras[FRAGMENTS_TRACKER.id]);
  const fallen = deaths.success ? deaths.data.fallen : [];
  return {
    run,
    outcome: result.outcome,
    turns: result.turns,
    deepestDepth: result.deepestDepth,
    ...(renownExponent === undefined ? {} : { renownExponent }),
    ...(renownPerFloor === undefined ? {} : { renownPerFloor }),
    ...(bonus.success && Object.keys(bonus.data).length > 0 ? { contractBonus: currenciesFromRewards(bonus.data) } : {}),
    banked: bankedFromRunResult(result),
    lost: currenciesFromRewards(result.lost),
    ...(gold.success ? { gold: gold.data } : {}),
    ...(items.success ? { items: items.data } : {}),
    ...(salvage !== undefined ? { salvage } : {}),
    ...(omens.success && (omens.data.omens.length > 0 || (omens.data.curses?.length ?? 0) > 0) ? { omens: omens.data } : {}),
    ...(supplies !== undefined ? { supplies } : {}),
    ...(charts.success && charts.data.found.length > 0 ? { lostCharts: charts.data.found } : {}),
    cause: end.success ? end.data.cause.slice(0, MAX_CAUSE) : '',
    party: party.success
      ? party.data.map((m) => {
          const fell = fallen.find((f) => f.actor === m.actor);
          const how = fell?.how === undefined ? {} : { how: fell.how.slice(0, MAX_HOW) };
          const id = m.recordId === undefined ? {} : { recordId: m.recordId.slice(0, 80) };
          return { name: m.name, classId: m.classId, raceId: m.raceId, ...id, fell: fell === undefined ? null : { depth: fell.depth, turn: fell.turn, ...how } };
        })
      : [],
    met: typeof codex === 'object' && codex !== null ? Object.keys(codex) : [],
    contracts: contracts.success
      ? contracts.data.map((c) => ({ id: c.contract, complete: c.complete, reward: currenciesFromRewards(c.reward) }))
      : [],
    ...(bounties.success && bounties.data.length > 0
      ? { bounties: bounties.data.map((b) => ({ id: b.bounty, complete: b.complete, reward: currenciesFromRewards(b.reward) })) }
      : {}),
    moments: chronicle.success ? recordMoments(chronicle.data as ChronicleEntry[], party.success ? party.data.map((m) => m.actor) : []) : [],
  };
}

export const historySlice = defineSlice<History>({
  version: 13,
  schema: historySchema,
  init: () => ({
    totals: { runs: 0, victories: 0, retreats: 0, wipes: 0, turns: 0, deepestDepth: 0 },
    recent: [],
  }),
  migrations: {
    // v2 (ETH-048): newest first, and each run keeps its cause, party and Codex finds.
    2: (old) => {
      const v1 = old as { totals: unknown; recent: Record<string, unknown>[] };
      return {
        totals: v1.totals,
        recent: [...v1.recent].reverse().map((r) => ({ ...r, cause: '', party: [], met: [] })),
      };
    },
    // v3 (ETH-024): each run keeps its contracts.
    3: (old) => {
      const v2 = old as { totals: unknown; recent: Record<string, unknown>[] };
      return { totals: v2.totals, recent: v2.recent.map((r) => ({ ...r, contracts: [] })) };
    },
    // v4 (ETH-120): each run keeps its most notable chronicle moments.
    4: (old) => {
      const v3 = old as { totals: unknown; recent: Record<string, unknown>[] };
      return { totals: v3.totals, recent: v3.recent.map((r) => ({ ...r, moments: [] })) };
    },
    // v5 (ETH-083): each run optionally keeps its leftover gold conversion record.
    5: (old) => old,
    // v6 (ETH-171): each run optionally keeps its carried-item sale record.
    6: (old) => old,
    // v7 (ETH-188): each run optionally keeps its salvage tally and trade bonus.
    7: (old) => old,
    // v8 (ETH-173): each run optionally keeps its town supply settlement record.
    8: (old) => old,
    // v9 (ETH-300): Chart Fragments in every stored amount. A run may also keep the Lost Charts found.
    9: (old) => {
      const v8 = old as { totals: unknown; recent: { banked: object; lost: object; contracts: { reward: object }[] }[] };
      const fill = (amounts: object) => ({ ...amounts, fragments: 0 });
      return {
        totals: v8.totals,
        recent: v8.recent.map((r) => ({ ...r, banked: fill(r.banked), lost: fill(r.lost), contracts: r.contracts.map((c) => ({ ...c, reward: fill(c.reward) })) })),
      };
    },
    // v10 (ETH-427): older records use the original depth curve and need no override.
    10: (old) => old,
    // v11 (ETH-029): each run optionally keeps the bounties it took.
    11: (old) => old,
    // v12 (ETH-141): no coefficient override or extraction bonus on earlier runs.
    12: (old) => old,
    // v13 (ETH-105): `omens.curses` is optional on older records.
    13: (old) => old,
  },
  onRunResult: (history, result) => {
    const { totals } = history;
    const run = totals.runs + 1;
    const outcomeKey = OUTCOME_TOTAL[result.outcome];
    return {
      totals: {
        ...totals,
        runs: run,
        [outcomeKey]: totals[outcomeKey] + 1,
        turns: totals.turns + result.turns,
        deepestDepth: Math.max(totals.deepestDepth, result.deepestDepth),
      },
      recent: [runRecord(run, result), ...history.recent].slice(0, HISTORY_LIMIT),
    };
  },
});
