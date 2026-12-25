/**
 * The Petrified Grove in play (ETH-251): the Thornsower's thornseed patch (its damage, stepping out of it, its
 * cooldown), the pollen-mites' bleeding bite, and Old Ironbole's regrowth that burning stops, on hand-built
 * rooms with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { applyStatus, checkInvariants, createRun, ensureFloor, fireTrigger, getEntity, getFloor, spawnMonster, step,
  clampVitals,
} from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { inHarmfulZone } from '../../src/sim/combat/zoneAi';
import { enemyKind } from '../../src/sim/combat/focus';
import { MONSTERS } from '../../src/content';
import type { Bundle } from '../../src/content';
import { bundleText } from '../../src/ui/codex/renderers/status';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];
const WAIT = { condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true };

function setup(rules = [WAIT]): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = rules;
    delete hero.ai.tactics;
  }
  return { state, hero };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
  events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability);
const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);

describe('Sow thornseed', () => {
  it('the thornsower lays a patch on the hero, which wounds the hero each turn, and it pays MP and recovers', () => {
    const { state, hero } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 4);
    expect(used(events, sower, 'ability.m_sow_thornseed')).toHaveLength(1);
    expect(sower.actor.mp).toBe(3);
    expect(sower.actor.cooldowns?.['ability.m_sow_thornseed']).toBeGreaterThan(0);
    expect(hero.actor.hp).toBeLessThan(hp);
  });

  it('does not lay a second patch while the first lasts, and a thornsower out of MP lays none', () => {
    const { state } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    expect(used(run(state, 6), sower, 'ability.m_sow_thornseed')).toHaveLength(1);
    const dry = setup();
    const empty = spawnMonster(dry.state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    empty.actor.mp = 0;
    expect(used(run(dry.state, 3), empty, 'ability.m_sow_thornseed')).toHaveLength(0);
  });

  it('an adventurer who stands in the patch steps out of it while it is still live, and then takes no more damage', () => {
    const leave = { condition: { id: 'cond.in_harmful_zone' }, action: { id: 'act.leave_zone' }, enabled: true };
    const { state, hero } = setup([leave, WAIT]);
    spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 });
    let stood = -1;
    let out = -1;
    for (let i = 0; i < 12 && out < 0; i++) {
      // The patch ticks the moment it is laid, so the hero may already be off it when the turn ends: a wound counts as standing in it.
      const events = run(state, 1);
      const wounded = events.some((e) => e.type === 'damaged' && e.actor === hero.id && e.source === 'ability.m_sow_thornseed');
      if (wounded || inHarmfulZone(state, hero)) {
        if (stood < 0) stood = i;
      } else if (stood >= 0) {
        out = i;
      }
    }
    expect(stood, 'the hero stood on a zone tile').toBeGreaterThanOrEqual(0);
    expect(out, 'then stepped off every zone tile').toBeGreaterThan(stood);
    expect(out - stood, 'within a few turns').toBeLessThanOrEqual(4);
    // The patch is still live (it lasts 6 turns), yet the hero is no longer on it and no longer loses HP.
    expect(state.domains.combat.zones?.length ?? 0).toBeGreaterThan(0);
    const hp = hero.actor.hp;
    run(state, 1);
    expect(inHarmfulZone(state, hero)).toBe(false);
    expect(hero.actor.hp).toBe(hp);
  });

  it('credits a death in the patch to the sower', () => {
    const { state, hero } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    hero.actor.hp = 1;
    const events = run(state, 6);
    expect(used(events, sower, 'ability.m_sow_thornseed')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'killed' && e.victim === hero.id)).toMatchObject([{ killer: sower.id, killerDef: 'monster.thornsower' }]);
  });

  it('with its seeds recovering a thornsower beside a hero backs away and does not walk back in', () => {
    const { state, hero } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 2, y: 3 }) as ActorEntity;
    sower.actor.cooldowns = { 'ability.m_sow_thornseed': 6 };
    const hp0 = hero.actor.hp;
    const gaps: number[] = [];
    for (let i = 0; i < 6; i++) {
      run(state, 1);
      gaps.push(Math.max(Math.abs(sower.pos.x - hero.pos.x), Math.abs(sower.pos.y - hero.pos.y)));
    }
    const away = gaps.findIndex((g) => g > 1);
    expect(away).toBeGreaterThanOrEqual(0);
    for (const g of gaps.slice(away)) expect(g).toBeGreaterThan(1);
    expect(hero.actor.hp).toBe(hp0);
  });

  it('with too little MP for another patch (monster MP never regenerates) it does not stand off for good: the stock caster rules close with it and it fights when cornered', () => {
    const chase = [
      { condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' }, enabled: true },
      { condition: { id: 'cond.enemy_visible' }, action: { id: 'act.approach_enemy' }, enabled: true },
      WAIT,
    ];
    const { state } = setup(chase);
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    sower.actor.mp = 0;
    const events = run(state, 60);
    expect(used(events, sower, 'ability.m_sow_thornseed')).toHaveLength(0);
    expect(sower.actor.mp).toBe(0);
    // Cornered against the wall by the chasing hero, it strikes back (or is cut down): the chase ends.
    const struck = events.some((e) => (e.type === 'attacked' || e.type === 'missed') && e.actor === sower.id);
    expect(struck || sower.actor.hp <= 0).toBe(true);
  });
});

describe('Pollen-mites', () => {
  it('make a bitten adventurer bleed', () => {
    const { state, hero } = setup();
    for (const pos of [{ x: 2, y: 3 }, { x: 2, y: 2 }, { x: 2, y: 4 }]) spawnMonster(state, 'monster.pollen_mites', 'd1', pos);
    let bled = false;
    for (let i = 0; i < 12 && !bled; i++) {
      run(state, 1);
      bled = statusIds(hero).includes('status.bleeding');
    }
    expect(bled).toBe(true);
  });
});

describe('Old Ironbole', () => {
  const turnStart = (state: RunState, boss: ActorEntity) => fireTrigger(state, boss, 'trigger.turn_start', () => undefined);

  it('mends 6 HP at the start of each turn, stops while it burns and resumes when the burn is gone', () => {
    const { state } = setup();
    const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 8, y: 3 }) as ActorEntity;
    boss.actor.hp = 50;
    expect(turnStart(state, boss)).toBe(1);
    expect(boss.actor.hp).toBe(56);
    applyStatus(state, boss, 'status.burning', 3, () => undefined);
    // While it burns the flames take 2 and the sap mends nothing: 56 - 2, not 56 + 6 - 2.
    turnStart(state, boss);
    expect(boss.actor.hp).toBe(54);
    if (boss.stats !== undefined) boss.stats.statuses = boss.stats.statuses.filter((s) => s.status !== 'status.burning');
    expect(turnStart(state, boss)).toBe(1);
    expect(boss.actor.hp).toBe(60);
  });

  it('does not regrow past its maximum HP', () => {
    const { state } = setup();
    const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 8, y: 3 }) as ActorEntity;
    const max = boss.actor.hp;
    boss.actor.hp = max - 1;
    turnStart(state, boss);
    expect(boss.actor.hp).toBe(max);
  });

  it('regrows over real turns while unburnt, and loses ground while burning (fixed seed)', () => {
    const net = (burning: boolean): number => {
      const { state } = setup();
      const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 9, y: 5 }) as ActorEntity;
      boss.actor.hp = 40;
      if (burning) applyStatus(state, boss, 'status.burning', 30, () => undefined);
      run(state, 10);
      return boss.actor.hp - 40;
    };
    expect(net(false)).toBeGreaterThan(0);
    expect(net(true)).toBeLessThan(0);
  });
});

describe('Old Ironbole against real fire', () => {
  it('an Embers weapon hit stops its regrowth through the normal combat path, and the log says so', () => {
    const { state, hero } = setup([{ condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' }, enabled: true }, WAIT]);
    hero.inventory = { items: [], equipped: { mainHand: { def: 'item.iron_hatchet', qty: 1, affixes: [{ id: 'affix.of_embers', roll: 1 }] } } };
    clampVitals(state, hero);
    const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 2, y: 3 }) as ActorEntity;
    boss.actor.hp = 60;
    let held = 0;
    let burningSeen = false;
    for (let i = 0; i < 40; i++) {
      if (statusIds(boss).includes('status.burning')) burningSeen = true;
      const events = run(state, 1);
      if (statusIds(boss).includes('status.burning')) burningSeen = true;
      held += events.filter((e) => e.type === 'regrowthHeld' && e.actor === boss.id).length;
      expect(boss.actor.hp).toBeGreaterThan(0);
    }
    expect(burningSeen, 'the Embers hit set it burning').toBe(true);
    expect(held, 'a turn of regrowth was held back by the flames').toBeGreaterThan(0);
  });
});

describe('the last Grove floor (fixed seeds)', () => {
  it('holds Old Ironbole, 2 barkreavers and 2 thornsowers on vast caves, carrying tier 3 gear', () => {
    for (const seed of [1, 2, 3]) {
      // Forks off (ETH-416): this builds a later stratum's floor before anyone has chosen a way to it.
      const state = createRun({ party: [HERO], dungeonId: 'dungeon.underfold', forks: {} }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.petrified_grove');
      expect(span).toBeDefined();
      const last = `d${span?.to}`;
      for (let d = 1; d <= (span?.to as number); d++) ensureFloor(state, `d${d}`);
      expect(getFloor(state, last).terrain.width).toBe(100);
      expect(getFloor(state, last).terrain.height).toBe(50);
      const onFloor = Object.values(state.entities).filter((e) => e.floor === last && e.monster !== undefined);
      const boss = onFloor.filter((e) => e.def === 'monster.old_ironbole');
      expect(boss, `seed ${seed}`).toHaveLength(1);
      const group = onFloor.filter((e) => e.monster?.groupId === boss[0]?.monster?.groupId && e.id !== boss[0]?.id);
      const count = (def: string) => group.filter((e) => e.def === def).length;
      expect(count('monster.barkreaver')).toBeGreaterThanOrEqual(2);
      expect(count('monster.thornsower')).toBeGreaterThanOrEqual(2);
      expect(boss[0]?.monster?.overlay?.lootTier).toBe(3);
      expect(checkInvariants(state)).toEqual([]);
    }
  });
});

describe('what the Thornsower reads as', () => {
  it('is a caster and a ranged enemy for the Casters and Ranged focus, unlike a support that lays a cloud', () => {
    const { state } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 8, y: 3 }) as ActorEntity;
    const brute = spawnMonster(state, 'monster.barkreaver', 'd1', { x: 9, y: 3 }) as ActorEntity;
    expect(enemyKind(sower)).toEqual({ caster: true, ranged: true });
    expect(enemyKind(thurifer)).toEqual({ caster: false, ranged: false });
    expect(enemyKind(brute)).toEqual({ caster: false, ranged: false });
  });

  it('shows Old Ironbole regrowth in the Codex as unless Burning', () => {
    const text = bundleText(MONSTERS.get('monster.old_ironbole').bundle as Bundle);
    expect(text).toContain('each turn: heals 6 HP unless Burning');
  });
});
