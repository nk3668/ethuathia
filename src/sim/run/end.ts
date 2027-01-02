/**
 * How a run ends (CLAUDE.md §2, "Ending a run"): the party walks out of the dungeon (a victory if
 * the victory checks pass, else a retreat), or nobody in the party is left alive (a wipe).
 *
 * `step` calls `settleRun` after the commands and after every action. It notices party members
 * who have fallen (`fell`), the party turning back (`turnedBack`), the party leaving
 * (`leftDungeon`, from the floors domain's stairs action) and a wipe, and ends the run with
 * `runEnded`. Once `state.domains.run.end` is set, `step` does nothing.
 */
import { announceRememberedEncounters } from '../perception';
import { clonePlain } from '../../core';
import { GOLD_PER_TROPHY, goldToTrophies } from '../../content';
import { clearPossession } from '../ai/types';
import { deathPredicate, killerOf } from '../combat/death';
import type { Killer } from '../combat/death';
import type { Emit, SimEvent } from '../events';
import { clampPartyVitals } from '../stats/getStat';
import { unquietEffect } from '../stats/omenEffects';
import { rewardMultiplier } from '../stats/runModifiers';
import { depthRevealed, dungeonDepth, floorNode, floorTypeOf } from '../floors/dungeon';
import { partyOnFloor } from '../floors/rules';
import { announceStratum } from '../floors/stratumView';
import { carriesCrate, enchantedKitIds, issuedKitSummary, stampedKitIds } from '../items/kit';
import { itemSale, settleSupplies, stashSale, tradeBonusOf } from '../items/sale';
import { contractLedger, CONTRACTS_TRACKER, revealContractRecords } from '../quests/contracts';
import type { ContractRecord } from '../quests/contracts';
import { VICTORY_CHECKS } from '../registries';
import type { EntityId, RunState } from '../state';
import { BOSS_TROPHIES_TRACKER, bossTrophyStories } from './bossTrophies';
import { TROPHIES } from './result';
import type { RunOutcome, RunResult } from './result';
import { hasFetchContract } from '../quests/fetchRules';
import { COND_CONTRACTS_COMPLETE } from '../quests/rules';
import { ACT_RETREAT_RUN } from './rules';
import { projectedRewards, trackerExtras } from './trackers';
import { WIPE_LOSS_SHARE, wipeLoss } from './wipeLoss';

/** How and when the run ended: `state.domains.run.end`. */
export interface RunEnd {
  outcome: RunOutcome;
  /** The game turn it ended on. */
  turn: number;
  /** One or two sentences for the run summary: why it ended. */
  cause: string;
  /** The deepest floor the party reached. */
  depth: number;
}

/** Why the party turned back for the surface: a `retreat` command, or an `act.retreat_run` firing. */
export type LeavingReason = 'ordered' | 'rule';

/** The party heading out: `state.domains.run.leaving`. */
export interface Leaving {
  /** The game turn it turned back. */
  turn: number;
  reason: LeavingReason;
  /**
   * Set when the contracts being done is what turned the party, in a run with items to fetch (ETH-027,
   * ETH-431, `hasFetchContract`): they are then picked up on the way.
   * Absent in older saves.
   */
  done?: true;
  /** The adventurer whose rule turned the party back, or `null` for an order. */
  by: EntityId | null;
  /** Whether `turnedBack` has been emitted for it yet (a command can't emit, so `settleRun` does). */
  announced: boolean;
}

/** One party member as the run ended, in `RunResult.extras['run.party']` (ETH-048). */
export interface PartyMemberRecord {
  actor: EntityId;
  name: string;
  classId: string;
  raceId: string;
  /** The adventurer's profile record id (ETH-119), when they have one. */
  recordId?: string;
  /**
   * A temporary companion (ETH-089): they count for 50% of their XP toward their class's Mastery,
   * outside the diminishing-share order (ETH-087). Nothing sets it yet.
   */
  companion?: true;
}

/** What the host hands the UI when a run ends: the result to bank and how it ended. */
export interface RunReport {
  result: RunResult;
  end: RunEnd;
}

/** The Omens a run had on, in `RunResult.extras['run.omens']` (ETH-185), and any mid-run curses taken (ETH-105). `multiplier` is the run's reward multiplier at its end. */
export interface OmensRecord {
  readonly omens: readonly { readonly id: string; readonly rank: number }[];
  readonly curses?: readonly { readonly id: string; readonly label: string }[];
  readonly multiplier: number;
}

/** Leftover in-run gold settlement recorded in `RunResult.extras['run.gold']` (ETH-083). */
export interface GoldConversionRecord {
  readonly gold: number;
  readonly trophies: number;
  readonly rate: number;
  /** The Smithy's trade bonus in percent (ETH-159), already in `trophies`; absent when there is none. */
  readonly bonus?: number;
}

/**
 * Emits `runStarted` once, at the start of the run's first step (`createRun` can't emit): who
 * set out, with their class and race, for the log and the Codex.
 */
export function announceStart(state: RunState, emit: Emit): void {
  const slice = state.domains.run;
  if (slice.started) return;
  slice.started = true;
  emit({
    type: 'runStarted',
    party: partyRecords(state),
    depth: depthRevealed(state) ? dungeonDepth(state) : null,
    floorType: floorTypeOf(state, state.dungeon.entry),
  });
  announceStratum(state, state.dungeon.entry, 1, true, emit);
  const lead = state.party[0];
  if (lead !== undefined) announceRememberedEncounters(state, lead, state.dungeon.entry, emit);
  for (const m of partyRecords(state)) {
    const entity = state.entities[m.actor];
    // The Mystery Crate (ETH-187) is announced on its own, without naming what is inside.
    if (entity !== undefined && state.config.startCrate === true && carriesCrate(entity)) emit({ type: 'crateIssued', actor: m.actor, name: m.name });
    if (entity === undefined) continue;
    const summary = issuedKitSummary(entity);
    if (summary.items.length === 0) continue;
    const enchanted = enchantedKitIds(entity);
    const stamped = stampedKitIds(entity);
    emit({
      type: 'kitIssued',
      actor: m.actor,
      name: m.name,
      items: summary.items,
      ...(summary.wornCount < summary.items.length ? { wornCount: summary.wornCount } : {}),
      ...(Object.keys(summary.counts).length > 0 ? { counts: summary.counts } : {}),
      ...(enchanted.length > 0 ? { enchanted } : {}),
      ...(stamped.length > 0 ? { stamped } : {}),
    });
  }
  const known = state.config.startKnown ?? [];
  if (known.length > 0) emit({ type: 'startKnown', categories: [...known] });
  const ranks = state.config.lootMagic ?? 0;
  if (ranks > 0) emit({ type: 'prospecting', ranks });
}

/** True once the run has ended. */
export function runOver(state: RunState): boolean {
  return state.domains.run.end !== null;
}

/** The living party members' ids, in party order. */
export function livingParty(state: RunState): EntityId[] {
  return state.party.filter((id) => {
    const actor = state.entities[id]?.actor;
    return actor !== undefined && actor.hp > 0;
  });
}

/**
 * Looks at what happened since `events[from]` and ends the run if it is over. Returns true if the
 * run has ended. Emits `turnedBack`, `fell` and `runEnded` as it finds them.
 */
export function settleRun(state: RunState, events: readonly SimEvent[], from: number, emit: Emit): boolean {
  const slice = state.domains.run;
  if (slice.end !== null) return true;

  let left: Extract<SimEvent, { type: 'leftDungeon' }> | null = null;
  for (let i = from; i < events.length; i++) {
    const e = events[i] as SimEvent;
    if (e.type === 'ruleFired' && e.action === ACT_RETREAT_RUN.id && slice.leaving === null) {
      slice.leaving = { turn: state.turn, reason: 'rule', by: e.actor, announced: false, ...(e.condition === COND_CONTRACTS_COMPLETE.id && hasFetchContract(state) ? { done: true as const } : {}) };
    } else if (e.type === 'leftDungeon') {
      left = e;
    }
  }
  const leaving = slice.leaving;
  if (leaving !== null && !leaving.announced) {
    leaving.announced = true;
    emit({ type: 'turnedBack', actor: leaving.by, reason: leaving.reason });
  }

  // Who fell in this stretch of events (the wipe's cause names the last one's killer).
  let lastKiller: Killer | null = null;
  for (const id of state.party) {
    const entity = state.entities[id];
    if (entity?.actor === undefined || entity.actor.hp > 0 || slice.fallen.includes(id)) continue;
    slice.fallen.push(id);
    // A fatal status can skip turn-end hooks. Start the refill clock on the fall itself.
    if (unquietEffect(state) !== undefined && partyOnFloor(state, entity.floor).length === 0) {
      state.domains.floors.lastVacated[entity.floor] = state.turn;
    }
    clearPossession(entity);
    clampPartyVitals(state);
    const depth = floorNode(state, entity.floor).depth;
    lastKiller = killerOf(state, entity, events, from);
    emit({
      type: 'fell',
      actor: id,
      name: entity.adventurer?.name ?? `#${id}`,
      floor: entity.floor,
      pos: { x: entity.pos.x, y: entity.pos.y },
      depth,
      killer: lastKiller,
    });
  }

  if (left !== null) {
    const victory = victoryDetail(state);
    end(state, events, emit, victory.won ? 'victory' : 'retreat', leftCause(state, victory.detail, victory.won));
    return true;
  }
  if (livingParty(state).length === 0) {
    end(state, events, emit, 'wipe', wipeCause(state, lastKiller));
    return true;
  }
  return false;
}

/** Whether walking out now wins the run: at least one victory check applies and all that apply are met. */
export function victoryDetail(state: RunState): { won: boolean; detail: string } {
  const results = VICTORY_CHECKS.map((c) => c.check(state)).filter((r) => r.applies);
  const won = results.length > 0 && results.every((r) => r.met);
  return { won, detail: results.map((r) => r.detail).join(' ') };
}

/**
 * Ends the run. `stepEvents` is every event of this step so far (`step`'s own array). On a wipe it
 * first emits `earningsLost` with what the wipe takes: the step's trackers haven't run yet, so
 * the at-risk totals are projected over the step's events and the `runEnded` to come, which is
 * what `reduceTrackers` will make of them and what `runResult` then reads.
 */
function end(state: RunState, stepEvents: readonly SimEvent[], emit: Emit, outcome: RunOutcome, cause: string): void {
  const depth = state.domains.floors.deepest;
  state.domains.run.end = { outcome, turn: state.turn, cause, depth };
  const ended = { type: 'runEnded', outcome, cause, depth } as const;
  if (outcome === 'wipe') {
    const atRisk = projectedRewards(state, [...stepEvents, { ...ended, turn: state.turn }]);
    const lost = wipeLoss(atRisk, outcome);
    if (Object.keys(lost).length > 0) emit({ type: 'earningsLost', lost, atRisk, share: WIPE_LOSS_SHARE, depth });
  }
  const gold = state.domains.items.gold;
  const bonus = outcome === 'wipe' ? 0 : tradeBonusOf(state);
  if (gold > 0) {
    emit({
      type: 'goldSettled',
      gold,
      trophies: outcome === 'wipe' ? 0 : goldToTrophies(gold, GOLD_PER_TROPHY, bonus),
      ...(bonus > 0 ? { bonus } : {}),
      lost: outcome === 'wipe',
    });
  }
  const sale = itemSale(state, outcome);
  if (sale.items > 0) {
    emit({ type: 'itemsSettled', items: sale.items, value: sale.value, trophies: sale.trophies, lost: outcome === 'wipe', ...(sale.bonus === undefined ? {} : { bonus: sale.bonus }) });
  }
  // The party stash is sold at half price on a wipe (ETH-245); on a victory or a retreat it went out with the packs above.
  const stash = stashSale(state, outcome);
  if (stash !== null) emit({ type: 'stashSettled', items: stash.items, value: stash.value, trophies: stash.trophies });
  const supplies = settleSupplies(state, outcome);
  if (supplies !== null) {
    emit({
      type: 'suppliesSettled',
      returned: { ...supplies.returned },
      banked: { ...supplies.banked },
      sold: { ...supplies.sold },
      lost: { ...supplies.lost },
      wipe: outcome === 'wipe',
    });
  }
  emit(ended);
}

function leftCause(state: RunState, checks: string, won: boolean): string {
  const deepest = state.domains.floors.deepest;
  const bottom = dungeonDepth(state);
  const revealed = depthRevealed(state);
  const reached =
    deepest === bottom
      ? `reached the bottom of the dungeon (floor ${bottom})`
      : revealed
        ? `reached floor ${deepest} of ${bottom}`
        : `reached floor ${deepest}`;
  const leaving = state.domains.run.leaving;
  const why =
    leaving === null
      ? `The party ${reached} and walked out of the dungeon.`
      : leaving.reason === 'ordered'
        ? `The party ${reached}, was ordered to retreat and walked out of the dungeon.`
        : `The party ${reached}, turned back and walked out of the dungeon.`;
  if (checks === '') return why;
  return won ? `${checks} ${why}` : `${why} Not everything was done: ${checks}`;
}

/** The wipe's cause: the last to fall, what killed them (ETH-075) and where. */
function wipeCause(state: RunState, killer: Killer | null): string {
  const fallen = state.domains.run.fallen;
  const lastId = fallen.at(-1);
  const last = lastId === undefined ? undefined : state.entities[lastId];
  if (last === undefined) return 'Nobody in the party is left standing.';
  const line = deathLine(last.adventurer?.name ?? `#${last.id}`, killer, floorNode(state, last.floor).depth);
  return fallen.length === 1 ? `${line}.` : `${line}, the last of the party standing.`;
}

/** "Mira was slain by a slate hound on floor 4": a death as a clause, without the full stop (ETH-075). */
export function deathLine(name: string, killer: Killer | null, depth: number, tense: 'past' | 'present' = 'past'): string {
  return `${name} ${deathPredicate(killer, tense)} on floor ${depth}`;
}

/**
 * The finished run's `RunResult`, for meta's `applyRunResult`: the at-risk totals, any post-exit
 * `converted` currencies (ETH-083), the turns, the deepest floor and every tracker's extras (plus
 * `extras['run.end']`, the `RunEnd`, `extras['run.party']`, the party's `PartyMemberRecord`s, and
 * `extras['run.gold']`, the `GoldConversionRecord`, and `extras['run.items']`, the `ItemSaleRecord`,
 * ETH-171, and `extras['run.stash']`, the `StashSaleRecord`, only on a wipe that sold the party stash, ETH-245). `lost` is what a wipe takes (`wipeLoss`,
 * ETH-023), empty for a victory or a retreat. Throws if the run hasn't ended.
 */
export function runResult(state: RunState): RunResult {
  const runEnd = state.domains.run.end;
  if (runEnd === null) throw new Error('The run has not ended');
  const atRisk = state.domains.run.rewards.atRisk;
  const gold = state.domains.items.gold;
  const bonus = runEnd.outcome === 'wipe' ? 0 : tradeBonusOf(state);
  const trophies = runEnd.outcome === 'wipe' ? 0 : goldToTrophies(gold, GOLD_PER_TROPHY, bonus);
  const goldRecord: GoldConversionRecord = { gold, trophies, rate: GOLD_PER_TROPHY, ...(bonus > 0 ? { bonus } : {}) };
  const sale = itemSale(state, runEnd.outcome);
  const supplies = settleSupplies(state, runEnd.outcome);
  const stash = stashSale(state, runEnd.outcome);
  const converted = trophies + sale.trophies + (stash?.trophies ?? 0);
  const trackers = trackerExtras(state);
  const party = partyRecords(state);
  const trophyStories = bossTrophyStories(state, party);
  Reflect.deleteProperty(trackers, BOSS_TROPHIES_TRACKER.id);
  const contractBonus = contractLedger(state)?.bonus;
  const contracts = trackers[CONTRACTS_TRACKER.id] as ContractRecord[] | undefined;
  return clonePlain({
    outcome: runEnd.outcome,
    atRisk,
    lost: wipeLoss(atRisk, runEnd.outcome),
    ...(converted > 0 ? { converted: { [TROPHIES]: converted } } : {}),
    turns: state.turn,
    deepestDepth: state.domains.floors.deepest,
    extras: {
      ...trackers,
      ...(contractBonus === undefined ? {} : { 'run.contractBonus': contractBonus }),
      ...(contracts === undefined ? {} : { [CONTRACTS_TRACKER.id]: revealContractRecords(state, contracts) }),
      'run.end': runEnd,
      'run.party': party,
      ...(trophyStories === undefined ? {} : { 'run.bossTrophies': trophyStories }),
      'run.gold': goldRecord,
      'run.items': sale,
      ...(stash === null ? {} : { 'run.stash': stash }),
      ...(supplies === null ? {} : { 'run.supplies': supplies }),
      ...omensExtra(state),
    },
  });
}

/** `extras['run.omens']` when the config had Omens on or mid-run curses were taken, else nothing (a run without either is unchanged). */
function omensExtra(state: RunState): Record<string, OmensRecord> {
  const omens = state.config.omens ?? [];
  const curses = state.domains.stats.cursesTaken ?? [];
  if (omens.length === 0 && curses.length === 0) return {};
  return {
    'run.omens': {
      omens: omens.map((o) => ({ id: o.id, rank: o.rank })),
      ...(curses.length === 0 ? {} : { curses: curses.map((c) => ({ id: c.id, label: c.label })) }),
      multiplier: rewardMultiplier(state),
    },
  };
}

/** Who set out, in party order, for the run summary and the run history. */
function partyRecords(state: RunState): PartyMemberRecord[] {
  return state.party.flatMap((id) => {
    const a = state.entities[id]?.adventurer;
    if (a === undefined) return [];
    const record: PartyMemberRecord = { actor: id, name: a.name, classId: a.classId, raceId: a.raceId };
    if (a.recordId !== undefined) record.recordId = a.recordId;
    return [record];
  });
}

/** The finished run's report for the UI. Throws if the run hasn't ended. */
export function runReport(state: RunState): RunReport {
  const result = runResult(state);
  return { result, end: result.extras['run.end'] as RunEnd };
}
