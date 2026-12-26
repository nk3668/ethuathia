/**
 * Traps (ETH-046): hidden hazards built into a floor from floor 2. Each works once. `src/sim/traps/`
 * places, springs, spots and disarms them, and every number text quotes about them is here.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape, glyphSchema, positiveInt } from './schema';
import type { Glyph } from './schema';

/** What a trap does to whoever springs it. */
export type TrapEffect =
  /** A share of the victim's maximum HP, `from` percent at Danger `fromDanger`, rising evenly to `to` percent at `toDanger`. */
  | { kind: 'damage'; from: number; to: number; fromDanger: number; toDanger: number }
  | { kind: 'status'; status: string; turns: number }
  /** Wakes sleepers and draws every monster within `radius` tiles to the trap. */
  | { kind: 'noise'; radius: number };

export interface TrapDef extends Def {
  /** The least floor Danger the trap is placed at. */
  readonly minDanger: number;
  /** Taken off Trap spotting when a member tries to notice it. */
  readonly difficulty: number;
  readonly effect: TrapEffect;
  /** The look in the Codex. */
  readonly glyph: Glyph;
  /** The look on the map: `armed` while it can still go off, `spent` once sprung or disarmed. */
  readonly states: { readonly armed: Glyph; readonly spent: Glyph };
}

export const TRAPS = new Registry<TrapDef>('trap');

const effectSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('damage'), from: positiveInt, to: positiveInt, fromDanger: positiveInt, toDanger: positiveInt }),
  z.strictObject({ kind: z.literal('status'), status: z.string(), turns: positiveInt }),
  z.strictObject({ kind: z.literal('noise'), radius: positiveInt }),
]);

export const TRAP_KIND: ContentKind<TrapDef> = {
  registry: TRAPS,
  schema: z.strictObject({
    ...defShape('trap'),
    minDanger: positiveInt,
    difficulty: z.number().int().min(0).max(20),
    effect: effectSchema,
    glyph: glyphSchema,
    states: z.strictObject({ armed: glyphSchema, spent: glyphSchema }),
  }),
  refs: (def) => (def.effect.kind === 'status' ? [{ kind: 'status', id: def.effect.status, path: 'effect.status' }] : []),
};

/** Registers a trap def and returns it. Its shape is checked by `validateContent`. */
export function defineTrap(def: TrapDef): TrapDef {
  return TRAPS.register(def);
}

/** Members notice a hidden trap in view this many tiles away or nearer. */
export const TRAP_NOTICE_REACH = 4;
/** A search reaches this many tiles, and adds `TRAP_SEARCH_BONUS` to Trap spotting. */
export const TRAP_SEARCH_REACH = 6;
export const TRAP_SEARCH_BONUS = 30;
/** How near a member must be to a spot to go and search for it: the best spotter that near does it. */
export const TRAP_SEARCH_RANGE = 4;
/** Turns a blocked member waits for the best disarmer before trying itself. */
export const TRAP_DISARM_PATIENCE = 20;
/** The chance, in percent, that one Tripwire Ledger rank marks each trap. */
export const TRAP_LEDGER_PERCENT = 20;
/** The most ranks `RunConfig.trapLedger` may ask for. The town sells 3. */
export const MAX_TRAP_LEDGER = 5;

const ARMED: Glyph = { ch: '«', color: '#e8799a', bold: true };
const SPENT: Glyph = { ch: '-', color: '#8a7d72' };
const look = { glyph: ARMED, states: { armed: ARMED, spent: SPENT } };

export const TRAP_DART_SLIT = defineTrap({
  id: 'trap.dart_slit',
  name: 'Dart slit',
  description: 'A narrow slot in the stonework with a sprung dart behind it. Whoever treads on the plate is shot.',
  hint: 'A thin slot cut at knee height, far too neat to be a crack.',
  tags: [],
  minDanger: 2,
  difficulty: 5,
  effect: { kind: 'damage', from: 10, to: 15, fromDanger: 2, toDanger: 12 },
  ...look,
});

export const TRAP_SNARE = defineTrap({
  id: 'trap.snare',
  name: 'Snare',
  description: 'A noose of braided gut under a skin of grit. It draws tight around the first ankle it finds.',
  hint: 'A loop of something pale half buried in the grit.',
  tags: [],
  minDanger: 2,
  difficulty: 5,
  effect: { kind: 'status', status: 'status.rooted', turns: 3 },
  ...look,
});

export const TRAP_CLATTER_LINE = defineTrap({
  id: 'trap.clatter_line',
  name: 'Clatter line',
  description: 'A cord strung at the shin and hung with old bones and scrap. Everything nearby hears it fall.',
  hint: 'A taut cord running off into a heap of scrap.',
  tags: [],
  minDanger: 2,
  difficulty: 0,
  effect: { kind: 'noise', radius: 12 },
  ...look,
});

export const TRAP_FIREPOT = defineTrap({
  id: 'trap.firepot',
  name: 'Firepot',
  description: 'A sealed pot of pitch and embers balanced over a trigger stone.',
  hint: 'A smell of pitch where there is nothing to burn.',
  tags: [],
  minDanger: 4,
  difficulty: 10,
  effect: { kind: 'status', status: 'status.burning', turns: 3 },
  ...look,
});

export const TRAP_NUMBING_NEEDLE = defineTrap({
  id: 'trap.numbing_needle',
  name: 'Numbing needle',
  description: 'A needle set in the floor and smeared with something that deadens the legs.',
  hint: 'A single bright point where the dust should be even.',
  tags: [],
  minDanger: 5,
  difficulty: 15,
  effect: { kind: 'status', status: 'status.hobbled', turns: 6 },
  ...look,
});

/** The share of maximum HP, in percent, a damaging trap takes at `danger`. */
export function trapDamagePercent(effect: Extract<TrapEffect, { kind: 'damage' }>, danger: number): number {
  const span = effect.toDanger - effect.fromDanger;
  const t = span <= 0 ? 1 : Math.min(1, Math.max(0, (danger - effect.fromDanger) / span));
  return effect.from + (effect.to - effect.from) * t;
}

/** The ranks of Tripwire Ledger a config asks for (0 when left out). Throws on anything else. */
export function configTrapLedger(ranks: number | undefined): number {
  if (ranks === undefined) return 0;
  if (!Number.isInteger(ranks) || ranks < 0 || ranks > MAX_TRAP_LEDGER) {
    throw new RangeError(`trapLedger must be a whole number from 0 to ${MAX_TRAP_LEDGER}, got ${String(ranks)}`);
  }
  return ranks;
}

/** What `ranks` ranks of Tripwire Ledger do, for the node, tooltips and the Codex. */
export function trapLedgerText(ranks: number): string {
  return `each trap on a floor has a ${ranks * TRAP_LEDGER_PERCENT}% chance to be marked when the party arrives`;
}
