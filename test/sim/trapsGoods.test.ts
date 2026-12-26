/**
 * Traps (ETH-046) beside contract goods (ETH-027): a bearer a trap kills drops them, a fetcher gets past a known trap,
 * and a snare doesn't hold up the turn for home. Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import { defineContract, ITEM_WARDLAMP } from '../../src/content';
import { checkInvariants, createRun, floorItems, getEntity, getFloor, getMemory, inventoryOf, moveEntity, removeEntity, step } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { reapDead } from '../../src/sim/combat/death';
import { springTrapAt } from '../../src/sim/traps/spring';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { armed, DART, hide, know, of, SNARE } from './trapsSetup';

withoutClassAbilities();

const LAMP = ITEM_WARDLAMP.id;
const ONE = defineContract({
  id: 'contract.test_trap_fetch',
  name: 'One lamp home',
  description: 'Test.',
  tags: ['contract'],
  objective: { kind: 'gather', item: LAMP, count: 1, from: 1, to: 1 },
  reward: { renown: 10 },
}).id;

const HALL = ['##################################', '#<@............................>.#', '##################################'];
const NAMES = ['Brannoc', 'Mira', 'Oren'];

const at = (state: RunState, i: number) => getEntity(state, state.party[i] as EntityId) as AiActor;
const lampsOf = (a: AiActor) => inventoryOf(a).reduce((n, i) => (i.def === LAMP ? n + i.qty : n), 0);

/** The first member carries the lamp at (`x`, 1); the others stand by the stairs up. Nothing has been stepped. */
function setup(size = 2, x = 24): { state: RunState; bearer: AiActor; survivors: AiActor[] } {
  const party = NAMES.slice(0, size).map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
  const state = createRun({ party, depth: 1, floorTexts: [HALL], forks: {}, monsters: false, traps: true, contracts: [ONE] }, 1);
  const bearer = at(state, 0);
  const lamp = floorItems(state, 'd1').find((e) => e.item.def === LAMP);
  if (lamp === undefined) throw new Error('no lamp');
  removeEntity(state, lamp.id);
  bearer.inventory = { items: [...(bearer.inventory?.items ?? []), { def: LAMP, qty: 1 }] };
  Reflect.deleteProperty(state.domains.items.known, 'd1');
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  state.party.forEach((id, i) => moveEntity(state, id, 'd1', { x: i === 0 ? x : 2 + i, y: 1 }));
  return { state, bearer, survivors: state.party.slice(1).map((_, i) => at(state, i + 1)) };
}

/** Plays to the end of the run, checking invariants, and noting each step every member takes along the hall. */
function playOut(state: RunState, cap = 300): { events: SimEvent[]; walks: Map<EntityId, number[]> } {
  const events: SimEvent[] = [];
  const walks = new Map<EntityId, number[]>(state.party.map((id) => [id, []]));
  for (let i = 0; i < cap && state.domains.run.end === null; i++) {
    events.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
    for (const [id, walk] of walks) {
      const x = state.entities[id]?.pos.x;
      if (x !== undefined && walk.at(-1) !== x) walk.push(x);
    }
  }
  return { events, walks };
}

/** How often a walk turned about. */
const turns = (walk: readonly number[]): number => {
  const ways = walk.slice(1).map((x, i) => Math.sign(x - (walk[i] as number)));
  return ways.slice(1).filter((way, i) => way !== ways[i]).length;
};

describe('a bearer a trap kills', () => {
  it.each([DART, 'trap.firepot'])('%s drops the goods, and a survivor fetches them', (def) => {
    const { state, bearer, survivors } = setup();
    const events: SimEvent[] = [...step(state, [])];
    expect(state.domains.run.leaving?.done).toBe(true);
    bearer.actor.hp = 1;
    hide(state, bearer.pos.x, 1, def);
    springTrapAt(state, 'd1', bearer.pos, bearer, (e) => void events.push({ ...e, turn: state.turn }));
    if (def === DART) reapDead(state, 'd1', (e) => void events.push({ ...e, turn: state.turn }));
    const rest = playOut(state);
    events.push(...rest.events);
    expect(of(events, 'contractGoodsDropped')).toHaveLength(1);
    expect(of(events, 'trapSprung')).toMatchObject([{ actor: bearer.id, trap: def }]);
    expect(of(events, 'fell')).toMatchObject([{ actor: bearer.id }]);
    expect(lampsOf(survivors[0] as AiActor)).toBe(1);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });
});

describe('goods on or behind a known trap', () => {
  it.each([
    ['on it, alone', 2, null],
    ['behind it, alone', 2, 14],
    ['on it, with a third by the stairs', 3, null],
    ['behind it, with a third by the stairs', 3, 14],
  ])('%s: fetched without stalling or pacing', (_, size, behind) => {
    const { state, bearer, survivors } = setup(size);
    const events: SimEvent[] = [...step(state, [])];
    bearer.actor.hp = 0;
    reapDead(state, 'd1', (e) => void events.push({ ...e, turn: state.turn }));
    // The bearer walked a step before it fell: "on it" is the tile the lamp lies on.
    const trapX = behind ?? bearer.pos.x;
    know(state, trapX, 1);
    const rest = playOut(state);
    expect(armed(state, trapX, 1)).toBe(false);
    expect(of(rest.events, 'stuck')).toEqual([]);
    expect(of(rest.events, 'trapSprung').filter((e) => e.disarming !== true)).toEqual([]);
    expect(survivors.reduce((n, s) => n + lampsOf(s), 0)).toBe(1);
    expect(state.domains.run.end?.outcome).toBe('victory');
    // Out to the lamp and home again is one turn about. In a one-wide hall, letting the disarmer by is two more.
    for (const s of survivors) expect(turns(rest.walks.get(s.id) as number[])).toBeLessThanOrEqual(size === 2 ? 1 : 3);
  });
});

describe('contracts done while a member is snared', () => {
  it('turns the party for home at once, with the contracts marked done', () => {
    const { state, survivors } = setup(2, 6);
    const held = survivors[0] as AiActor;
    // Apart, they lose what standing together adds to their HP.
    for (const id of state.party) (getEntity(state, id) as AiActor).actor.hp -= 4;
    hide(state, held.pos.x, 1, SNARE);
    springTrapAt(state, 'd1', held.pos, held, () => undefined);
    step(state, []);
    step(state, []);
    expect(state.domains.run.leaving).toMatchObject({ reason: 'rule', done: true });
    const { events } = playOut(state);
    expect(of(events, 'stuck')).toEqual([]);
    expect(state.domains.run.end?.outcome).toBe('victory');
  });
});
