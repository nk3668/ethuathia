/**
 * Using an encounter (ETH-116): the `interact` action, its events, and what each kind of outcome
 * does. A new outcome kind doesn't compile until `HANDLERS` has its handler.
 */
import { ENCOUNTERS, ITEMS, MONSTERS, tableEntries } from '../../content';
import type { EncounterDef, EncounterOutcome, EncounterOutcomeKind, EncounterTableEntry } from '../../content';
import { DIRS_8, Grid } from '../../core';
import type { Pos, Rng } from '../../core';
import type { ActionDef } from '../actions';
import { scaledToDanger } from '../combat/dangerScaling';
import { takeFoundBounty } from '../quests/bounties';
import { ringBellWard, wakeDormantMonsters } from './silentBell';
import { nextGroupId, spawnMonster } from '../combat/monsters';
import type { Emit } from '../events';
import { newItem } from '../items/instance';
import type { ItemInstance } from '../items/instance';
import { tryIdentifyOnPickup } from '../items/effects';
import { isGearDef, isInstanceTypeKnown, needsTypeId } from '../items/identify';
import { addToInventory, placeItem, rememberTile } from '../items/inventory';
import { lootTable, pickLootDef } from '../items/loot';
import { actorAt, featureAt, getFloor } from '../entities';
import { itemName } from '../items/name';
import { runEffects } from '../stats/effects';
import { gildedYokeGoldAmount } from '../stats/cursedEffects';
import { isSheltered } from '../shelter';
import { isFirmGround } from '../state';
import type { ActorEntity, EntityId, FloorId, RunState } from '../state';
import { applyCursedModifier } from './cursedEncounters';
import { arrivalTile, floorDanger } from './dungeon';
import { storedLoot } from './encounterLoot';
import { encounterTarget, encounterUseRng, hasUses, isDraughtOutcome, pickChoice, pickEntry } from './encounters';
import type { EncounterEntity } from './encounters';
import { gateForInteract, OPEN_GATE_ACTION } from './gates';
import { mapNextFloor } from './mapReveal';
import { temperChoice, temperMember } from './temper';
import { promptAnswer, promptId } from '../prompts/answers';

export type EncounterEvent =
  /** A party member first saw the encounter entity `feature`. Says nothing about what it holds. */
  | { type: 'encounterSighted'; actor: EntityId; feature: EntityId; encounter: string; floor: FloorId; pos: Pos }
  /**
   * `actor` used the encounter entity `feature`, taking `choice`; `outcomeId` is the table row that
   * came up (a fountain's draught). It has `left` uses left (`null`: no limit). What it did follows
   * as its own events.
   */
  | { type: 'encounterUsed'; actor: EntityId; feature: EntityId; encounter: string; choice: string; outcomeId?: string; left: number | null; floor: FloorId; pos: Pos; why?: string }
  /**
   * A tempering raised `actor`'s worn `item` a rank (ETH-312); it is identified, so `name` and `enchant` (0: now
   * plain) say what it is now.
   */
  | { type: 'tempered'; actor: EntityId; feature: EntityId; encounter: string; item: string; name: string; enchant: number; floor: FloorId; pos: Pos }
  /** A tempering found nothing of `actor`'s to raise, and the party got `gold` for it (ETH-312). */
  | { type: 'temperSalvaged'; actor: EntityId; feature: EntityId; encounter: string; gold: number; floor: FloorId; pos: Pos }
  /** An encounter gave `actor` gold, or `qty` of `item` (`identified: false` when its type is unknown). */
  | { type: 'encounterGranted'; actor: EntityId; feature: EntityId; encounter: string; gold?: number; item?: string; name?: string; identified?: false; qty: number; floor: FloorId; pos: Pos }
  /** Using `feature` brought out `count` monsters (ETH-383). Says nothing about what they are: each is learned on sight. */
  | { type: 'encounterSpawned'; actor: EntityId; feature: EntityId; encounter: string; count: number; floor: FloorId; pos: Pos }
  /** Using `feature` woke dormant monsters (ETH-306). Says nothing of how many or what: some may be unseen. */
  | { type: 'encounterWoke'; actor: EntityId; feature: EntityId; encounter: string; floor: FloorId; pos: Pos }
  /** A party member first saw a piece of scenery (ETH-306), of feature def `def`. It teaches the Codex and stays out of the log. */
  | { type: 'scenerySighted'; actor: EntityId; feature: EntityId; def: string; floor: FloorId; pos: Pos }
  /** A party member first saw the curtain `feature` (ETH-305), of feature def `def`. */
  | { type: 'curtainSighted'; actor: EntityId; feature: EntityId; def: string; floor: FloorId; pos: Pos }
  /** The encounter entity `feature` has no uses left. */
  | { type: 'encounterSpent'; feature: EntityId; encounter: string; floor: FloorId; pos: Pos };

/**
 * Use the encounter in reach (ETH-116): the one at `pos`, else the one underfoot or next to you.
 * `choice` picks one of its choices; left out, the default.
 */
export interface InteractRequest {
  id: 'interact';
  choice?: string;
  pos?: Pos;
  /** Identifies a moving provider whose tile could otherwise be taken by another keeper. */
  keeper?: EntityId;
}

interface OutcomeCtx {
  readonly playerChoice: boolean;
  readonly state: RunState;
  readonly actor: ActorEntity;
  readonly emit: Emit;
  readonly entity: EncounterEntity;
  readonly def: EncounterDef;
  /** This use's own RNG, made on the first draw. */
  rng(): Rng;
}

type OutcomeHandlers = { [K in EncounterOutcomeKind]: (ctx: OutcomeCtx, outcome: Extract<EncounterOutcome, { kind: K }>) => void };

/** What every event about this use says of where it happened. */
function place(ctx: OutcomeCtx): { actor: EntityId; feature: EntityId; encounter: string; floor: FloorId; pos: Pos } {
  const { actor, entity, def } = ctx;
  return { actor: actor.id, feature: entity.id, encounter: def.id, floor: entity.floor, pos: { x: entity.pos.x, y: entity.pos.y } };
}

/** The user, or every living party member on the floor, in party order. */
function targets({ state, actor }: OutcomeCtx, target: 'user' | 'party'): EntityId[] {
  if (target === 'user') return [actor.id];
  return state.party.filter((id) => {
    const member = state.entities[id];
    return member?.actor !== undefined && member.actor.hp > 0 && member.floor === actor.floor;
  });
}

/** The first free floor tile next to the encounter, straight neighbors first; its own tile if there is none. */
function besideTile({ state, entity }: OutcomeCtx): Pos {
  const terrain = Grid.wrap(getFloor(state, entity.floor).terrain);
  const around = [...DIRS_8].sort((a, b) => Math.abs(a.x) + Math.abs(a.y) - Math.abs(b.x) - Math.abs(b.y));
  for (const d of around) {
    const p = { x: entity.pos.x + d.x, y: entity.pos.y + d.y };
    if (!terrain.inBounds(p.x, p.y) || !isFirmGround(terrain.get(p.x, p.y))) continue;
    if (featureAt(state, entity.floor, p) === undefined && actorAt(state, entity.floor, p) === undefined) return p;
  }
  return entity.pos;
}

/** Puts a granted `item` in the user's pack, after the Wits roll a floor pickup gets (ETH-385). Announce the grant first. */
function stow({ state, actor, emit }: OutcomeCtx, item: ItemInstance): void {
  tryIdentifyOnPickup(state, actor, item, emit);
  addToInventory(actor, item);
}

/** Gives `qty` of item `id`: into the user's pack, or onto the ground at or beside the encounter. */
function grant(ctx: OutcomeCtx, id: string, qty: number, to: 'pack' | 'floor' | 'beside'): void {
  const { state, actor, emit, entity } = ctx;
  const item: ItemInstance = newItem(id, qty);
  // Gear, potions and scrolls start unidentified, like any other loot (ETH-142, ETH-147).
  if (isGearDef(item.def) || needsTypeId(ITEMS.get(item.def))) item.identified = false;
  const known = isInstanceTypeKnown(state, item);
  const name = itemName(state, item, actor);
  if (to !== 'pack') {
    const tile = to === 'beside' ? besideTile(ctx) : entity.pos;
    placeItem(state, entity.floor, tile, item);
    rememberTile(state, entity.floor, tile);
  }
  emit({ type: 'encounterGranted', ...place(ctx), item: id, name, ...(known ? {} : { identified: false as const }), qty });
  if (to === 'pack') stow(ctx, item);
}

const HANDLERS: OutcomeHandlers = {
  effects(ctx, outcome) {
    const { state, emit, def } = ctx;
    for (const self of targets(ctx, outcome.target)) {
      runEffects({ state, emit, self, source: outcome.source ?? def.id, potency: 1, origin: { kind: 'direct', actor: null } }, outcome.effects);
    }
  },
  item(ctx, outcome) {
    grant(ctx, outcome.item, outcome.qty ?? 1, outcome.to ?? 'pack');
  },
  find(ctx, outcome) {
    const table = lootTable(getFloor(ctx.state, ctx.entity.floor).depth).filter((d) => d.category === outcome.category);
    if (table.length === 0) return;
    const rng = ctx.rng();
    for (let i = 0; i < outcome.count; i++) grant(ctx, pickLootDef(table, rng).id, 1, outcome.to);
  },
  gold(ctx, outcome) {
    const amount = gildedYokeGoldAmount(ctx.state, outcome.amount);
    ctx.state.domains.items.gold += amount;
    ctx.emit({ type: 'encounterGranted', ...place(ctx), gold: amount, qty: amount });
  },
  // The item was rolled with the floor (ETH-304). It is reported as the user sees it, so masked.
  loot(ctx) {
    const { state, actor, emit, entity } = ctx;
    const item = storedLoot(entity.feature);
    if (item === undefined) return;
    delete entity.feature.data?.loot;
    const known = isInstanceTypeKnown(state, item);
    const name = itemName(state, item, actor);
    emit({ type: 'encounterGranted', ...place(ctx), item: item.def, name, ...(known ? {} : { identified: false as const }), qty: item.qty });
    stow(ctx, item);
  },
  // The tracker folds the event into the run's at-risk Fragments (ETH-300).
  fragments(ctx, outcome) {
    const { def, entity } = ctx;
    ctx.emit({ type: 'fragmentsAwarded', amount: outcome.amount, source: def.id, name: def.name, floor: entity.floor, pos: { x: entity.pos.x, y: entity.pos.y } });
  },
  spawn(ctx, outcome) {
    const { state, entity, def, emit } = ctx;
    const danger = floorDanger(state, getFloor(state, entity.floor).depth);
    const { retinue, prize, lootTier } = outcome;
    // A leader and its retinue share a group, so they are alerted and give chase together.
    const options = retinue === undefined ? undefined : { groupId: nextGroupId(state, entity.floor) };
    const barred = (tile: Pos) => isSheltered(state, entity.floor, tile) || (retinue !== undefined && featureAt(state, entity.floor, tile) !== undefined);
    let count = 0;
    const call = (monster: string, wanted: number, above: number, tier?: number): void => {
      const scaled = outcome.scaled === true ? scaledToDanger(MONSTERS.get(monster), danger + above) : undefined;
      const overlay = tier === undefined ? scaled : { ...scaled, lootTier: tier };
      for (let i = 0; i < wanted; i++) {
        const pos = arrivalTile(state, entity.floor, entity.pos, barred);
        if (pos === null) return;
        const spawned = spawnMonster(state, monster, entity.floor, pos, overlay, options);
        if (prize !== undefined && monster === outcome.monster && spawned.monster !== undefined) spawned.monster.prize = { source: def.id, ...prize };
        count++;
      }
    };
    call(outcome.monster, outcome.count ?? 1, outcome.above ?? 0, lootTier);
    if (retinue !== undefined) call(retinue.monster, retinue.count, 0);
    if (count > 0) emit({ type: 'encounterSpawned', ...place(ctx), count });
  },
  bellWard(ctx, outcome) {
    ringBellWard(ctx.state, targets(ctx, 'party'), outcome.percent, ctx.emit);
  },
  // The bounty was chosen with the floor and is secret until now (ETH-030).
  bounty({ state, actor, emit, entity, def }) {
    const id = entity.feature.data?.bounty;
    if (typeof id !== 'string') return;
    delete entity.feature.data?.bounty;
    takeFoundBounty(state, id, actor.id, def.id, emit);
  },
  cursedModifier({ state, actor, emit, entity }, outcome) {
    applyCursedModifier(state, actor, entity, outcome.curse, emit);
  },
  wake(ctx) {
    if (wakeDormantMonsters(ctx.state, ctx.entity.floor, ctx.actor.pos) > 0) ctx.emit({ type: 'encounterWoke', ...place(ctx) });
  },
  mapNextFloor({ state, actor, entity, emit }) {
    mapNextFloor(state, entity.floor, actor.id, emit);
  },
  temper(ctx, outcome) {
    const { state, emit } = ctx;
    const { depth } = getFloor(state, ctx.entity.floor);
    for (const id of targets(ctx, 'party')) {
      const member = state.entities[id] as ActorEntity;
      const raised = temperMember(state, member, outcome.what, emit, ctx.playerChoice);
      if (raised !== null) {
        emit({ type: 'tempered', ...place(ctx), actor: id, ...raised });
        continue;
      }
      const gold = outcome.salvagePerDepth * depth;
      state.domains.items.gold += gold;
      emit({ type: 'temperSalvaged', ...place(ctx), actor: id, gold });
    }
  },
  table(ctx, outcome) {
    apply(ctx, pickEntry(tableEntries(outcome), ctx.rng()).outcome);
  },
  all(ctx, outcome) {
    for (const part of outcome.outcomes) apply(ctx, part);
  },
};

function apply(ctx: OutcomeCtx, outcome: EncounterOutcome): void {
  const handler = HANDLERS[outcome.kind] as (c: OutcomeCtx, o: EncounterOutcome) => void;
  handler(ctx, outcome);
}

const isTile = (value: unknown): value is Pos =>
  typeof value === 'object' && value !== null && Number.isSafeInteger((value as Pos).x) && Number.isSafeInteger((value as Pos).y);

export const INTERACT_ACTION: ActionDef<InteractRequest> = {
  id: 'interact',
  name: 'Use something nearby',
  description:
    'Use what you are standing on or beside: drink from a fountain, or whatever else the dungeon offers. Some things ' +
    'work only a few times, and some offer a choice. With nothing to use, an adventurer you control opens a gate beside them.',
  tags: [],
  cost: 100,
  parse: (raw) => {
    const { choice, pos, keeper } = raw;
    if (keeper !== undefined && (typeof keeper !== 'number' || !Number.isSafeInteger(keeper) || keeper < 1)) return 'The keeper must be an actor id';
    if (choice !== undefined && typeof choice !== 'string') return 'The choice must be a name';
    if (pos !== undefined && !isTile(pos)) return 'The place must be a tile';
    if (keeper !== undefined && pos === undefined) return 'The greeting needs the keeper’s tile';
    return {
      id: 'interact',
      ...(choice === undefined ? {} : { choice }),
      ...(pos === undefined ? {} : { pos: { x: pos.x, y: pos.y } }),
      ...(keeper === undefined ? {} : { keeper }),
    };
  },
  validate: ({ state, actor }, { choice, pos, keeper }) => {
    const gate = keeper === undefined ? gateForInteract(state, actor, choice, pos) : undefined;
    if (gate !== undefined) return OPEN_GATE_ACTION.validate({ state, actor }, gate);
    const entity = encounterTarget(state, actor, pos, keeper);
    if (entity === undefined) return 'There is nothing here to use';
    const def = ENCOUNTERS.get(entity.feature.encounter);
    if (!hasUses(entity.feature)) return `The ${def.name.toLowerCase()} ${def.spent?.reason ?? 'is used up'}`;
    const picked = pickChoice(state, actor, def, choice);
    return typeof picked === 'string' ? picked : null;
  },
  execute: ({ state, actor, emit }, request) => {
    const gate = request.keeper === undefined ? gateForInteract(state, actor, request.choice, request.pos) : undefined;
    if (gate !== undefined) {
      OPEN_GATE_ACTION.execute({ state, actor, emit }, gate);
      return;
    }
    const entity = encounterTarget(state, actor, request.pos, request.keeper);
    if (entity === undefined || !hasUses(entity.feature)) return;
    const def = ENCOUNTERS.get(entity.feature.encounter);
    const choice = pickChoice(state, actor, def, request.choice);
    if (typeof choice === 'string') return;
    const part = entity.feature;
    // Read before the use changes anything: why the AI took this side of a tempering (ETH-312).
    const tempering = actor.ai?.possessed === true ? null : temperChoice(state, actor, def);
    const why = tempering?.id === choice.id ? tempering.why : undefined;
    const used = part.used;
    let rng: Rng | undefined;
    const playerChoice = actor.ai?.possessed === true || promptAnswer(state, promptId('reward', actor.floor)) === choice.id;
    const ctx: OutcomeCtx = { state, actor, emit, entity, def, playerChoice, rng: () => (rng ??= encounterUseRng(state, entity.floor, entity.pos, used)) };
    if (part.usesLeft !== null) part.usesLeft--;
    part.used++;
    const grove = getFloor(state, entity.floor).section?.grove;
    if (entity.groveKeeper !== undefined && grove !== undefined) grove.claimAt = { ...entity.pos };
    state.domains.items.gold -= choice.cost?.gold ?? 0;

    // A table as the whole outcome is settled first, so the use event can say what came up.
    let outcome: EncounterOutcome | undefined = choice.outcome;
    let entry: EncounterTableEntry | undefined;
    if (outcome.kind === 'table') {
      const entries = tableEntries(outcome);
      if (outcome.rollAt === 'placement') {
        const id = part.rolled.shift();
        entry = entries.find((e) => e.id === id);
      } else {
        entry = pickEntry(entries, ctx.rng());
      }
      outcome = entry?.outcome;
    }
    const left = part.usesLeft;
    if (entry !== undefined && actor.actor.faction === 'party' && isDraughtOutcome(def, entry.id)) {
      state.domains.floors.observedFountains[entity.id] = entry.id;
    }
    emit({ type: 'encounterUsed', ...place(ctx), choice: choice.id, ...(entry === undefined ? {} : { outcomeId: entry.id }), left, ...(why === undefined ? {} : { why }) });
    if (outcome !== undefined) apply(ctx, outcome);
    if (left === 0) emit({ type: 'encounterSpent', feature: entity.id, encounter: def.id, floor: entity.floor, pos: { x: entity.pos.x, y: entity.pos.y } });
  },
};
