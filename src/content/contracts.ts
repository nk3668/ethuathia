/**
 * Contracts: the main quests picked on the Prepare screen (CLAUDE.md §6, Quests). Victory needs
 * every selected contract complete and the party back out of the dungeon (ETH-024).
 *
 * A contract def says what is asked (`objective`, by `kind` with that kind's parameters) and what
 * completing it pays (`reward`, currency id → amount, paid into the run's at-risk total the moment
 * it completes). The sim's quests domain (`src/sim/quests/`) gives each objective kind its
 * meaning. Kinds so far:
 *
 * - `recover`: an item (`item`, a `relic` category item) lies on the dungeon's bottom floor, or on
 *   floor `depth` (ETH-093); the contract is complete while a living party member carries it.
 * - `gather`: one item (`item`, a `relic` category item) lies on each floor from `from` to `to`; the
 *   contract is complete while living party members carry `count` of them (ETH-027).
 *
 * A **building quest** (ETH-093) is a contract with `opens`: the Town building it opens. That
 * building's `unlock` is the matching `objectiveDone` milestone with `exited: true`. The building
 * quests themselves live in `buildingQuests.ts`. A **tier quest** (ETH-170) is the same thing aimed
 * at one of the building's tier gates (`opens: { building, fromTier }`): the gate's `unlock` is the
 * matching milestone, and it counts as a building quest for the one-per-run limit.
 *
 * The objective is the shared `Objective` (ETH-114, `objectives.ts`), measured by the sim's
 * objective engine. Later contract types (ETH-026 slay, ETH-027 gather and delve, ETH-032 rescue)
 * add an objective kind there and, if they place something, a floor plan hook.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { defineItem } from './items';
import type { ContentKind, ContentRef } from './kind';
import { objectiveRefs, objectiveSchema } from './objectives';
import type { Objective } from './objectives';
import { DUNGEONS } from './dungeons';
import { defShape, idSchema, positiveInt } from './schema';
import { BUILDINGS, CURRENCY_KEY, tierGateId } from './upgrades';
import type { BuildingDef } from './upgrades';

/**
 * What a contract asks for: an objective (ETH-114, `src/content/objectives.ts`). Kept as a name
 * for the contract's own code; any objective kind works, though only `recover` places something.
 */
export type ContractObjective = Objective;

/**
 * The named foe a slay contract sends the party after (ETH-026). Only a run that takes the contract
 * places it: with its guards, on one floor of `stratum` other than the last (`quests.foe`).
 */
export interface ContractFoe {
  readonly monster: string;
  readonly stratum: string;
  readonly guards: readonly { readonly monster: string; readonly count: number }[];
}

export interface ContractDef extends Def {
  readonly objective: ContractObjective;
  /** Set on a slay contract. Its `objective` counts the `died` event of `foe.monster`. */
  readonly foe?: ContractFoe;
  /**
   * What completing it pays into the run's at-risk total: currency id (`renown`, `trophies`,
   * `favor:deity.<id>`) → amount. Like every at-risk earning, a wipe loses a share of it (§3).
   */
  readonly reward: Readonly<Record<string, number>>;
  /**
   * The Town building this is the quest for (a `building.*` id), making it a building quest
   * (ETH-093): offered while that building is locked and enough of the open buildings' upgrades are
   * bought (`offerAt`), and only one building quest may be taken per run. The building's `unlock`
   * must be the `objectiveDone` milestone (`exited: true`) on this contract. A tier quest
   * (ETH-170) names a building and one of its tier gates instead: `{ building, fromTier }`, and the
   * gate's `unlock` must be that milestone.
   */
  readonly opens?: string | OpensTier;
  /**
   * For a building quest: the share (0 to 1) of the open buildings' upgrade nodes that has to be
   * bought before it is offered. Default `BUILDING_QUEST_SHARE`; the first quest asks for none.
   */
  readonly offerAt?: number;
  /**
   * The dungeon (a `dungeon.*` id) this contract is offered in (ETH-210). It is shown on Prepare only
   * once that dungeon is unlocked and picked, and a floor it names is checked against that dungeon's
   * shallowest roll (`depth.min`) instead of the shallowest dungeon of all. Without it the contract
   * is offered in every dungeon.
   */
  readonly dungeon?: string;
  /** For a building quest: what the party did, for the run summary's unlock line ("you brought the anvil home"). */
  readonly openedText?: string;
}

/** What a tier quest opens: the building and the first node row (`UpgradeNodeDef.tier`) of its gate (ETH-170). */
export interface OpensTier {
  readonly building: string;
  readonly fromTier: number;
}

/** The share of the open buildings' nodes that must be bought before a later building's quest is offered (ETH-093). ETH-161 tunes it. */
export const BUILDING_QUEST_SHARE = 0.3;

/** The share of a building's nodes in its open tiers that must be bought before its next tier's quest is offered (ETH-170). ETH-161 tunes it. */
export const TIER_QUEST_SHARE = 0.5;

/** The building a building quest or tier quest belongs to, or `undefined` for any other contract. */
export function opensBuilding(def: ContractDef): string | undefined {
  return typeof def.opens === 'object' ? def.opens.building : def.opens;
}

/** The gate a tier quest opens (`fromTier`), or `undefined` for a quest that opens a whole building. */
export function opensTier(def: ContractDef): number | undefined {
  return typeof def.opens === 'object' ? def.opens.fromTier : undefined;
}

/** The milestone target a building quest or tier quest opens: the building's id, or its gate's id. */
export function opensTarget(def: ContractDef): string | undefined {
  if (def.opens === undefined) return undefined;
  return typeof def.opens === 'object' ? tierGateId(def.opens.building, def.opens.fromTier) : def.opens;
}

/**
 * The share a building quest asks for before it is offered: its `offerAt`, or `BUILDING_QUEST_SHARE`
 * (`TIER_QUEST_SHARE` for a tier quest).
 */
export function offerShare(def: ContractDef): number {
  return def.offerAt ?? (typeof def.opens === 'object' ? TIER_QUEST_SHARE : BUILDING_QUEST_SHARE);
}

/** True for a building quest or a tier quest: a contract that opens a Town building or one of its tiers. */
export function isBuildingQuest(def: ContractDef): boolean {
  return def.opens !== undefined;
}

/** The deepest floor a contract asks for, if it names one: a `recover` item's `depth`, a `reach` objective's, or the end of a `gather` range. */
export function contractFloor(def: ContractDef): number | undefined {
  const { objective } = def;
  if (objective.kind === 'recover') return objective.depth;
  if (objective.kind === 'gather') return objective.to;
  return objective.kind === 'reach' ? objective.depth : undefined;
}

/** What is wrong with a contract asking for floor `floor`, or `null`: it must exist in the shallowest roll of its dungeon. */
function floorProblem(def: ContractDef, floor: number): string | null {
  const home = def.dungeon !== undefined && DUNGEONS.has(def.dungeon) ? DUNGEONS.get(def.dungeon) : undefined;
  const reachable = home === undefined ? Math.min(...DUNGEONS.all().map((d) => d.depth.min)) : home.depth.min;
  if (floor <= reachable) return null;
  const where = home === undefined ? 'a dungeon' : `"${home.id}"`;
  return `contract "${def.id}": asks for floor ${floor}, but ${where} can be as shallow as ${reachable} floors, so the quest could not always be done`;
}

/**
 * The floor check for contracts that are not building quests (ETH-027; those are checked by
 * `checkBuildingQuests`), and a `gather` range that can hold as many goods as it asks for.
 */
export function checkContractFloors(defs: readonly ContractDef[]): string[] {
  const problems: string[] = [];
  for (const def of defs) {
    const { objective } = def;
    if (objective.kind === 'gather' && objective.count > objective.to - objective.from + 1) {
      problems.push(`contract "${def.id}": asks for ${objective.count} goods, but floors ${objective.from} to ${objective.to} hold fewer`);
    }
    const floor = contractFloor(def);
    if (opensBuilding(def) !== undefined || floor === undefined) continue;
    const problem = floorProblem(def, floor);
    if (problem !== null) problems.push(problem);
  }
  return problems;
}

/**
 * Building quests have to stay doable as dungeons change (ETH-093): the floor one asks for is no
 * deeper than the shallowest dungeon the player could take it into, and the building it opens
 * names it as its unlock (and the other way round). The same holds for tier quests (ETH-170) and
 * their gates, and each building's quests get harder: the building's quest, then each tier quest
 * in gate order, ask for a deeper floor than the one before.
 */
export function checkBuildingQuests(defs: readonly ContractDef[]): string[] {
  const problems: string[] = [];
  for (const def of defs) {
    const buildingId = opensBuilding(def);
    if (buildingId === undefined) continue;
    const label = `contract "${def.id}"`;
    const floor = contractFloor(def);
    const problem = floor === undefined ? null : floorProblem(def, floor);
    if (problem !== null) problems.push(problem);
    const building = BUILDINGS.has(buildingId) ? BUILDINGS.get(buildingId) : undefined;
    if (building === undefined) continue; // an unknown id is reported by the ref check
    const tier = opensTier(def);
    if (tier === undefined) {
      if (!isQuestMilestone(building.unlock, def.id)) {
        problems.push(`${label}: opens "${building.id}", whose unlock must be an objectiveDone milestone on this contract with exited: true`);
      }
      continue;
    }
    const gate = (building.tierGates ?? []).find((g) => g.fromTier === tier);
    if (gate === undefined) {
      problems.push(`${label}: opens tier ${tier} of "${building.id}", which has no tier gate at that row`);
    } else if (!isQuestMilestone(gate.unlock, def.id)) {
      problems.push(`${label}: opens the tier ${tier} gate of "${building.id}", whose unlock must be an objectiveDone milestone on this contract with exited: true`);
    }
  }
  for (const building of BUILDINGS.all()) {
    const u = building.unlock;
    if (u?.kind === 'objectiveDone' && u.owner.kind === 'contract' && CONTRACTS.has(u.owner.id) && CONTRACTS.get(u.owner.id).opens !== building.id) {
      problems.push(`building "${building.id}": unlocked by "${u.owner.id}", which does not say it opens this building (\`opens\`)`);
    }
    for (const gate of building.tierGates ?? []) {
      const g = gate.unlock;
      if (g.kind !== 'objectiveDone' || g.owner.kind !== 'contract' || !CONTRACTS.has(g.owner.id)) continue;
      const opens = CONTRACTS.get(g.owner.id).opens;
      if (typeof opens !== 'object' || opens.building !== building.id || opens.fromTier !== gate.fromTier) {
        problems.push(`building "${building.id}": its tier ${gate.fromTier} gate is unlocked by "${g.owner.id}", which does not say it opens that tier (\`opens\`)`);
      }
    }
    problems.push(...checkQuestDepths(building, defs));
  }
  return problems;
}

/** True when `unlock` is the `objectiveDone` milestone, `exited: true`, on contract `id`. */
function isQuestMilestone(unlock: BuildingDef['unlock'], id: string): boolean {
  return unlock?.kind === 'objectiveDone' && unlock.owner.kind === 'contract' && unlock.owner.id === id && unlock.exited === true;
}

/**
 * The floor the order check uses: the set floor, or for a `recover` with no `depth` (the bottom floor)
 * its dungeon's deepest floor, `depth.max` (ETH-210). The dungeon is the contract's `dungeon`, else the shallowest.
 */
function orderFloor(def: ContractDef): number | undefined {
  const set = contractFloor(def);
  if (set !== undefined || def.objective.kind !== 'recover') return set;
  const dungeons = DUNGEONS.all();
  const home = def.dungeon !== undefined && DUNGEONS.has(def.dungeon) ? DUNGEONS.get(def.dungeon) : dungeons.reduce((a, b) => (b.depth.min < a.depth.min ? b : a));
  return home.depth.max;
}

/** Each quest of one building asks for a deeper floor than the one before: the building's quest, then each tier quest in gate order. */
function checkQuestDepths(building: BuildingDef, defs: readonly ContractDef[]): string[] {
  const problems: string[] = [];
  const own = defs.filter((d) => opensBuilding(d) === building.id);
  const ordered = [
    ...own.filter((d) => opensTier(d) === undefined),
    ...(building.tierGates ?? []).flatMap((g) => own.filter((d) => opensTier(d) === g.fromTier)),
  ];
  let before: ContractDef | undefined;
  for (const def of ordered) {
    const floor = orderFloor(def);
    if (floor === undefined) continue; // a quest with no floor at all can't be compared
    const previous = before === undefined ? undefined : orderFloor(before);
    if (before !== undefined && previous !== undefined && floor <= previous) {
      problems.push(`contract "${def.id}": asks for floor ${floor}, which is not deeper than floor ${previous} asked by "${before.id}" earlier in "${building.id}"`);
    }
    before = def;
  }
  return problems;
}

export const CONTRACTS = new Registry<ContractDef>('contract');

/** The slay contracts' foes (ETH-026), with the stratum each is posted in. */
export function contractFoes(): ContractFoe[] {
  return CONTRACTS.all().flatMap((d) => (d.foe === undefined ? [] : [d.foe]));
}

export const CONTRACT_KIND: ContentKind<ContractDef> = {
  registry: CONTRACTS,
  schema: z.strictObject({
    ...defShape('contract'),
    objective: objectiveSchema,
    foe: z
      .strictObject({
        monster: idSchema('monster'),
        stratum: idSchema('stratum'),
        guards: z.array(z.strictObject({ monster: idSchema('monster'), count: positiveInt })),
      })
      .optional(),
    reward: z
      .record(z.string().regex(CURRENCY_KEY, 'must be renown, trophies, fragments or favor:deity.<id>'), positiveInt)
      .refine((reward) => Object.keys(reward).length > 0, 'must pay something'),
    opens: z
      .union([idSchema('building'), z.strictObject({ building: idSchema('building'), fromTier: z.number().int('must be a whole number').min(2, 'must be 2 or more') })])
      .optional(),
    dungeon: idSchema('dungeon').optional(),
    offerAt: z.number().min(0, 'must be 0 to 1').max(1, 'must be 0 to 1').optional(),
    openedText: z.string().trim().min(1, 'must not be empty').optional(),
  }),
  check: (defs: readonly ContractDef[]) => [...checkContractFloors(defs), ...checkBuildingQuests(defs)],
  refs: (def) => {
    const refs: ContentRef[] = objectiveRefs('objective', def.objective);
    const building = opensBuilding(def);
    if (building !== undefined) refs.push({ path: typeof def.opens === 'object' ? 'opens.building' : 'opens', kind: 'building', id: building });
    if (def.dungeon !== undefined) refs.push({ path: 'dungeon', kind: 'dungeon', id: def.dungeon });
    if (def.foe !== undefined) {
      refs.push({ path: 'foe.monster', kind: 'monster', id: def.foe.monster }, { path: 'foe.stratum', kind: 'stratum', id: def.foe.stratum });
      def.foe.guards.forEach((g, i) => refs.push({ path: `foe.guards[${i}].monster`, kind: 'monster', id: g.monster }));
    }
    for (const key of Object.keys(def.reward)) {
      if (key.startsWith('favor:')) refs.push({ path: `reward.${key}`, kind: 'deity', id: key.slice('favor:'.length) });
    }
    return refs;
  },
};

/** Registers a def of this kind and returns it. Its shape is checked by `validateContent`. */
export function defineContract(def: ContractDef): ContractDef {
  return CONTRACTS.register(def);
}

// ---------------------------------------------------------------------------------------------
// The first contract (original names and text)

/** The relic the first contract asks for. Placed only by that contract, never by loot. */
export const ITEM_EMBER_RELIQUARY = defineItem({
  id: 'item.ember_reliquary',
  name: 'Ember Reliquary',
  description:
    'A palm-sized casket of blackened bronze, warm to the touch, with a coal-red glow behind its lattice. ' +
    'The town wants it back from the bottom of the dungeon. ' +
    'It is never sold or thrown out to save weight, and it drops where its bearer falls.',
  hint: 'A coal-warm bronze casket waiting on the lowest floor.',
  tags: ['relic', 'contract'],
  glyph: { ch: '&', color: '#ffb347', bold: true },
  category: 'relic',
  weight: 3,
  value: 0,
});

/** Recover the relic (CLAUDE.md §6): fetch the Ember Reliquary from the bottom floor and walk out with it. */
export const CONTRACT_RECOVER_RELIC = defineContract({
  id: 'contract.recover_relic',
  name: 'Recover the relic',
  description:
    'The Ember Reliquary lies somewhere on the bottom floor of the dungeon. Find it, carry it, and walk back out ' +
    'of the dungeon with it. ' +
    'If its bearer falls, it drops there, and the contract is not complete until a living adventurer carries it again.',
  hint: 'A guild writ to bring a lost bronze reliquary back from the bottom floor.',
  tags: ['contract'],
  objective: { kind: 'recover', item: ITEM_EMBER_RELIQUARY.id },
  reward: { renown: 150 },
});
