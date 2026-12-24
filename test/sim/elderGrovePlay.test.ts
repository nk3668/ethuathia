/** A party in the Elder Grove (ETH-305): who goes in, what the keepers give and when, and that nothing gets in after them. */
import { describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, ENCOUNTERS, ITEMS, SECTION_ELDER_GROVE } from '../../src/content';
import {
  spawnMonster,
  removeEntity,
  arrivalTile,
  checkInvariants,
  createRun,
  deserialize,
  floorIdAt,
  getEntity,
  isSheltered,
  joinSection,
  moveEntity,
  perceiveParty,
  respawnFloor,
  runOver,
  serialize,
  stateHash,
  step,
  surgeFloor,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, AiActor, Entity, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { DIRS_8 } from '../../src/core';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

// Only the grove, so a floor's section is the grove whatever other types the game has.
const all = BONUS_SECTIONS.all.bind(BONUS_SECTIONS);
vi.spyOn(BONUS_SECTIONS, 'all').mockImplementation(() => all().filter((def) => def.id === SECTION_ELDER_GROVE.id));

const D1 = floorIdAt(1);
const member = (state: RunState, i: number): AiActor => getEntity(state, state.party[i] as EntityId) as AiActor;
const party = (state: RunState): ActorEntity[] => state.party.map((id) => getEntity(state, id) as ActorEntity);
const floorOf = (state: RunState) => state.floors[D1] as RunState['floors'][string];
const sectionOf = (state: RunState) => floorOf(state).section as NonNullable<RunState['floors'][string]['section']>;
const wording = (events: readonly SimEvent[]) => events.map((e) => describeEvent(e, () => 'Brannoc').text).join('\n');
/** Done once the keepers, not some fountain on the floor, have given what they had. */
const greeted = (next: readonly SimEvent[]) => ofType(next, 'encounterSpent').some((e) => e.encounter === 'encounter.grove_keepers');
const stageOf = (state: RunState) => state.domains.floors.sectionVisits?.[D1];
const ofType = <T extends SimEvent['type']>(events: readonly SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const keepersOf = (state: RunState): Entity | undefined => floorOf(state).entities.map((id) => getEntity(state, id)).find((e) => e.feature?.kind === 'encounter' && e.feature.encounter === 'encounter.grove_keepers');
const groundItems = (state: RunState) => floorOf(state).entities.map((id) => getEntity(state, id)).filter((e) => e.item !== undefined);

interface Options {
  stance?: string;
  monsters?: boolean;
  chart?: boolean;
  seed?: number;
}

/** A run stopped at the start, the party remembering the whole first floor, its gate included. */
function setup({ stance = 'tactic.steady', monsters = false, chart = true, seed: first = 1 }: Options = {}): RunState {
  const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' });
  const config: RunConfig = { ...base, depth: 2, monsters, contracts: [], tactics: { ...base.tactics, stance }, ...(chart ? { openSections: [SECTION_ELDER_GROVE.id] } : {}) };
  let seed = first;
  let state = createRun(config, seed);
  while (state.floors[D1]?.section === undefined) state = createRun(config, ++seed);
  const lead = member(state, 0);
  const home = { ...lead.pos };
  moveEntity(state, lead.id, D1, sectionOf(state).approach);
  perceiveParty(state);
  moveEntity(state, lead.id, D1, home);
  const { terrain } = floorOf(state);
  const { width, height, cells } = terrain;
  const memory = state.memory[D1] as RunState['memory'][string];
  cells.forEach((cell, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    const open = DIRS_8.concat({ x: 0, y: 0 }).some((d) => x + d.x >= 0 && y + d.y >= 0 && x + d.x < width && y + d.y < height && cells[(y + d.y) * width + x + d.x] !== Terrain.Wall);
    if (open) memory.terrain.cells[i] = cell + 1;
  });
  for (const id of floorOf(state).entities) {
    const e = getEntity(state, id);
    if (e.feature !== undefined) memory.features[e.pos.y * width + e.pos.x] = { def: e.def, feature: structuredClone(e.feature) };
  }
  return state;
}

function until(state: RunState, done: (events: readonly SimEvent[]) => boolean, limit = 3000): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit; i++) {
    const next = step(state, []);
    events.push(...next);
    expect(checkInvariants(state)).toEqual([]);
    if (done(next)) return events;
  }
  throw new Error(`not reached in ${limit} steps (turn ${state.turn}, stage ${stageOf(state)})`);
}

/** Runs until the party leaves floor 1. */
const finish = (state: RunState) => until(state, (next) => runOver(state) || ofType(next, 'floorEntered').length > 0);

function hurt(state: RunState, share: number): void {
  for (const m of party(state)) m.actor.hp = Math.max(1, Math.floor(snapshotMax(state, m) * share));
}
const maxHp = new WeakMap<ActorEntity, number>();
function snapshotMax(_state: RunState, m: ActorEntity): number {
  if (!maxHp.has(m)) maxHp.set(m, m.actor.hp);
  return maxHp.get(m) as number;
}

describe('the keepers', () => {
  it('heal everyone on the floor to full, leave two draughts and two foods beside them and pay 5 Fragments, once', () => {
    const state = setup();
    const full = party(state).map((m) => m.actor.hp);
    joinSection(state, D1);
    const before = new Set(groundItems(state).map((e) => e.id));
    hurt(state, 0.3);
    const events = until(state, greeted);
    // Healing from the keepers, and only from them, fills everyone.
    expect(party(state).map((m) => m.actor.hp)).toEqual(full);
    expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.grove_keepers')).toHaveLength(1);
    expect(ofType(events, 'fragmentsAwarded').map((e) => [e.amount, e.source])).toEqual([[5, 'encounter.grove_keepers']]);
    const given = ofType(events, 'encounterGranted').filter((e) => e.encounter === 'encounter.grove_keepers');
    const draughts = given.filter((e) => e.item === 'item.mending_draught');
    expect(draughts.map((e) => e.qty)).toEqual([2]);
    expect(draughts[0]?.identified).toBe(false);
    const food = given.filter((e) => e.item !== 'item.mending_draught');
    expect(food).toHaveLength(2);
    for (const e of food) {
      expect(ITEMS.get(e.item as string).category).toBe('food');
      expect(ITEMS.get(e.item as string).loot?.minDepth ?? 1).toBeLessThanOrEqual(floorOf(state).depth);
    }
    const keepers = keepersOf(state) as Entity;
    expect(keepers.feature).toMatchObject({ usesLeft: 0 });
    // On the ground next to the keepers, not under them, and known to the party.
    const lines = wording(events);
    expect(lines).toMatch(/The keepers leave /);
    expect(lines).not.toMatch(/Mending draught/);
    const left = groundItems(state).filter((e) => !before.has(e.id));
    expect(left.length).toBeGreaterThan(0);
    for (const item of left) expect(Math.max(Math.abs(item.pos.x - keepers.pos.x), Math.abs(item.pos.y - keepers.pos.y))).toBeLessThanOrEqual(1);
  });

  const isLoot = (e: Entity) => e.item?.def === 'item.mending_draught' || ITEMS.get(e.item?.def as string).category === 'food';
  /** What the keepers left that is still lying beside them. */
  const unclaimed = (state: RunState, before: ReadonlySet<EntityId>) => groundItems(state).filter((e) => !before.has(e.id) && isLoot(e));

  it('has what the keepers leave picked up before the party goes, whether or not it explores on', () => {
    for (const stance of ['tactic.steady', 'tactic.cautious', 'tactic.reckless']) {
      for (const seed of [1, 9, 17]) {
        const state = setup({ stance, seed });
        hurt(state, 0.5);
        joinSection(state, D1);
        const before = new Set(groundItems(state).map((e) => e.id));
        const events = finish(state);
        expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.grove_keepers'), stance).toHaveLength(1);
        expect(unclaimed(state, before), `${stance} seed ${seed}`).toEqual([]);
        const left = events.findIndex((e) => e.type === 'sectionLeft');
        if (stance !== 'tactic.steady') expect(left, stance).toBeGreaterThan(events.map((e) => e.type).lastIndexOf('pickedUp', left));
      }
    }
  });

  it('lets an enemy that turns up come before the picking up, under Reckless', () => {
    const state = setup({ stance: 'tactic.reckless' });
    joinSection(state, D1);
    const before = new Set(groundItems(state).map((e) => e.id));
    until(state, greeted);
    expect(unclaimed(state, before).length).toBeGreaterThan(0);
    // No monster can come in, so take the curtain down for this and put one among the party.
    const curtain = floorOf(state).entities.map((id) => getEntity(state, id)).find((e) => e.feature?.kind === 'curtain') as Entity;
    removeEntity(state, curtain.id);
    const keepers = keepersOf(state) as Entity;
    const tile = arrivalTile(state, D1, { x: keepers.pos.x + 3, y: keepers.pos.y }) as { x: number; y: number };
    const foe = spawnMonster(state, 'monster.gloam_rat', D1, tile);
    const events = until(state, () => state.entities[foe.id]?.actor === undefined || (state.entities[foe.id]?.actor?.hp ?? 0) <= 0);
    expect(events.filter((e) => e.type === 'sectionLeft')).toEqual([]);
    finish(state);
    expect(unclaimed(state, before)).toEqual([]);
  });

  it('still heals a party with full packs, and leaves what it can’t carry without waiting on it', () => {
    for (const stance of ['tactic.steady', 'tactic.reckless']) {
      const state = setup({ stance });
      for (const m of party(state)) {
        const pack = (m as unknown as { inventory: { items: { def: string; qty: number }[] } }).inventory.items;
        // A relic is never put down to make room, so nothing more can be taken.
        for (let i = 0; i < 60; i++) pack.push({ def: 'item.ember_reliquary', qty: 1 });
      }
      joinSection(state, D1);
      const before = new Set(groundItems(state).map((e) => e.id));
      const events = [...until(state, greeted), ...finish(state)];
      expect(ofType(events, 'encounterGranted').filter((e) => e.encounter === 'encounter.grove_keepers'), stance).toHaveLength(3);
      // Their own draughts and food, still where they were put.
      const keepers = keepersOf(state) as Entity;
      const left = unclaimed(state, before).filter((e) => Math.max(Math.abs(e.pos.x - keepers.pos.x), Math.abs(e.pos.y - keepers.pos.y)) <= 1);
      expect(left.length, stance).toBeGreaterThan(0);
      expect(ofType(events, 'sectionGivenUp'), stance).toEqual([]);
    }
  });

  it('are spoken of as more than one', () => {
    const sighted = { type: 'encounterSighted', turn: 1, actor: 1, feature: 2, encounter: 'encounter.grove_keepers', floor: D1, pos: { x: 1, y: 1 } } as SimEvent;
    expect(wording([sighted])).toBe('Brannoc sees the grove keepers.');
  });

  it('grants nothing the second time, on a return visit', () => {
    const state = setup();
    until(state, greeted);
    const later = finish(state);
    const lead = member(state, 0);
    step(state, [{ type: 'possess', actor: lead.id }]);
    const keepers = keepersOf(state) as Entity;
    moveEntity(state, lead.id, D1, { x: keepers.pos.x - 1, y: keepers.pos.y });
    const again = step(state, [{ type: 'playerAction', actor: lead.id, action: { id: 'interact' } }]);
    expect(ofType([...later, ...again], 'fragmentsAwarded')).toEqual([]);
    expect(ofType(again, 'encounterUsed').filter((e) => e.encounter === 'encounter.grove_keepers')).toEqual([]);
    expect(ENCOUNTERS.get('encounter.grove_keepers').uses).toBe(1);
  });

  it('play out the same from a save taken inside', () => {
    const state = setup({ monsters: true });
    until(state, () => stageOf(state) === 'inside' && state.party.some((id) => isSheltered(state, D1, getEntity(state, id).pos)));
    const copy = deserialize(serialize(state));
    for (let i = 0; i < 300 && !runOver(state); i++) {
      step(state, []);
      step(copy, []);
      expect(stateHash(copy)).toBe(stateHash(state));
    }
  });
});

describe('who goes in', () => {
  const visits = (state: RunState) => ofType(finish(state), 'encounterUsed').filter((e) => e.encounter === 'encounter.grove_keepers').length;

  it('sends Steady and Reckless in healthy or hurt', () => {
    for (const stance of ['tactic.steady', 'tactic.reckless']) {
      expect(visits(setup({ stance })), stance).toBe(1);
    }
  });

  it('sends Cautious in only while someone’s party HP is below 70%', () => {
    for (const [share, expected] of [[0.7, 0], [0.69, 1]] as const) {
      const state = setup({ stance: 'tactic.cautious' });
      const [first] = party(state) as [ActorEntity];
      // The nearest whole HP at or above the line, and the nearest below it.
      first.actor.hp = expected === 0 ? Math.ceil(snapshotMax(state, first) * share) : Math.ceil(snapshotMax(state, first) * 0.7) - 1;
      expect(visits(state), `${first.actor.hp} of ${snapshotMax(state, first)}`).toBe(expected);
    }
  });

  it('keeps Delve out', () => {
    const state = setup({ stance: 'tactic.delve' });
    hurt(state, 0.3);
    expect(visits(state)).toBe(0);
  });

  it('leaves the gate shut without the chart, and says where the chart is sold', () => {
    const state = setup({ chart: false });
    const events = finish(state);
    expect(sectionOf(state).stored).toBeDefined();
    expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.grove_keepers')).toEqual([]);
    expect(wording(events)).toMatch(/Rootpaths, sold by the Cartographer/);
    expect(wording(events)).not.toMatch(/keepers|clearing/);
  });
});

describe('the joined grove', () => {
  const sheltered = (state: RunState) =>
    floorOf(state)
      .entities.map((id) => getEntity(state, id))
      .filter((e) => e.monster !== undefined && isSheltered(state, D1, e.pos));

  it('holds its predators outside the clearing, and keeps surge and respawn waves out of it', () => {
    let waves = 0;
    for (let seed = 1; seed < 60 && waves < 12; seed += 7) {
      const state = setup({ seed, monsters: true });
      joinSection(state, D1);
      expect(sheltered(state)).toEqual([]);
      const stairs = { x: sectionOf(state).entrance.x, y: sectionOf(state).entrance.y };
      waves += respawnFloor(state, D1, stairs, 1, { min: 20, max: 20, stairsDistance: 2 }) > 0 ? 1 : 0;
      waves += surgeFloor(state, D1, stairs, 2, { min: 30, max: 30, stairsDistance: 2 }) > 0 ? 1 : 0;
      expect(sheltered(state)).toEqual([]);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(waves).toBeGreaterThan(0);
  });

  it('never lets a monster in through a fight, over several seeds', () => {
    let entered = 0;
    for (let seed = 1; seed <= 41; seed += 8) {
      const state = setup({ seed, monsters: true });
      for (let i = 0; i < 2500 && !runOver(state) && stageOf(state) !== 'done'; i++) {
        entered += ofType(step(state, []), 'encounterUsed').filter((e) => e.encounter === 'encounter.grove_keepers').length;
        expect(sheltered(state)).toEqual([]);
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(entered).toBeGreaterThan(0);
  });

  it('announces the curtain once, when it is first seen', () => {
    const state = setup();
    const events = [...until(state, greeted), ...finish(state)];
    expect(ofType(events, 'curtainSighted')).toHaveLength(1);
  });

  it('lets an idle party walk in and back out', () => {
    const state = setup();
    finish(state);
    for (const m of party(state)) expect(isSheltered(state, D1, m.pos) && m.floor === D1).toBe(false);
    expect(stageOf(state)).toBe('done');
  });
});
