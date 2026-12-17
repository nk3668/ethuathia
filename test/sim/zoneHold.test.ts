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
  noteHoldChoice,
  RULE_ACTIONS,
  zoneHold,
  ZONE_HOLD_WINDOW,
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

const SHORT = ['##########', '#@......>#', '##########', '#...######', '##########'];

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
      if (state.turn % 4 === 0) lay(state, hero, owner.id, 5);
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
      hold: { turns: 0, last: state.turn, key: "", through: { until: state.turn + 40, zones: [{ owner: owner.id, source: "ability.test_thornseed" }] } },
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

  it('gives up on every zone covering the blocked tile at once: two overlapping owners', () => {
    const { state, hero, owner } = setup();
    const other = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 3, y: 3 }) as ActorEntity;
    const events = run(state, 90, () => {
      if (state.turn % 4 === 0) {
        lay(state, hero, owner.id, 5);
        lay(state, hero, other.id, 5);
      }
    });
    expect(events.filter((e) => e.type === 'zoneHoldEnded')).toHaveLength(1);
    // It walked through both owners' patches (no bounce back from the second one) and is past them.
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    expect(hero.pos.x).toBeGreaterThan(6);
    expect(checkInvariants(state)).toEqual([]);
  });

  describe('the hold count', () => {
    const held = (id: number) => ({ name: 'Thornseed patch', ids: [id], zones: [{ owner: 100 + id, source: 'ability.test_thornseed' }] });
    const note = (state: RunState, hero: ActorEntity, id: number, times: number, out: SimEvent[]) => {
      const ctx = { state, actor: hero as AiActor };
      for (let i = 0; i < times; i++) noteHoldChoice(ctx, held(id), { set: 'baseline', index: 43 }, (e) => out.push({ ...e, turn: state.turn } as SimEvent));
    };
    const holdOf = (hero: ActorEntity) => (hero as AiActor).ai.memory.zoneDodge?.hold;

    it('is per zone: waits for a patch that faded do not count against a fresh one', () => {
      const { state, hero } = setup();
      const out: SimEvent[] = [];
      note(state, hero, 1, 8, out);
      note(state, hero, 2, 4, out);
      expect(out).toEqual([]);
      expect(holdOf(hero)?.turns).toBe(4);
      note(state, hero, 2, 8, out);
      expect(out.filter((e) => e.type === 'zoneHoldEnded')).toHaveLength(1);
      expect(holdOf(hero)?.through?.zones).toEqual([{ owner: 102, source: 'ability.test_thornseed' }]);
    });

    it('starts over after a quiet window and on a floor change, and keeps an active give-up', () => {
      const { state, hero } = setup();
      const out: SimEvent[] = [];
      note(state, hero, 1, 5, out);
      state.turn += ZONE_HOLD_WINDOW + 1;
      note(state, hero, 1, 1, out);
      expect(holdOf(hero)?.turns).toBe(1);
      ((hero as AiActor).ai.memory.zoneDodge as { floor: string }).floor = 'd9';
      note(state, hero, 1, 1, out);
      expect(holdOf(hero)?.turns).toBe(1);
      note(state, hero, 1, 11, out);
      expect(holdOf(hero)?.through?.zones).toHaveLength(1);
      note(state, hero, 3, 2, out);
      expect(holdOf(hero)?.through?.zones).toHaveLength(1);
    });
  });

  describe('where the hold applies', () => {
    const walk = { request: { id: 'move', dir: { x: 1, y: 0 } }, detail: 'heading for unexplored ground' } as never;

    it('waits on the stairs-down walk too', () => {
      const state = createRun({ party: [HERO] as never, depth: 2, floorText: SHORT, monsters: false }, 11);
      perceiveParty(state);
      const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
      const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
      lay(state, hero, owner.id, 5);
      run(state, 2);
      const resolved = RULE_ACTIONS.get('act.descend').resolve({ state, actor: hero as AiActor }, { regroup: false } as never);
      expect(resolved && 'request' in resolved ? resolved.request.id : '').toBe('wait');
      expect(resolved && 'detail' in resolved ? resolved.detail : '').toContain('to fade');
    });

    it('waits on the floor net\'s way down too, and the wait is bounded', () => {
      const state = createRun({ party: [HERO] as never, depth: 2, floorText: SHORT, monsters: false }, 11);
      perceiveParty(state);
      const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
      const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
      (hero as AiActor).ai.memory.floorNet = { floor: hero.floor, arrived: 0, mark: 0, seen: 0, kills: 0, latched: true, dir: 'down' };
      const events = run(state, 40, () => {
        if (state.turn % 4 === 0) lay(state, hero, owner.id, 5);
      });
      const fired = events.filter((e) => e.type === 'ruleFired' && e.actor === hero.id && e.action === 'act.floor_net' && e.detail.includes('to fade'));
      expect(fired.length).toBeGreaterThan(5);
      expect(events.filter((e) => e.type === 'zoneHoldEnded')).toHaveLength(1);
      expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
      expect(hero.pos.x).toBeGreaterThan(6);
    });

    it('also waits instead of swapping into a damaging zone, but not for a zone that is not on the next tile', () => {
      const { state, hero, owner } = setup();
      lay(state, hero, owner.id, 5);
      run(state, 2);
      const ctx = { state, actor: hero as AiActor };
      expect(zoneHold(ctx, { request: { id: 'swap', dir: { x: 1, y: 0 } }, detail: 'squeezing past' } as never)?.request.id).toBe('wait');
      const far = setup();
      lay(far.state, far.hero, far.owner.id, 12);
      expect(zoneHold({ state: far.state, actor: far.hero as AiActor }, walk)).toBeNull();
    });

    it('does not hold when already standing in a damaging zone', () => {
      const { state, hero, owner } = setup();
      lay(state, hero, owner.id, hero.pos.x + 1);
      expect(harmfulZonesAt(state, hero)).toHaveLength(1);
      expect(zoneHold({ state, actor: hero as AiActor }, walk)).toBeNull();
    });
  });

  it('does not call a party member queued behind a holder stuck', () => {
    const state = createRun({ party: [HERO, { ...HERO, name: 'Mira' }] as never, depth: 1, floorTexts: [CORRIDOR], monsters: false }, 11);
    perceiveParty(state);
    const first = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const owner = spawnMonster(state, 'monster.gloam_rat', first.floor, { x: 2, y: 3 }) as ActorEntity;
    lay(state, first, owner.id, 5, THORNS, 30);
    const events = run(state, 14);
    expect(events.filter((e) => e.type === 'ruleFired' && e.detail.includes('to fade')).length).toBeGreaterThan(5);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
  });
});
