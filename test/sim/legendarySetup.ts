/** Hand-built fights for the legendary effects (ETH-351, ETH-461). */
import { ARTIFACTS } from '../../src/content';
import { createRun, getEntity, getFloor, getMemory, makeArtifact, runEffect, spawnMonster, statValue } from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { describe as describeEvent } from '../../src/ui/shell/text';

export const ROWS = ['###########', '#@........#', '#.........#', '#.........#', '#.........#', '###########'];
export const BIG_HP = 500;

export interface Setup {
  state: RunState;
  bram: ActorEntity;
  mira: ActorEntity;
  events: SimEventBody[];
  emit: (e: SimEventBody) => void;
}

export function setup(opts: { legendaries?: boolean; bram?: string[]; mira?: string[]; range?: string } = {}): Setup {
  const state = createRun(
    {
      party: [
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human', ...(opts.bram === undefined ? {} : { abilities: opts.bram }), ...(opts.range === undefined ? {} : { tactics: { range: opts.range } }) },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', ...(opts.mira === undefined ? {} : { abilities: opts.mira }) },
      ],
      floorText: ROWS,
      depth: 1,
      monsters: false,
      ...(opts.legendaries === false ? {} : { legendaries: true as const }),
    },
    4,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const [bram, mira] = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity) as [ActorEntity, ActorEntity];
  bram.pos = { x: 3, y: 2 };
  mira.pos = { x: 2, y: 2 };
  for (const hero of [bram, mira]) {
    Reflect.deleteProperty(hero, 'inventory');
    hero.actor.hp = statValue(state, hero, 'hp');
  }
  const events: SimEventBody[] = [];
  return { state, bram, mira, events, emit: (e) => events.push(e) };
}

/** An identified copy of artifact `id`. */
export function art(id: string): ItemInstance {
  const item = makeArtifact(ARTIFACTS.get(id));
  delete item.identified;
  return item;
}

export function wear(entity: ActorEntity, slot: 'mainHand' | 'offHand' | 'body' | 'head' | 'ring1' | 'neck', item: ItemInstance): ItemInstance {
  const inventory = (entity.inventory ??= { items: [] });
  (inventory.equipped ??= {})[slot] = item;
  return item;
}

export function rat(state: RunState, x: number, y: number, hp = 30): ActorEntity {
  const monster = spawnMonster(state, 'monster.gloam_rat', 'd1', { x, y }) as ActorEntity;
  monster.actor.hp = hp;
  return monster;
}

export const of = <T extends SimEventBody['type']>(events: SimEventBody[], type: T) => events.filter((e): e is Extract<SimEventBody, { type: T }> => e.type === type);
export const statuses = (e: ActorEntity) => (e.stats?.statuses ?? []).map((s) => s.status);
export const hurt = (s: Setup, victim: ActorEntity, amount = 9999) => runEffect({ state: s.state, emit: s.emit, self: victim.id, source: 'test', potency: 1 }, { kind: 'damage', amount });
export const half = (s: Setup, e: ActorEntity) => Math.floor(statValue(s.state, e, 'hp') / 2);
export const text = (s: Setup, e: SimEventBody) => describeEvent({ ...e, turn: 0 } as SimEvent, (id) => s.state.entities[id]?.adventurer?.name ?? 'someone').text;
