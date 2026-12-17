/**
 * ETH-328: an adventurer exploring or walking to the stairs waits next to a live damaging zone (a Thornseed patch) until it
 * fades instead of stepping in and out of it, gives the wait up after `ZONE_HOLD_MAX` held decisions, and leaves fights,
 * flights and the way out alone.
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  deserialize,
  getEntity,
  harmfulZonesAt,
  perceiveParty,
  serialize,
  spawnMonster,
  step,
  zoneHold,
  ZONE_HOLD_MAX,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

/** A one-tile corridor with the stairs at the far end and a sealed pocket (row 3) where an owner can hide. */
const CORRIDOR = [
  '##########################',
  '#@......................>#',
  '##########################',
  '#...######################',
  '##########################',
];

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const THORNS = [{ kind: 'damage', amount: 2 }] as const;
const SMOKE = [{ kind: 'applyStatus', status: 'status.queasy', turns: 3 }] as const;

function setup(seed = 11) {
  const state = createRun({ party: [HERO] as never, depth: 1, floorTexts: [CORRIDOR], monsters: false }, seed);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
  return { state, hero, owner };
}

function lay(state: RunState, hero: ActorEntity, owner: EntityId, x: number, effects: readonly unknown[] = THORNS, turns = 5): void {
  createGroundZone(
    state,
    {
      floor: hero.floor,
      pos: { x, y: 1 },
      radius: 1,
      turns,
      name: 'Thornseed patch',
      source: 'ability.test_thornseed',
      faction: 'monster',
      owner,
      affects: 'foes',
      effects: effects as never,
    },
    () => undefined,
  );
}

function run(state: RunState, turns: number, each?: () => void): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) {
    each?.();
    events.push(...step(state, []));
  }
  return events;
}

const damaged = (events: SimEvent[], id: EntityId) => events.filter((e) => e.type === 'damaged' && e.actor === id);

describe('ETH-328 waiting for a damaging zone to fade', () => {
  it('holds outside a Thornseed patch laid across the corridor, takes no damage and walks on once it fades', () => {
    const { state, hero, owner } = setup();
    lay(state, hero, owner.id, 5);
    const events = run(state, 40);
    // Before the fix the hero stepped in and out of the patch, taking damage and ending in a `stuck` event.
    expect(damaged(events, hero.id)).toEqual([]);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    const held = events.filter((e) => e.type === 'ruleFired' && e.actor === hero.id && e.detail.includes('to fade'));
    expect(held.length).toBeGreaterThan(0);
    expect(held[0]?.type === 'ruleFired' ? held[0].detail : '').toMatch(/waiting for the Thornseed patch to fade \(\d turns?\)/);
    expect(hero.pos.x).toBeGreaterThan(6);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('gives the wait up after ZONE_HOLD_MAX held decisions when the patch keeps being laid, and walks through once', () => {
    const { state, hero, owner } = setup();
    const events = run(state, 80, () => {
      if (state.turn % 6 === 0) lay(state, hero, owner.id, 5);
    });
    const ended = events.filter((e) => e.type === 'zoneHoldEnded');
    expect(ended).toHaveLength(1);
    expect(ended[0]?.type === 'zoneHoldEnded' ? ended[0].turns : 0).toBe(ZONE_HOLD_MAX);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    // It walked on through the patch (no flip-flop at the edge) and is past it.
    expect(hero.pos.x).toBeGreaterThan(6);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not hold with a foe adjacent, while the party heads out, or while fleeing', () => {
    const { state, hero, owner } = setup();
    lay(state, hero, owner.id, 5);
    run(state, 2);
    const ctx = { state, actor: hero as AiActor };
    const walk = { request: { id: 'move', dir: { x: 1, y: 0 } }, detail: 'heading for unexplored ground' } as const;
    expect(zoneHold(ctx, walk as never)?.request.id).toBe('wait');
    const memory = (hero as AiActor).ai.memory;

    memory.fleeing = { until: state.turn + 20, from: [] } as never;
    expect(zoneHold(ctx, walk as never)).toBeNull();
    memory.fleeing = null;

    state.domains.run.leaving = { reason: 'retreat' } as never;
    expect(zoneHold(ctx, walk as never)).toBeNull();
    state.domains.run.leaving = null;
    expect(zoneHold(ctx, walk as never)?.request.id).toBe('wait');

    spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: hero.pos.x - 1, y: 1 });
    expect(zoneHold(ctx, walk as never)).toBeNull();
  });

  it('leaves status-only zones to the ETH-323 tolerance (no hold)', () => {
    const { state, hero, owner } = setup();
    lay(state, hero, owner.id, 5, SMOKE);
    const events = run(state, 6);
    expect(events.filter((e) => e.type === 'ruleFired' && e.actor === hero.id && e.detail.includes('to fade'))).toEqual([]);
  });

  it('after a give-up walks through only the zone it gave up on: another damaging zone is still left', () => {
    const { state, hero, owner } = setup();
    const other = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 3, y: 3 }) as ActorEntity;
    (hero as AiActor).ai.memory.zoneDodge = {
      floor: hero.floor,
      leaves: 0,
      since: state.turn,
      hold: { turns: 0, last: state.turn, off: state.turn + 40, owner: owner.id, source: 'ability.test_thornseed' },
    };
    const here = hero.pos.x;
    lay(state, hero, owner.id, here);
    expect(harmfulZonesAt(state, hero)).toEqual([]);
    expect(chooseRule({ state, actor: hero as AiActor })?.action).not.toBe('act.leave_zone');
    // A re-sown patch of the same owner and ability counts as the same zone.
    lay(state, hero, owner.id, here + 1);
    expect(harmfulZonesAt(state, hero)).toEqual([]);
    // Another owner's patch is a different zone and is still left.
    lay(state, hero, other.id, here);
    expect(harmfulZonesAt(state, hero)).toHaveLength(1);
    expect(chooseRule({ state, actor: hero as AiActor })?.action).toBe('act.leave_zone');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps its hold memory valid and across a save', () => {
    const { state, hero, owner } = setup();
    lay(state, hero, owner.id, 5);
    run(state, 4);
    const hold = (hero as AiActor).ai.memory.zoneDodge?.hold;
    expect(hold?.turns).toBeGreaterThan(0);
    const copy = deserialize(serialize(state));
    expect(checkInvariants(copy)).toEqual([]);
    const again = getEntity(copy, hero.id) as AiActor;
    expect(again.ai.memory.zoneDodge?.hold).toEqual(hold);
  });
});
