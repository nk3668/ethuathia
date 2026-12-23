/** The Trial Hall (ETH-308): its layout, what striking the stone calls and what the champion's death pays. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, DUNGEON_UNDERFOLD, DUNGEONS, MONSTERS } from '../../src/content';
import { Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { checkInvariants, deserialize, floorIdAt, moveEntity, SECTION_BUILDERS, serialize, step, Terrain } from '../../src/sim';
import type { RunState, SectionDraft, SectionSide, SimEvent } from '../../src/sim';
import { isElite, isRallyFoe } from '../../src/sim/combat/boss';
import { scaledToDanger } from '../../src/sim/combat/dangerScaling';
import { killActor } from '../../src/sim/combat/death';
import { eliteTier } from '../../src/sim/combat/elite';
import { floorDanger } from '../../src/sim/floors/dungeon';
import type { ActorEntity } from '../../src/sim';
import { act, champion, CHAMPION, D1, hallRun, member, monsters, ofType, onlyHall, possess, SECOND, strike, atStone } from './trialHallSetup';

afterEach(() => vi.restoreAllMocks());

const SIDES: readonly SectionSide[] = ['right', 'below'];

function build(size: { w: number; h: number }, side: SectionSide, offset: number): SectionDraft {
  const area = side === 'right' ? { x: 64, y: 3, ...size } : { x: 2, y: 32, ...size };
  const entrance: Pos = side === 'right' ? { x: area.x + 1, y: area.y + offset } : { x: area.x + offset, y: area.y + 1 };
  const draft: SectionDraft = {
    depth: 8,
    danger: 9,
    dungeon: DUNGEONS.get(DUNGEON_UNDERFOLD.id),
    partySize: 4,
    terrain: new Grid(area.x + area.w, area.y + area.h, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed: 1,
    floorId: floorIdAt(8),
    bossFloors: [6, 12, 18],
    siblings: [floorIdAt(8)],
    claimed: [],
    scale: 1,
    nextGroupId: 9,
    rng: Rng.seeded(1, 'test/build'),
    loot: Rng.seeded(1, 'test/loot'),
    features: [],
    items: [],
    spawns: [],
  };
  SECTION_BUILDERS.get('builder.trial_hall').build(draft);
  return draft;
}

/** What is wrong with a built draft: unreached open tiles, a stone by the entrance, anything hostile. */
function problems(draft: SectionDraft): string[] {
  const out: string[] = [];
  const key = (p: Pos) => `${p.x},${p.y}`;
  const seen = new Set([key(draft.entrance)]);
  const todo = [draft.entrance];
  while (todo.length > 0) {
    const p = todo.pop() as Pos;
    for (const n of [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }]) {
      if (seen.has(key(n)) || !draft.terrain.inBounds(n.x, n.y) || draft.terrain.get(n.x, n.y) !== Terrain.Floor) continue;
      seen.add(key(n));
      todo.push(n);
    }
  }
  const { area } = draft;
  let open = 0;
  let rock = 0;
  for (let y = 0; y < draft.terrain.height; y++) {
    for (let x = 0; x < draft.terrain.width; x++) {
      const floor = draft.terrain.get(x, y) === Terrain.Floor;
      const inside = x > area.x && y > area.y && x < area.x + area.w - 1 && y < area.y + area.h - 1;
      if (floor) open++;
      else if (inside) rock++;
      if (floor && !inside) out.push(`carved outside at ${x},${y}`);
    }
  }
  if (draft.terrain.get(draft.entrance.x, draft.entrance.y) !== Terrain.Floor) out.push('entrance is rock');
  if (open !== seen.size) out.push(`${open - seen.size} tiles unreachable`);
  if (rock === 0) out.push('no pillars');
  if (draft.features.length !== 1 || draft.spawns.length !== 0 || draft.items.length !== 0) out.push('not just the stone');
  const stone = draft.features[0]?.pos as Pos;
  if (Math.max(Math.abs(stone.x - draft.entrance.x), Math.abs(stone.y - draft.entrance.y)) <= 1) out.push('stone by the entrance');
  return out;
}

describe('the Trial Hall’s layout', () => {
  it('is one hall with pillars and only the stone, whatever its size and wherever it is entered', () => {
    const { small, large } = BONUS_SECTIONS.get('section.trial_hall').size;
    for (let w = small.w; w <= large.w; w += 3) {
      for (let h = small.h; h <= large.h; h += 2) {
        for (const side of SIDES) {
          const last = (side === 'right' ? h : w) - 2;
          for (let offset = 1; offset <= last; offset++) expect(problems(build({ w, h }, side, offset)), `${w}x${h} ${side} ${offset}`).toEqual([]);
        }
      }
    }
  });
});

describe('striking the stone', () => {
  const hall = () => {
    onlyHall();
    return hallRun();
  };

  it('holds nothing hostile before', () => {
    const state = hall();
    atStone(state);
    expect(Object.values(state.entities).filter((e) => e.actor?.faction === 'monster')).toEqual([]);
  });

  it('calls a champion two Danger above the floor and two seconds at its Danger, once', () => {
    const state = hall();
    const events = strike(state);
    expect(ofType(events, 'encounterSpawned').map((e) => e.count)).toEqual([3]);
    expect(ofType(events, 'fragmentsAwarded')).toEqual([]);
    const danger = floorDanger(state, 1);
    const [boss] = [champion(state)];
    expect(monsters(state, CHAMPION)).toHaveLength(1);
    expect(monsters(state, SECOND)).toHaveLength(2);
    expect(boss.monster?.overlay).toEqual({ ...scaledToDanger(MONSTERS.get(CHAMPION), danger + 2), lootTier: 2 });
    for (const s of monsters(state, SECOND)) {
      expect(s.monster?.overlay).toEqual(scaledToDanger(MONSTERS.get(SECOND), danger));
      expect(s.monster?.groupId).toBe(boss.monster?.groupId);
      expect(s.monster?.prize).toBeUndefined();
    }
    expect(boss.monster?.prize).toEqual({ source: 'encounter.challenge_stone', xpPerDepth: 28, mastery: 75, fragments: 10 });
    expect([eliteTier(boss), isElite(boss), isRallyFoe(boss), boss.monster?.overlay?.carries]).toEqual([2, true, true, undefined]);
    expect(checkInvariants(state)).toEqual([]);
    expect(act(state, member(state, 1), { id: 'interact' }).some((e) => e.type === 'encounterUsed')).toBe(false);
    expect(monsters(state, CHAMPION)).toHaveLength(1);
  });
});

describe('the champion’s prize', () => {
  const called = (): RunState => {
    onlyHall();
    const state = hallRun();
    strike(state);
    return state;
  };
  /** Settles the champion's death as `killActor` does, outside a step, and returns its events. */
  const kill = (state: RunState, victim: ActorEntity, killer: ActorEntity | null = null, status?: true): SimEvent[] => {
    const events: SimEvent[] = [];
    victim.actor.hp = 0;
    killActor(state, victim, (e) => events.push({ ...e, turn: state.turn } as SimEvent), { cause: status ? 'status.poisoned' : 'combat.unknown', killer, ...(status ? { status } : {}) });
    return events;
  };
  const xpOf = (state: RunState) => state.party.map((id) => state.entities[id]?.growth?.xp ?? 0);

  it('pays each living member on the floor, once', () => {
    const state = called();
    const events = kill(state, champion(state) as ActorEntity, member(state, 0));
    expect(ofType(events, 'prizeWon')).toEqual([expect.objectContaining({ def: CHAMPION, xp: 28, mastery: 75, floor: D1 })]);
    expect(ofType(events, 'xpGained').filter((e) => e.reason === 'trial').map((e) => e.actor)).toEqual(state.party);
    expect(ofType(events, 'fragmentsAwarded')).toEqual([expect.objectContaining({ amount: 10, source: 'encounter.challenge_stone' })]);
    expect(monsters(state, CHAMPION)).toEqual([]);
  });

  it.each([
    ['no killer', undefined],
    ['a status', true as const],
  ])('pays a death with %s', (_, status) => {
    const state = called();
    const events = kill(state, champion(state) as ActorEntity, null, status);
    expect(ofType(events, 'prizeWon')).toHaveLength(1);
    expect(ofType(events, 'fragmentsAwarded')).toHaveLength(1);
  });

  it('pays through a step when an effect leaves it at 0 HP, and the run keeps the Mastery', () => {
    const state = called();
    (champion(state) as ActorEntity).actor.hp = 0;
    const events: SimEvent[] = [];
    for (let i = 0; i < 20; i++) events.push(...step(state, [{ type: 'playerAction', actor: member(state, 1).id, action: { id: 'wait' } }]));
    expect(ofType(events, 'prizeWon')).toHaveLength(1);
    expect(state.domains.run.trackers['track.xp']).toMatchObject({ trialMastery: 75 });
    expect(state.domains.run.trackers['track.fragments']).toMatchObject({ fragments: 10 });
  });

  it('pays nothing for its seconds', () => {
    const state = called();
    for (const s of monsters(state, SECOND)) expect(ofType(kill(state, s as ActorEntity, member(state, 0)), 'prizeWon')).toEqual([]);
    expect(monsters(state, CHAMPION)).toHaveLength(1);
  });

  it('gives the fallen and members on another floor no XP', () => {
    const state = called();
    const stairs = Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'stairs' && e.feature.dir === 'down');
    const away = member(state, 2);
    const me = member(state, 1);
    moveEntity(state, me.id, D1, stairs?.pos as Pos);
    act(state, me, { id: 'stairs', dir: 'down' });
    const arrived = { ...me.pos };
    act(state, me, { id: 'stairs', dir: 'up' });
    moveEntity(state, away.id, floorIdAt(2), arrived);
    member(state, 0).actor.hp = 0;
    const before = xpOf(state);
    const paid = ofType(kill(state, champion(state) as ActorEntity), 'xpGained').map((e) => e.actor);
    expect(paid).toEqual([me.id]);
    expect(xpOf(state)[0]).toBe(before[0]);
    expect(xpOf(state)[2]).toBe(before[2]);
  });

  it('survives a save before the strike and mid-fight', () => {
    onlyHall();
    const state = hallRun();
    atStone(state);
    const before = deserialize(serialize(state));
    const actor = possess(before, 1);
    act(before, actor, { id: 'interact' });
    expect(monsters(before, CHAMPION)).toHaveLength(1);
    const mid = deserialize(serialize(before));
    expect(checkInvariants(mid)).toEqual([]);
    expect(champion(mid).monster?.prize).toBeDefined();
    expect(ofType(kill(mid, champion(mid) as ActorEntity), 'prizeWon')).toHaveLength(1);
  });
});
