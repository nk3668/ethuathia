/**
 * ETH-335: what counts as waiting for a damaging zone is the decision's own record (`Intent.zoneHold`), not the name of
 * the rule action. A Scout ranging ahead holds through `act.scout_ahead`, so the queue behind it is not stuck; the floor
 * net waiting at the stairs for the party (`act.floor_net`) is not a zone hold.
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  createGroundZone,
  createRun,
  deserialize,
  getEntity,
  perceiveParty,
  serialize,
  spawnMonster,
  step,
  zoneHoldAhead,
  zoneHolding,
  ZONE_HOLD_MAX,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

/**
 * A one-tile corridor. Row 3 has two sealed pockets: one tile for the lead, who so stays put (8 tiles from the first
 * follower and 9 from the Scout: only the Scout is past Stick together's leash of 8 and ranges ahead), and one for the
 * zone's owner.
 */
const CORRIDOR = [
  '##########################',
  '#@......................>#',
  '##########################',
  '#.###...##################',
  '##########################',
];

const SHORT = ['##########', '#@......>#', '##########', '#...######', '##########'];

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const SCOUT = { ...HERO, name: 'Sela', tactics: { role: 'tactic.scout' } };
const THORNS = [{ kind: 'damage', amount: 2 }] as const;

function lay(state: RunState, hero: ActorEntity, owner: EntityId, x: number, turns: number): void {
  createGroundZone(
    state,
    { floor: hero.floor, pos: { x, y: 1 }, radius: 1, turns, name: 'Thornseed patch', source: 'ability.test_thornseed', faction: 'monster', owner, affects: 'foes', effects: THORNS as never },
    () => undefined,
  );
}

function run(state: RunState, turns: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) events.push(...step(state, []));
  return events;
}

const members = (state: RunState) => state.party.map((id) => getEntity(state, id) as ActorEntity);
const memoryOf = (e: ActorEntity) => (e as AiActor).ai.memory;
const stuck = (events: SimEvent[]) => events.filter((e) => e.type === 'stuck');
const heldBy = (events: SimEvent[], id: EntityId) => events.filter((e) => e.type === 'ruleFired' && e.actor === id && e.detail.includes('to fade'));

/** A lead in its pocket, a Scout next to a patch `turns` turns long, and two followers queued behind the Scout. */
function queue(turns: number) {
  const state = createRun({ party: [HERO, SCOUT, { ...HERO, name: 'Mira' }, { ...HERO, name: 'Odo' }] as never, depth: 1, floorTexts: [CORRIDOR], monsters: false, tactics: { formation: 'tactic.stick_together' } }, 11);
  const [lead, scout, first, second] = members(state) as [ActorEntity, ActorEntity, ActorEntity, ActorEntity];
  lead.pos = { x: 1, y: 3 };
  scout.pos = { x: 10, y: 1 };
  first.pos = { x: 9, y: 1 };
  second.pos = { x: 8, y: 1 };
  perceiveParty(state);
  const owner = spawnMonster(state, 'monster.gloam_rat', scout.floor, { x: 6, y: 3 }) as ActorEntity;
  lay(state, scout, owner.id, 12, turns);
  return { state, scout, first, second };
}

const scoutHolds = (events: SimEvent[], scout: ActorEntity) => heldBy(events, scout.id).filter((e) => e.type === 'ruleFired' && e.action === 'act.scout_ahead');

describe('ETH-335 the queue behind a Scout waiting for a zone to fade', () => {
  it('keeps its goals through the whole bounded hold', () => {
    const { state, scout, first, second } = queue(30);
    const events = run(state, ZONE_HOLD_MAX);
    // The hold runs to its cap, past the 10 decisions after which a blocked follower would be stuck.
    expect(scoutHolds(events, scout)).toHaveLength(ZONE_HOLD_MAX);
    expect(events.filter((e) => e.type === 'ruleFired' && e.actor === first.id && e.detail.includes('waiting for Sela to get out of the way'))).toHaveLength(ZONE_HOLD_MAX);
    expect(events.filter((e) => e.type === 'ruleFired' && e.actor === second.id && e.detail.includes('waiting for Mira to get out of the way'))).toHaveLength(ZONE_HOLD_MAX);
    expect(stuck(events)).toEqual([]);
    expect(memoryOf(first).dropped).toBeNull();
    expect(memoryOf(second).dropped).toBeNull();
    expect(zoneHoldAhead(state, second)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps them through the give-up, when the Scout walks on', () => {
    const { state, scout, first, second } = queue(30);
    const before = run(state, ZONE_HOLD_MAX);
    const ended = before.filter((e) => e.type === 'zoneHoldEnded');
    expect(ended).toHaveLength(1);
    expect(ended[0]?.type === 'zoneHoldEnded' ? [ended[0].actor, ended[0].rule.set] : []).toEqual([scout.id, 'own']);
    const after = run(state, 8);
    expect(scout.pos.x).toBeGreaterThan(10);
    expect(memoryOf(scout).intent?.zoneHold).toBeUndefined();
    expect(stuck([...before, ...after])).toEqual([]);
    expect(memoryOf(first).dropped).toBeNull();
    expect(memoryOf(second).dropped).toBeNull();
  });

  it('keeps them until the patch expires, and drops the flag then', () => {
    const { state, scout, first, second } = queue(ZONE_HOLD_MAX);
    const held = run(state, ZONE_HOLD_MAX);
    const count = scoutHolds(held, scout).length;
    expect(count).toBeGreaterThan(10);
    expect(count).toBeLessThan(ZONE_HOLD_MAX);
    const after = run(state, 6);
    expect([...held, ...after].filter((e) => e.type === 'zoneHoldEnded')).toEqual([]);
    expect(state.domains.combat.zones ?? []).toEqual([]);
    expect(scout.pos.x).toBeGreaterThan(10);
    expect(memoryOf(scout).intent).not.toHaveProperty('zoneHold');
    expect(zoneHoldAhead(state, second)).toBe(false);
    expect(stuck([...held, ...after])).toEqual([]);
    expect(memoryOf(first).dropped).toBeNull();
    expect(memoryOf(second).dropped).toBeNull();
  });

  it('keeps them across a save and reload mid-hold, which plays on exactly as the unsaved run', () => {
    const { state, scout } = queue(30);
    run(state, 5);
    const loaded = deserialize(serialize(state));
    expect(zoneHolding(getEntity(loaded, scout.id) as ActorEntity)).toBe(true);
    const events = run(state, ZONE_HOLD_MAX);
    const replay = run(loaded, ZONE_HOLD_MAX);
    expect(replay).toEqual(events);
    expect(serialize(loaded)).toEqual(serialize(state));
    expect(stuck(replay)).toEqual([]);
    for (const follower of members(loaded).slice(2)) expect(memoryOf(follower).dropped).toBeNull();
    expect(checkInvariants(loaded)).toEqual([]);
  });
});

describe('ETH-335 what the floor net waits for', () => {
  const latched = (hero: ActorEntity) => {
    memoryOf(hero).floorNet = { floor: hero.floor, arrived: 0, mark: 0, seen: 0, kills: 0, latched: true, dir: 'down' };
  };

  it('is not a zone hold while it gathers at the stairs with no patch about', () => {
    const state = createRun({ party: [HERO, { ...HERO, name: 'Mira' }] as never, depth: 2, floorText: SHORT, monsters: false }, 11);
    const [hero, other] = members(state) as [ActorEntity, ActorEntity];
    hero.pos = { x: 8, y: 1 };
    other.pos = { x: 1, y: 3 };
    perceiveParty(state);
    latched(hero);
    run(state, 1);
    expect(memoryOf(hero).intent).toMatchObject({ action: 'act.floor_net', idle: true, detail: expect.stringContaining('waiting at the stairs') });
    expect(memoryOf(hero).intent).not.toHaveProperty('zoneHold');
    expect(zoneHolding(hero)).toBe(false);
    expect(zoneHoldAhead(state, hero)).toBe(false);
  });

  it('is a zone hold when the wait is for a patch', () => {
    const state = createRun({ party: [HERO] as never, depth: 2, floorText: SHORT, monsters: false }, 11);
    const [hero] = members(state) as [ActorEntity];
    perceiveParty(state);
    const owner = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 3 }) as ActorEntity;
    latched(hero);
    lay(state, hero, owner.id, 3, 5);
    run(state, 1);
    expect(memoryOf(hero).intent).toMatchObject({ action: 'act.floor_net', zoneHold: true, detail: expect.stringContaining('to fade') });
    expect(zoneHolding(hero)).toBe(true);
  });
});
