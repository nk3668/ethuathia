/**
 * Wording and figures for the run summary (`RunSummary.tsx`), kept apart from the components so
 * they can be tested on their own.
 */
import { formatNumber } from '../../core';
import { addCurrencies, CURRENCY_INFO, isMilestoneOpen, latestUnlocks, milestoneTargets, RUN_RECORD_MOMENTS } from '../../meta';
import type { Currencies, Profile, RunRecord } from '../../meta';
import { OMENS, BUILDINGS, CONTRACTS, TALENT_TREES, TALENTS, defName, DEITIES, describeMilestoneMet, DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, itemValueToTrophies, LOST_CHARTS, tierBand, tierGateId, UPGRADES, VALUE_PER_TROPHY } from '../../content';
import type { Milestone } from '../../content';
import {
  CHRONICLE_TRACKER,
  DEPTH_TRACKER,
  depthRenown,
  describeRequirement,
  favorDeity,
  favorKey,
  FRAGMENTS,
  FRAGMENTS_TRACKER,
  recordedRenownExponent,
  recordedRenownPerFloor,
  RENOWN,
  RENOWN_DEPTH_EXPONENT,
  RENOWN_PER_FLOOR,
  renownByFloor,
  renownForFloor,
  SALVAGE_TRACKER_ID,
  topMoments,
  TROPHIES,
  TURNS_PER_RENOWN,
  turnsRenown,
  WIPE_LOSS_SHARE,
} from '../../sim';
import type { ChronicleEntry, BountyRecord, ContractRecord, FallenRecord, FloorRenown, GoldConversionRecord, ItemSaleRecord, OmensRecord, PartyMemberRecord, RewardAmounts, RunEnd, RunOutcome, RunReport, SalvageTrackerState, StashSaleRecord, SuppliesSettlementRecord } from '../../sim';

/** Formats a `SuppliesSettlementRecord` into a concise summary line (ETH-173). */
export function formatSuppliesSummary(supplies: SuppliesSettlementRecord): string {
  const formatBucket = (counts: Readonly<Record<string, number>>) =>
    Object.entries(counts)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => `${formatNumber(qty)} ${defName(id)}`)
      .join(', ');
  const parts: string[] = [];
  const ret = formatBucket(supplies.returned);
  if (ret !== '') parts.push(`${ret} returned`);
  const bank = formatBucket(supplies.banked);
  if (bank !== '') parts.push(`${bank} banked`);
  const sold = formatBucket(supplies.sold);
  if (sold !== '') parts.push(`${sold} overflow sold`);
  const lost = formatBucket(supplies.lost);
  if (lost !== '') parts.push(`${lost} lost`);
  return parts.join(' · ');
}

/** Each outcome's heading and icon, so it never rests on color alone. */
export const OUTCOME_LOOK: Readonly<Record<RunOutcome, { title: string; icon: string }>> = {
  victory: { title: 'Victory', icon: '★' },
  retreat: { title: 'Retreat', icon: '⇡' },
  wipe: { title: 'Wipe', icon: '✝' },
};

/** A currency id's name: Renown, Trophies, Chart Fragments, or "Favor (Dawn)" for `favor:<deity>`. */
export function currencyName(key: string): string {
  if (key === RENOWN) return CURRENCY_INFO.renown.name;
  if (key === TROPHIES) return CURRENCY_INFO.trophies.name;
  if (key === FRAGMENTS) return CURRENCY_INFO.fragments.name;
  const deity = favorDeity(key);
  if (deity === null) return key;
  return `${CURRENCY_INFO.favor.name} (${DEITIES.has(deity) ? DEITIES.get(deity).name : deity})`;
}

export interface CurrencyRow {
  key: string;
  /** Earned this run, before any wipe loss. */
  atRisk: number;
  /** Lost to a wipe (ETH-023). */
  lost: number;
  /** What went into the banked total. */
  banked: number;
}

/** One row per currency earned or lost. Renown and Trophies always show. */
export function currencyRows(report: RunReport): CurrencyRow[] {
  const { atRisk, lost, converted } = report.result;
  const keys = [...new Set([RENOWN, TROPHIES, ...Object.keys(atRisk), ...Object.keys(lost), ...Object.keys(converted ?? {})])];
  return keys.map((key) => {
    const earned = (atRisk[key] ?? 0) + (converted?.[key] ?? 0);
    const gone = lost[key] ?? 0;
    return { key, atRisk: earned, lost: gone, banked: earned - gone };
  });
}

/** Carried-item sale record (`extras['run.items']`, ETH-171), or `null` when absent, malformed or empty. */
export function itemSaleOf(report: RunReport): ItemSaleRecord | null {
  const raw = report.result.extras['run.items'];
  if (typeof raw !== 'object' || raw === null) return null;
  const { items, value, trophies, rate, bonus } = raw as Partial<ItemSaleRecord>;
  if (
    typeof items !== 'number' ||
    !Number.isInteger(items) ||
    items <= 0 ||
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    typeof trophies !== 'number' ||
    !Number.isInteger(trophies) ||
    trophies < 0 ||
    typeof rate !== 'number' ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    return null;
  }
  return { items, value, trophies, rate, ...(typeof bonus === 'number' && Number.isFinite(bonus) && bonus > 0 ? { bonus } : {}) };
}

/** The party stash's half-price sale on a wipe (`extras['run.stash']`, ETH-245), or `null` when there was none or it is malformed. */
export function stashSaleOf(report: RunReport): StashSaleRecord | null {
  const raw = report.result.extras['run.stash'];
  if (typeof raw !== 'object' || raw === null) return null;
  const { items, value, trophies, rate } = raw as Partial<StashSaleRecord>;
  if (typeof items !== 'number' || !Number.isInteger(items) || items <= 0 || typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (typeof trophies !== 'number' || !Number.isInteger(trophies) || trophies < 0 || typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) return null;
  return { items, value, trophies, rate };
}

/** The Omens and mid-run curses the run had on and the reward multiplier they paid (`extras['run.omens']`, ETH-185, ETH-105), or `null` when none was on. */
export function omensOf(report: RunReport): { lines: { name: string; rank: number }[]; curses: { id: string; label: string }[]; multiplier: number } | null {
  const raw = report.result.extras['run.omens'] as Partial<OmensRecord> | undefined;
  if (typeof raw !== 'object' || raw === null) return null;
  const omens = Array.isArray(raw.omens) ? raw.omens : [];
  const curses = Array.isArray(raw.curses)
    ? raw.curses.filter((c): c is { id: string; label: string } => typeof c?.id === 'string' && typeof c?.label === 'string')
    : [];
  if (omens.length === 0 && curses.length === 0) return null;
  const superseded = new Set(curses.map((c) => c.id));
  const multiplier = typeof raw.multiplier === 'number' && Number.isFinite(raw.multiplier) ? raw.multiplier : 1;
  return {
    lines: omens.filter((o) => !superseded.has(o.id)).map((o) => ({ name: defName(o.id), rank: o.rank })),
    curses,
    multiplier,
  };
}

/** Leftover gold conversion record (`extras['run.gold']`, ETH-083), or `null` when absent or malformed. */
export function goldConversionOf(report: RunReport): GoldConversionRecord | null {
  const raw = report.result.extras['run.gold'];
  if (typeof raw !== 'object' || raw === null) return null;
  const { gold, trophies, rate, bonus } = raw as Partial<GoldConversionRecord>;
  if (
    typeof gold !== 'number' ||
    !Number.isFinite(gold) ||
    gold < 0 ||
    typeof trophies !== 'number' ||
    !Number.isInteger(trophies) ||
    trophies < 0 ||
    typeof rate !== 'number' ||
    !Number.isFinite(rate) ||
    rate <= 0
  ) {
    return null;
  }
  return { gold, trophies, rate, ...(typeof bonus === 'number' && Number.isFinite(bonus) && bonus > 0 ? { bonus } : {}) };
}

/** Salvage summary read from `extras['track.salvage']` (ETH-188). */
export interface SalvageSummary {
  readonly items: number;
  readonly value: number;
  readonly trophies: number;
  readonly rate: number;
}

/** The run's Field Salvage Kit breakdown tally (`extras['track.salvage']`), or `null` if none / malformed / empty. */
export function salvageOf(report: RunReport): SalvageSummary | null {
  const raw = report.result.extras[SALVAGE_TRACKER_ID];
  if (typeof raw !== 'object' || raw === null) return null;
  const { items, value } = raw as Partial<SalvageTrackerState>;
  if (
    typeof items !== 'number' ||
    !Number.isInteger(items) ||
    items <= 0 ||
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0
  ) {
    return null;
  }
  return { items, value, trophies: itemValueToTrophies(value, VALUE_PER_TROPHY), rate: VALUE_PER_TROPHY };
}

function validSupplyMap(raw: unknown): Record<string, number> | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const out: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) return null;
    if (val > 0) out[key] = val;
  }
  return out;
}

/** Town supplies settlement (`extras['run.supplies']`, ETH-173), or `null` when absent, malformed or empty. */
export function suppliesOf(report: RunReport): SuppliesSettlementRecord | null {
  const raw = report.result.extras['run.supplies'];
  if (typeof raw !== 'object' || raw === null) return null;
  const { returned, banked, sold, lost } = raw as Partial<SuppliesSettlementRecord>;
  const r = validSupplyMap(returned);
  const b = validSupplyMap(banked);
  const s = validSupplyMap(sold);
  const l = validSupplyMap(lost);
  if (r === null || b === null || s === null || l === null) return null;
  if (Object.keys(r).length === 0 && Object.keys(b).length === 0 && Object.keys(s).length === 0 && Object.keys(l).length === 0) {
    return null;
  }
  return { returned: r, banked: b, sold: s, lost: l };
}

/** The wipe loss as a whole percentage: "25%". */
export const WIPE_LOSS_PERCENT = `${Math.round(WIPE_LOSS_SHARE * 100)}%`;

/** The Renown formula shown in tooltips, derived from the tuneable constants in `trackers.ts` (ETH-085). */
const DELVE_EXPONENT = DUNGEON_OLD_DELVE.renownExponent ?? RENOWN_DEPTH_EXPONENT;
export function renownFormula(profile: Profile) {
  const open = isMilestoneOpen(profile, DUNGEON_UNDERFOLD.id);
  const { renownExponent, renownPerFloor } = DUNGEON_UNDERFOLD;
  const deep = open
    ? `In the Underfold, earn ${renownPerFloor} × floor^${renownExponent}. `
    : '';
  return {
    text: `From floor 2, earn ${RENOWN_PER_FLOOR} × floor^${DELVE_EXPONENT} in the Old Delve. ${deep}` +
      `Round each award separately. Survive ${TURNS_PER_RENOWN} turns for each additional point.`,
    examples: `Old Delve · Floor 2: ${renownForFloor(2, DELVE_EXPONENT)} · Floor 10: ${renownForFloor(10, DELVE_EXPONENT)}.` +
      (open ? ` Underfold · Floor 10: ${renownForFloor(10, renownExponent, renownPerFloor)} · Floor 20: ${renownForFloor(20, renownExponent, renownPerFloor)}.` : ''),
  };
}

/** How a run's earned Renown breaks down by floor, turns, contracts and other bonuses (ETH-085). */
export interface RenownBreakdown {
  /** Per-floor depth Renown for floors `2..deepestDepth` (empty when `deepestDepth <= 1`). */
  readonly floors: readonly FloorRenown[];
  /** Sum of `floors`. */
  readonly depth: number;
  /** Renown from turns survived (`turnsRenown(turns)`). */
  readonly turns: number;
  /** Total turns survived, for the label. */
  readonly turnCount: number;
  /** Renown from completed contracts. */
  readonly contracts: number;
  readonly contractBonus: number;
  /** Remaining earned Renown (e.g. run-wide reward multipliers), when positive. */
  readonly other: number;
}

/**
 * Breaks a finished run's earned Renown down into per-floor depth rewards, turns survived,
 * completed contracts and any remaining bonus (such as run modifiers). Works identically for
 * live runs and past runs rebuilt from Run History (`reportFromRecord`). Returns `null` when
 * the current formula's components exceed the recorded earned Renown (e.g. a past run saved
 * before ETH-085's depth-weighted formula), rather than showing numbers that contradict the total.
 */
export function renownBreakdown(report: RunReport): RenownBreakdown | null {
  const exponent = recordedRenownExponent(report.result.extras);
  const rate = recordedRenownPerFloor(report.result.extras);
  const floors = renownByFloor(report.result.deepestDepth, exponent, rate);
  const depth = depthRenown(report.result.deepestDepth, exponent, rate);
  const turns = turnsRenown(report.result.turns);
  const contracts = contractsOf(report).reduce((sum, c) => sum + (c.complete ? (c.reward[RENOWN] ?? 0) : 0), 0);
  const earned = report.result.atRisk[RENOWN] ?? 0;
  const contractBonus = contractBonusOf(report)?.[RENOWN] ?? 0;
  const other = earned - (depth + turns + contracts + contractBonus);
  if (other < 0) return null;
  return { floors, depth, turns, turnCount: report.result.turns, contracts, contractBonus, other };
}

/** The line under the currency table: how this outcome treated the run's at-risk earnings. */
export function lossNote(outcome: RunOutcome): string {
  return outcome === 'wipe'
    ? `The wipe took ${WIPE_LOSS_PERCENT} of each currency earned this run, rounded in your disfavor. The rest is banked.`
    : `Everything earned this run is banked: only a wipe loses ${WIPE_LOSS_PERCENT} of a run’s earnings.`;
}

/** The Lost Charts found this run (`extras['track.fragments']`, ETH-300): banked, or lost with a wipe. */
export function lostChartsOf(report: RunReport): string[] {
  const value = report.result.extras[FRAGMENTS_TRACKER.id];
  const found = typeof value === 'object' && value !== null ? (value as { found?: unknown }).found : undefined;
  return Array.isArray(found) ? found.filter((id): id is string => typeof id === 'string' && LOST_CHARTS.has(id)) : [];
}

/** Who fell this run, from the deaths tracker (`extras['track.deaths']`). */
export function fallenOf(report: RunReport): readonly FallenRecord[] {
  const deaths = report.result.extras['track.deaths'] as { fallen?: FallenRecord[] } | undefined;
  return deaths?.fallen ?? [];
}

/** How many turns cursed gear was worn this run (`extras['track.cursedGear']`, ETH-142); 0 if the result doesn't say. */
export function cursedGearTurnsOf(report: RunReport): number {
  const value = report.result.extras['track.cursedGear'];
  const turns = typeof value === 'object' && value !== null ? (value as { turns?: unknown }).turns : undefined;
  return typeof turns === 'number' && Number.isFinite(turns) ? turns : 0;
}

/** The content ids the Codex tracker discovered this run (`extras['track.codex']`, ETH-065). */
export function discoveriesOf(report: RunReport): string[] {
  const codex = report.result.extras['track.codex'];
  return typeof codex === 'object' && codex !== null ? Object.keys(codex) : [];
}

/** One line per thing the latest run's milestones opened (ETH-074). */
export interface UnlockLine {
  id: string;
  name: string;
  /** The milestone met, as a past-tense clause: "you reached floor 3". */
  why: string;
  /** For a building tier (ETH-170): the building and the band that opened, which is 2 or more. */
  tier?: { building: string; band: number };
  /** For an upgrade node a milestone revealed (ETH-036): the building that sells it. The line says it can now be bought. */
  reveals?: { building: string };
  /** An Omen a milestone opened (ETH-067): the line says it can now be switched on. */
  omen?: true;
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** "The Smithy's second tier is open", the run summary's line for a building tier (ETH-170). */
export function tierOpenText(tier: { building: string; band: number }): string {
  return `The ${tier.building}'s ${ORDINALS[tier.band - 1] ?? `${tier.band}th`} tier is open`;
}

/** The building and band a tier gate target id (`tierGateId`) opens, or `undefined` for any other id. */
function tierOfTarget(id: string): UnlockLine['tier'] {
  for (const building of BUILDINGS.all()) {
    for (const gate of building.tierGates ?? []) {
      if (tierGateId(building.id, gate.fromTier) === id) return { building: building.name, band: tierBand(building, gate.fromTier) };
    }
  }
  return undefined;
}

/** What the profile's latest run opened, or run number `run`'s (ETH-048), from the `milestones` slice. */
export function unlockLines(profile: Profile, run?: number): UnlockLine[] {
  const targets = milestoneTargets();
  const unlocks = run === undefined ? latestUnlocks(profile) : profile.milestones.unlocked.filter((u) => u.run === run);
  return unlocks.flatMap((u) => {
    const target = targets.find((t) => t.id === u.id);
    if (target === undefined) return [];
    const tier = tierOfTarget(u.id);
    const node = UPGRADES.has(u.id) ? UPGRADES.get(u.id) : undefined;
    const reveals = node === undefined ? undefined : { building: BUILDINGS.has(node.building) ? BUILDINGS.get(node.building).name : node.building };
    return [{ id: u.id, name: target.name, why: unlockWhy(target.unlock), ...(tier === undefined ? {} : { tier }), ...(reveals === undefined ? {} : { reveals }), ...(OMENS.has(u.id) ? { omen: true as const } : {}) }];
  });
}

/** The milestone met as a clause; a building quest says its own ("you brought the anvil home", ETH-093). */
function unlockWhy(unlock: Milestone): string {
  if (unlock.kind === 'objectiveDone' && unlock.owner.kind === 'contract' && CONTRACTS.has(unlock.owner.id)) {
    const text = CONTRACTS.get(unlock.owner.id).openedText;
    if (text !== undefined) return text;
  }
  return describeMilestoneMet(unlock, describeRequirement, defName);
}

/**
 * A talent build in words (ETH-217), tree by tree with the points spent: "Bulwark 12 · Warlord 5".
 * Empty for no talents. Trees are listed most points first.
 */
export function talentBuildText(build: Readonly<Record<string, number>> | undefined): string {
  const byTree = new Map<string, number>();
  for (const [id, rank] of Object.entries(build ?? {})) {
    if (rank > 0 && TALENTS.has(id)) byTree.set(TALENTS.get(id).tree, (byTree.get(TALENTS.get(id).tree) ?? 0) + rank);
  }
  return [...byTree.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([tree, points]) => `${TALENT_TREES.has(tree) ? TALENT_TREES.get(tree).name : tree} ${points}`)
    .join(' · ');
}

/** Who set out (`extras['run.party']`, ETH-048), or an empty list if the result doesn't say. */
export function partyOf(report: RunReport): readonly PartyMemberRecord[] {
  const party = report.result.extras['run.party'];
  return Array.isArray(party) ? (party as PartyMemberRecord[]) : [];
}

/** The run's bounties (`extras['track.bounties']`, ETH-029), or an empty list for a run that took none. */
export function bountiesOf(report: RunReport): readonly BountyRecord[] {
  const bounties = report.result.extras['track.bounties'];
  return Array.isArray(bounties) ? (bounties as BountyRecord[]) : [];
}

export function contractBonusOf(report: RunReport): RewardAmounts | undefined {
  return report.result.extras['run.contractBonus'] as RewardAmounts | undefined;
}

/** The run's contracts (`extras['track.contracts']`, ETH-024), or an empty list if the result doesn't say. */
export function contractsOf(report: RunReport): readonly ContractRecord[] {
  const contracts = report.result.extras['track.contracts'];
  return Array.isArray(contracts) ? (contracts as ContractRecord[]) : [];
}

/**
 * How many moments the run summary lists: as many as the run history keeps, so a past run's
 * summary shows the same list as when it ended.
 */
export const SUMMARY_MOMENTS = RUN_RECORD_MOMENTS;

/**
 * The run's most notable chronicle moments (`extras['track.chronicle']`, ETH-120), at most
 * `SUMMARY_MOMENTS`, in the order they happened; empty if the result doesn't say.
 */
export function momentsOf(report: RunReport): ChronicleEntry[] {
  const entries = report.result.extras[CHRONICLE_TRACKER.id];
  return Array.isArray(entries) ? topMoments(entries as ChronicleEntry[], SUMMARY_MOMENTS) : [];
}

/** The cause shown for a past run recorded before causes were kept. */
export const NO_CAUSE = 'No details were kept for this run.';

/** Turn counts in full, as in the top bar. */
export const TURN_FORMAT = new Intl.NumberFormat('en-US');

/**
 * A recorded run (the profile's `history`, ETH-048) as a `RunReport`, so the run summary can show
 * it again. Party members are numbered by their place in the party.
 */
export function reportFromRecord(record: RunRecord): RunReport {
  const earned = addCurrencies(record.banked, record.lost);
  const convertedTrophies =
    record.outcome !== 'wipe' ? Math.min(earned.trophies, (record.gold?.trophies ?? 0) + (record.items?.trophies ?? 0)) : 0;
  const atRiskCurrencies =
    convertedTrophies > 0 ? { ...earned, trophies: earned.trophies - convertedTrophies } : earned;
  const converted = convertedTrophies > 0 ? { [TROPHIES]: convertedTrophies } : undefined;
  const party: PartyMemberRecord[] = record.party.map((m, i) => ({ actor: i, name: m.name, classId: m.classId, raceId: m.raceId }));
  // The record keeps how they died as words only (`how`); runs recorded before ETH-075 just fell.
  const fallen: FallenRecord[] = record.party.flatMap((m, i) =>
    m.fell === null ? [] : [{ actor: i, name: m.name, depth: m.fell.depth, turn: m.fell.turn, killer: null, how: m.fell.how ?? 'fell' }],
  );
  const end: RunEnd = { outcome: record.outcome, turn: record.turns, cause: record.cause === '' ? NO_CAUSE : record.cause, depth: record.deepestDepth };
  return {
    result: {
      outcome: record.outcome,
      atRisk: rewardsFromCurrencies(atRiskCurrencies),
      lost: rewardsFromCurrencies(record.lost),
      ...(converted !== undefined ? { converted } : {}),
      turns: record.turns,
      deepestDepth: record.deepestDepth,
      extras: {
        'run.end': end,
        'run.party': party,
        ...(record.renownExponent === undefined && record.renownPerFloor === undefined
          ? {}
          : {
              [DEPTH_TRACKER.id]: {
                deepest: record.deepestDepth,
                ...(record.renownExponent === undefined ? {} : { renownExponent: record.renownExponent }),
                ...(record.renownPerFloor === undefined ? {} : { renownPerFloor: record.renownPerFloor }),
              },
            }),
        ...(record.gold !== undefined ? { 'run.gold': { ...record.gold } } : {}),
        ...(record.items !== undefined ? { 'run.items': { ...record.items } } : {}),
        ...(record.salvage !== undefined ? { [SALVAGE_TRACKER_ID]: { items: record.salvage.items, value: record.salvage.value } } : {}),
        ...(record.omens !== undefined
          ? {
              'run.omens': {
                omens: record.omens.omens.map((o) => ({ ...o })),
                ...(record.omens.curses === undefined ? {} : { curses: record.omens.curses.map((c) => ({ ...c })) }),
                multiplier: record.omens.multiplier,
              },
            }
          : {}),
        ...(record.supplies !== undefined
          ? {
              'run.supplies': {
                returned: { ...record.supplies.returned },
                banked: { ...record.supplies.banked },
                sold: { ...record.supplies.sold },
                lost: { ...record.supplies.lost },
              },
            }
          : {}),
        'track.deaths': { fallen },
        ...(record.lostCharts !== undefined ? { [FRAGMENTS_TRACKER.id]: { found: [...record.lostCharts] } } : {}),
        'track.codex': Object.fromEntries(record.met.map((id) => [id, []])),
        // Party members in the kept moments are numbered by party place, like `party` above.
        [CHRONICLE_TRACKER.id]: record.moments.map((m) => ({ ...m, actors: [...m.actors], ids: [...m.ids] })),
        ...(record.contractBonus === undefined ? {} : { 'run.contractBonus': rewardsFromCurrencies(record.contractBonus) }),
        'track.contracts': record.contracts.map((c) => ({ contract: c.id, complete: c.complete, reward: rewardsFromCurrencies(c.reward) })),
        ...(record.bounties === undefined
          ? {}
          : { 'track.bounties': record.bounties.map((b) => ({ bounty: b.id, complete: b.complete, reward: rewardsFromCurrencies(b.reward) })) }),
      },
    },
    end,
  };
}

/** `Currencies` as flat reward amounts (`renown`, `trophies`, `fragments`, `favor:<deity>`), leaving out zeros. */
function rewardsFromCurrencies(c: Currencies): RewardAmounts {
  const out: RewardAmounts = {};
  if (c.renown > 0) out[RENOWN] = c.renown;
  if (c.trophies > 0) out[TROPHIES] = c.trophies;
  if (c.fragments > 0) out[FRAGMENTS] = c.fragments;
  for (const [deity, n] of Object.entries(c.favor)) if (n > 0) out[favorKey(deity)] = n;
  return out;
}

/** A placeholder epitaph until the lineage system writes real ones (M5, CLAUDE.md §7). */
export function epitaph(report: RunReport): string {
  const last = fallenOf(report).at(-1);
  if (report.end.outcome === 'wipe' && last !== undefined) return `Here lies ${last.name}, who went no further than floor ${last.depth}.`;
  if (report.end.outcome === 'victory') return 'They went down, did what was asked, and came back up to tell of it.';
  return `They went as deep as floor ${report.end.depth} and lived to say so.`;
}
