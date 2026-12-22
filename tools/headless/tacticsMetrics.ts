/**
 * What the tactics did in a run (ETH-165), counted from the events the harness already reads and
 * summed over a report: the decisions each option caused (the numbers behind the tooltip hit
 * counts, via `tallyOptionHits`), fleeing and escaping, control landed on foes, and deaths far from
 * the party. Nothing here touches the sim, so every metric is a read of the event stream.
 *
 * Definitions, for the report:
 * - **Hits**: `ruleFired` decisions tagged with the option. Only stances, roles and habits have rule
 *   rows; range, focus and formation shape every decision and show no count.
 * - **Fallbacks**: decisions whose trace says the option passed ("Controller: no control abilities,
 *   fighting normally", "Casters: no caster next to me"). An option with hits near 0 and fallbacks
 *   high never does anything.
 * - **Flee episode**: a run of `act.flee` / `act.hold_position` decisions by one adventurer. It
 *   *starts* at the first, and ends at their next decision: a fight action is a *return to the
 *   fight*, anything else (exploring, resting, ...) an *escape*, and a death during it a *catch*.
 *   Urgent one-turn rules that can fire mid-flight (quaff, back off, ability, ration, drop) are
 *   neutral: they neither end an episode nor start one.
 * - **Rest episode**: a run of `act.rest` decisions by one adventurer from the recovery rules
 *   (`cond.recovering`, `cond.cycle_blocked`, `cond.cycle_blocked_leaving`): one count per rest, not per turn.
 * - **Isolated death**: a member who fell while another was alive on the party but none was within
 *   the formation's leash (`cohesionOfPicks`, same floor). The last survivor's death isn't one.
 */
import { STATUSES, TACTICS } from '../../src/content';
import { cohesionOfPicks, tallyOptionHits } from '../../src/sim';
import type { FloorId, HarnessMember, OptionHits, SimEvent } from '../../src/sim';
import type { SeedResult } from './runner';

/** Flee episodes and what they came to. */
export interface FleeMetrics {
  starts: number;
  escapes: number;
  returns: number;
  catches: number;
  /** Flee steps that took the tie-break toward an ally or the stairs up (ETH-154). */
  toward: number;
  /** Rest episodes after fleeing the same trouble over and over, or with nowhere else to go (ETH-189, ETH-154). */
  rests: number;
}

/** Control the party landed on foes (ETH-195). */
export interface ControlMetrics {
  stuns: number;
  slows: number;
  blinds: number;
  /** Turns of control applied: the `turns` of each of the three statuses as it landed. */
  turns: number;
  /** Foe turns lost to a stun. */
  foeTurnsLost: number;
  /** Stuns that did not land because the foe was Steadied. */
  blocked: number;
  /** `act.soften_target` decisions (Softens targets debuffs thrown). */
  softens: number;
}

/** One seed's tactics counts (`SeedResult.tactics`). Missing from reports made before ETH-165. */
export interface TacticsMetrics {
  /** Party members carrying each option in play (the stance and formation count every member). */
  inPlay: Record<string, number>;
  hits: Record<string, number>;
  fallbacks: Record<string, number>;
  flee: FleeMetrics;
  control: ControlMetrics;
  isolatedDeaths: number;
  /** Set when `--rules` replaced every entity's rules, so the tactic rule rows never ran and the counts above are not live. */
  rulesReplaced?: true;
}

/** Decisions that go back to fighting: ending a flee episode with one of these is a return to the fight. */
export const FIGHT_ACTIONS: ReadonlySet<string> = new Set([
  'act.attack_adjacent',
  'act.approach_enemy',
  'act.rush_caster',
  'act.disable_foe',
  'act.soften_target',
  'act.finish_wounded',
  'act.charge',
  'act.guard_front',
]);

/** Urgent rules that can fire for a turn while an adventurer is still fleeing: they leave a flee episode as it was. */
const NEUTRAL_ACTIONS: ReadonlySet<string> = new Set(['act.quaff_healing', 'act.back_off', 'act.use_ability', 'act.eat_ration', 'act.drop_lowest']);

/** The conditions whose `act.rest` is a rest after fleeing (see `engine.ts`). */
const REST_CONDITIONS: ReadonlySet<string> = new Set(['cond.recovering', 'cond.cycle_blocked', 'cond.cycle_blocked_leaving']);

const FLEE_ACTIONS: ReadonlySet<string> = new Set(['act.flee', 'act.hold_position']);

type ControlKind = 'stun' | 'slow' | 'blind';

/** What kind of control a status is, from its def: it disables turns, slows speed or cuts sight. `null` for any other. */
export function controlKind(statusId: string): ControlKind | null {
  if (!STATUSES.has(statusId)) return null;
  const def = STATUSES.get(statusId);
  if (def.disables === true) return 'stun';
  for (const m of def.bundle.modifiers ?? []) {
    if (m.stat === 'speed' && ((m.op === 'mul' && m.value < 1) || (m.op === 'add' && m.value < 0))) return 'slow';
    if (m.stat === 'sight' && m.op === 'add' && m.value < 0) return 'blind';
  }
  return null;
}

const zeroFlee = (): FleeMetrics => ({ starts: 0, escapes: 0, returns: 0, catches: 0, toward: 0, rests: 0 });
const zeroControl = (): ControlMetrics => ({ stuns: 0, slows: 0, blinds: 0, turns: 0, foeTurnsLost: 0, blocked: 0, softens: 0 });

/** What the tracker reads of the party: a `HarnessView`, or a whole `Snapshot`. */
export interface TrackedParty {
  readonly party: readonly Pick<HarnessMember, 'id' | 'alive' | 'floor' | 'pos' | 'tactics'>[];
}

/** Counts one run's tactics metrics from its events. Feed `record` every step's events with the party from before the step. */
export class TacticsTracker {
  private readonly party: ReadonlySet<number>;
  /** Option name -> id, to attribute a trace note ("Controller: no control ...") to its option. */
  private readonly names = new Map(TACTICS.all().map((t) => [t.name, t.id]));
  private readonly inPlay: Record<string, number> = {};
  private hits: OptionHits = {};
  private readonly fallbacks: Record<string, number> = {};
  private readonly flee = zeroFlee();
  private readonly control = zeroControl();
  private readonly fleeing = new Set<number>();
  private readonly resting = new Set<number>();
  /** Where each party member is now: `record` keeps it current through a batch of events, since one step moves everyone. */
  private readonly where = new Map<number, { floor: FloorId; pos: { x: number; y: number } }>();
  private readonly fallen = new Set<number>();
  private isolatedDeaths = 0;

  /** `rulesReplaced`: the run played its own rule list (`--rules cautious`) instead of the baseline plus tactic rows. */
  constructor(start: TrackedParty, private readonly rulesReplaced = false) {
    this.party = new Set(start.party.map((m) => m.id));
    for (const m of start.party) this.where.set(m.id, { floor: m.floor, pos: { ...m.pos } });
    for (const m of start.party) {
      const picks = m.tactics;
      if (picks === null) continue;
      for (const id of [picks.stance, picks.formation, picks.role, picks.range, picks.focus, ...picks.habits]) {
        this.inPlay[id] = (this.inPlay[id] ?? 0) + 1;
      }
    }
  }

  /** Counts `events`; `before` is the view taken before the step that made them. */
  record(events: readonly SimEvent[], before: TrackedParty): void {
    this.hits = tallyOptionHits(this.hits, events);
    for (const e of events) {
      if (e.type === 'moved') this.moveTo(e.actor, undefined, e.to);
      else if (e.type === 'swapped') {
        this.moveTo(e.actor, undefined, e.to);
        this.moveTo(e.other, undefined, e.from);
      } else if (e.type === 'tookStairs') this.moveTo(e.actor, e.to, e.pos);
      if (e.type === 'ruleFired' && this.party.has(e.actor)) this.fired(e);
      else if (e.type === 'statusApplied' && !this.party.has(e.actor) && e.selfApplied !== true) this.applied(e.status, e.turns);
      else if (e.type === 'turnLost' && !this.party.has(e.actor)) this.control.foeTurnsLost++;
      else if (e.type === 'statusResisted' && !this.party.has(e.actor) && controlKind(e.status) === 'stun') this.control.blocked++;
      else if (e.type === 'fell' && this.party.has(e.actor)) this.fell(e, before);
    }
  }

  private moveTo(id: number, floor: FloorId | undefined, pos: { x: number; y: number }): void {
    const at = this.where.get(id);
    if (at !== undefined) this.where.set(id, { floor: floor ?? at.floor, pos: { ...pos } });
  }

  private fired(e: Extract<SimEvent, { type: 'ruleFired' }>): void {
    for (const note of e.skipped ?? []) {
      const id = this.names.get(note.slice(0, Math.max(0, note.indexOf(': '))));
      if (id !== undefined) this.fallbacks[id] = (this.fallbacks[id] ?? 0) + 1;
    }
    if (e.action === 'act.soften_target') this.control.softens++;
    if (e.action === 'act.rest' && REST_CONDITIONS.has(e.condition)) {
      if (!this.resting.has(e.actor)) {
        this.resting.add(e.actor);
        this.flee.rests++;
      }
    } else this.resting.delete(e.actor);
    if (FLEE_ACTIONS.has(e.action)) {
      if (!this.fleeing.has(e.actor)) {
        this.fleeing.add(e.actor);
        this.flee.starts++;
      }
      if (e.action === 'act.flee' && e.detail.includes('fleeing toward')) this.flee.toward++;
    } else if (NEUTRAL_ACTIONS.has(e.action)) {
      // an urgent one-turn rule: still fleeing, or not fleeing, as before
    } else if (this.fleeing.delete(e.actor)) {
      if (FIGHT_ACTIONS.has(e.action)) this.flee.returns++;
      else this.flee.escapes++;
    }
  }

  private applied(status: string, turns: number): void {
    const kind = controlKind(status);
    if (kind === null) return;
    if (kind === 'stun') this.control.stuns++;
    else if (kind === 'slow') this.control.slows++;
    else this.control.blinds++;
    this.control.turns += turns;
  }

  private fell(e: Extract<SimEvent, { type: 'fell' }>, before: TrackedParty): void {
    this.fallen.add(e.actor);
    this.resting.delete(e.actor);
    if (this.fleeing.delete(e.actor)) this.flee.catches++;
    const allies = before.party.filter((m) => m.alive && m.id !== e.actor && !this.fallen.has(m.id));
    if (allies.length === 0) return;
    const me = before.party.find((m) => m.id === e.actor);
    const leash = cohesionOfPicks(me?.tactics ?? undefined).leash;
    const near = allies.some((a) => {
      const at = this.where.get(a.id) ?? { floor: a.floor, pos: a.pos };
      return at.floor === e.floor && Math.max(Math.abs(at.pos.x - e.pos.x), Math.abs(at.pos.y - e.pos.y)) <= leash;
    });
    if (!near) this.isolatedDeaths++;
  }

  result(): TacticsMetrics {
    return {
      inPlay: { ...this.inPlay },
      hits: { ...this.hits },
      fallbacks: { ...this.fallbacks },
      flee: { ...this.flee },
      control: { ...this.control },
      isolatedDeaths: this.isolatedDeaths,
      ...(this.rulesReplaced ? { rulesReplaced: true as const } : {}),
    };
  }
}

// ---------------------------------------------------------------------------------------------
// Over a report

/** One option's row in the report. */
export interface OptionRow {
  id: string;
  axis: string;
  /** Party members who carried it, over all runs. */
  fielded: number;
  /** Runs it was in play. */
  runs: number;
  /** Mean decisions per run it was in play, or `null` for an option with no rule rows (it has no count). */
  hitsPerRun: number | null;
  fallbacksPerRun: number;
}

/** The tactics half of a `ReportSummary`. */
export interface TacticsSummary {
  options: OptionRow[];
  /** Mean per run, over the runs that have the counts. */
  flee: FleeMetrics & { fleeFails: number };
  control: ControlMetrics;
  isolatedDeaths: number;
  isolatedDeathsPerRun: number;
  loneSurvivorCaps: number;
  /** The runs played their own rule list, which dropped the tactic rule rows. */
  rulesReplaced: boolean;
  runs: number;
}

const meanOf = (xs: number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

const AXES = ['stance', 'formation', 'role', 'range', 'focus', 'habit'];
const axisOrder = (axis: string): number => AXES.indexOf(axis);

/** Summarizes the tactics counts of `results`, or `undefined` when none of them has any (an older report). */
export function summarizeTactics(results: readonly SeedResult[]): TacticsSummary | undefined {
  const counted = results.flatMap((r) => (r.tactics === undefined ? [] : [{ r, t: r.tactics }]));
  if (counted.length === 0) return undefined;
  const runs = counted.length;
  const ids = [...new Set(counted.flatMap(({ t }) => Object.keys(t.inPlay)))];
  const options = ids
    .map((id): OptionRow => {
      const inRuns = counted.filter(({ t }) => (t.inPlay[id] ?? 0) > 0);
      const def = TACTICS.has(id) ? TACTICS.get(id) : undefined;
      return {
        id,
        axis: def?.axis ?? '?',
        fielded: counted.reduce((n, { t }) => n + (t.inPlay[id] ?? 0), 0),
        runs: inRuns.length,
        hitsPerRun: (def?.rows?.length ?? 0) > 0 ? meanOf(inRuns.map(({ t }) => t.hits[id] ?? 0)) : null,
        fallbacksPerRun: meanOf(inRuns.map(({ t }) => t.fallbacks[id] ?? 0)),
      };
    })
    .sort((a, b) => axisOrder(a.axis) - axisOrder(b.axis) || a.id.localeCompare(b.id));
  const flee = (key: keyof FleeMetrics): number => meanOf(counted.map(({ t }) => t.flee[key]));
  const control = (key: keyof ControlMetrics): number => meanOf(counted.map(({ t }) => t.control[key]));
  const isolated = counted.reduce((n, { t }) => n + t.isolatedDeaths, 0);
  return {
    options,
    flee: {
      starts: flee('starts'),
      escapes: flee('escapes'),
      returns: flee('returns'),
      catches: flee('catches'),
      toward: flee('toward'),
      rests: flee('rests'),
      fleeFails: meanOf(counted.map(({ r }) => r.fleeFails ?? 0)),
    },
    control: {
      stuns: control('stuns'),
      slows: control('slows'),
      blinds: control('blinds'),
      turns: control('turns'),
      foeTurnsLost: control('foeTurnsLost'),
      blocked: control('blocked'),
      softens: control('softens'),
    },
    isolatedDeaths: isolated,
    isolatedDeathsPerRun: isolated / runs,
    loneSurvivorCaps: results.filter((r) => r.loneSurvivor === true).length,
    rulesReplaced: counted.some(({ t }) => t.rulesReplaced === true),
    runs,
  };
}

/** The tactics block of the report as console text (empty for an older report). */
export function formatTactics(summary: TacticsSummary | undefined): string {
  if (summary === undefined) return '';
  const header = ['tactic option', 'axis', 'fielded', 'runs', 'hits/run', 'fallbacks/run'];
  const body = summary.options.map((o) => [
    o.id,
    o.axis,
    String(o.fielded),
    String(o.runs),
    o.hitsPerRun === null ? '-' : o.hitsPerRun.toFixed(1),
    o.fallbacksPerRun.toFixed(1),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => (row[i] as string).length)));
  const line = (cells: string[]) => cells.map((c, i) => (i < 2 ? c.padEnd(widths[i] as number) : c.padStart(widths[i] as number))).join('  ').trimEnd();
  const f = summary.flee;
  const c = summary.control;
  const n = (x: number) => x.toFixed(2);
  const optionLines = summary.rulesReplaced
    ? ['Tactics: --rules cautious replaced the tactic rule rows with its own rules, so no option rule ran (hits and fallbacks are not counted). Range, focus and formation still shape decisions.']
    : [
        'Tactics in play (hits and fallbacks are per run the option was in play; "-" means the option has no rule rows to count):',
        line(header),
        ...body.map(line),
      ];
  return [
    ...optionLines,
    `Fleeing, per run: ${n(f.starts)} flights started: ${n(f.escapes)} got away, ${n(f.returns)} went back to the fight, ${n(f.catches)} died fleeing. ` +
      `${n(f.toward)} flee steps toward an ally or the stairs, ${n(f.rests)} rest episodes after repeated flights, ${n(f.fleeFails)} failed Flee checks.`,
    `Control, per run: ${n(c.stuns)} stuns, ${n(c.slows)} slows and ${n(c.blinds)} blinds landed on foes (${n(c.turns)} turns applied, ${n(c.foeTurnsLost)} foe turns lost to stun, ${n(c.blocked)} stuns blocked); ` +
      `${n(c.softens)} Softens targets debuffs.`,
    `Isolated deaths (no ally within the formation's leash): ${summary.isolatedDeaths} (${n(summary.isolatedDeathsPerRun)} per run). Lone-survivor cap runs: ${summary.loneSurvivorCaps}.`,
  ].join('\n');
}

function meanOfPresent(rs: readonly SeedResult[], pick: (t: TacticsMetrics) => number): number | null {
  const xs = rs.flatMap((r) => (r.tactics === undefined ? [] : [pick(r.tactics)]));
  return xs.length === 0 ? null : meanOf(xs);
}

/** Rows for the `--compare` table (`tools/compare.ts`): the new counts, read as '-' from reports that lack them. */
export const TACTICS_METRIC_ROWS: { name: string; value(rs: readonly SeedResult[]): number | null; digits: number }[] = [
  { name: 'flights started, mean', value: (rs) => meanOfPresent(rs, (t) => t.flee.starts), digits: 2 },
  { name: 'flights: got away, mean', value: (rs) => meanOfPresent(rs, (t) => t.flee.escapes), digits: 2 },
  { name: 'flights: back to the fight, mean', value: (rs) => meanOfPresent(rs, (t) => t.flee.returns), digits: 2 },
  { name: 'flights: died fleeing, mean', value: (rs) => meanOfPresent(rs, (t) => t.flee.catches), digits: 2 },
  { name: 'flee steps toward ally/stairs, mean', value: (rs) => meanOfPresent(rs, (t) => t.flee.toward), digits: 2 },
  { name: 'rest episodes after flights, mean', value: (rs) => meanOfPresent(rs, (t) => t.flee.rests), digits: 2 },
  { name: 'foes stunned, mean', value: (rs) => meanOfPresent(rs, (t) => t.control.stuns), digits: 2 },
  { name: 'foes slowed, mean', value: (rs) => meanOfPresent(rs, (t) => t.control.slows), digits: 2 },
  { name: 'foes blinded, mean', value: (rs) => meanOfPresent(rs, (t) => t.control.blinds), digits: 2 },
  { name: 'foe turns lost to stun, mean', value: (rs) => meanOfPresent(rs, (t) => t.control.foeTurnsLost), digits: 2 },
  { name: 'softens-target debuffs, mean', value: (rs) => meanOfPresent(rs, (t) => t.control.softens), digits: 2 },
  {
    name: 'isolated deaths, total',
    value: (rs) => (rs.some((r) => r.tactics !== undefined) ? rs.reduce((n, r) => n + (r.tactics?.isolatedDeaths ?? 0), 0) : null),
    digits: 0,
  },
  {
    name: 'lone-survivor cap runs',
    value: (rs) => (rs.some((r) => r.tactics !== undefined) ? rs.filter((r) => r.loneSurvivor === true).length : null),
    digits: 0,
  },
];
