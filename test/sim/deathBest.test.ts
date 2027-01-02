/**
 * The best item a fallen adventurer wore (ETH-068): `track.deaths` reads it off the body, by
 * `unitValue`, starting kit aside. Fixed seed, hand-built room.
 */
import { describe, expect, it } from 'vitest';
import { checkInvariants, createRun, deserialize, getEntity, runResult, serialize, spawnMonster, step, STATE_VERSION } from '../../src/sim';
import type { ActorEntity, FallenRecord, RunState, SimEvent } from '../../src/sim';
import { newItem } from '../../src/sim/items/instance';
import type { ItemInstance } from '../../src/sim/items/instance';
import { unitValue } from '../../src/sim/items/value';
import { DEATHS_TRACKER } from '../../src/sim/run/trackers';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#@........#', '#.........#', '###########'];

function setup(gear: Partial<Record<'head' | 'body', ItemInstance>>): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete hero.ai.tactics;
  }
  hero.inventory ??= { items: [] };
  hero.inventory.equipped = { ...hero.inventory.equipped, ...gear };
  return { state, hero };
}

/** Kills the hero with a hound, returning every event. */
function kill(state: RunState, hero: ActorEntity): SimEvent[] {
  spawnMonster(state, 'monster.slate_hound', 'd1', { x: 2, y: 1 });
  hero.actor.hp = 1;
  const events: SimEvent[] = [];
  for (let i = 0; i < 200 && state.domains.run.end === null; i++) events.push(...step(state, []));
  expect(state.domains.run.end?.outcome).toBe('wipe');
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

const fallen = (state: RunState) => (runResult(state).extras['track.deaths'] as { fallen: FallenRecord[] }).fallen;

describe('the best item of a fallen adventurer', () => {
  it('is the most valuable worn piece, by its full name, and stays out of the events', () => {
    const plate: ItemInstance = { ...newItem('item.ironbole_plate'), enchant: 2, identified: false };
    const cap = newItem('item.iron_cap');
    const { state, hero } = setup({ head: cap, body: plate });
    expect(unitValue(state, plate)).toBeGreaterThan(unitValue(state, cap));
    const events = kill(state, hero);
    expect(fallen(state)[0]?.best).toEqual({ def: 'item.ironbole_plate', name: '+2 Ironbole plate' });
    const fell = events.find((e) => e.type === 'fell');
    expect(JSON.stringify(fell)).not.toContain('Ironbole');
  });

  it('skips starting kit, however valuable', () => {
    const cap = newItem('item.iron_cap');
    const { state, hero } = setup({ head: cap, body: { ...newItem('item.ironbole_plate'), kit: true } });
    kill(state, hero);
    expect(fallen(state)[0]?.best).toEqual({ def: 'item.iron_cap', name: 'Iron cap' });
  });

  it('is null when only kit was worn', () => {
    const { state, hero } = setup({});
    kill(state, hero);
    expect(fallen(state)[0]).toMatchObject({ actor: hero.id, best: null });
  });

  it('is recorded for a fall saved before it was (state version 80), and left out when there is no body', () => {
    const { state, hero } = setup({ head: newItem('item.iron_cap') });
    kill(state, hero);
    const old = JSON.parse(serialize(state)) as { version: number; domains: { run: { trackers: Record<string, { fallen: FallenRecord[] }> } } };
    old.version = 80;
    for (const f of (old.domains.run.trackers['track.deaths'] as { fallen: FallenRecord[] }).fallen) delete f.best;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(STATE_VERSION);
    const before = loaded.domains.run.trackers['track.deaths'] as { fallen: FallenRecord[] };
    expect(DEATHS_TRACKER.afterStep?.(before, loaded)?.fallen[0]?.best).toEqual({ def: 'item.iron_cap', name: 'Iron cap' });

    const gone = { fallen: [{ ...(before.fallen[0] as FallenRecord), actor: 9999 }] };
    expect(DEATHS_TRACKER.afterStep?.(gone, loaded)?.fallen[0]).not.toHaveProperty('best');
  });
});
