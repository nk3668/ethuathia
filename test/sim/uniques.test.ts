/**
 * The stratum mini-bosses (ETH-041): named uniques placed by the mini-boss hook on each stratum's
 * last floor, once per run, never drawn by a spawn pool, respawn wave or surge. Fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { CODEX_TRACKER } from '../../src/sim/run/codex';
import {
  checkInvariants,
  createRun,
  ensureFloor,
  getEntity,
  getFloor,
  monsterWeightAt,
  monstersForDanger,
  respawnFloor,
  spawnMonster,
  stairsOn,
  step,
  surgeFloor,
} from '../../src/sim';
import type { ActorEntity, RunState } from '../../src/sim';
import { DUNGEON_OLD_DELVE, killTiersFor, MONSTER_KIND, monsterLeavesCorpse, MONSTERS, rareTierNote, STRATA, STRATUM_KIND } from '../../src/content';
import type { StratumDef } from '../../src/content';
import { isBossGroup } from '../../src/sim/combat/miniBoss';
import { describe as describeEvent } from '../../src/ui/shell/text';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const BOSSES = ['monster.gran_hollowmoss', 'monster.foreman_dunmarrow', 'monster.vigil_keeper'];

const depthOf = (state: RunState) => Object.keys(state.dungeon.nodes).length;
const uniques = (state: RunState) => Object.values(state.entities).filter((e) => MONSTERS.has(e.def) && MONSTERS.get(e.def).unique === true);

function buildAll(seed: number, order: 'down' | 'up' = 'down'): RunState {
  const state = createRun({ party: [HERO], forks: {} }, seed);
  const depth = depthOf(state);
  const ids = Array.from({ length: depth }, (_, i) => `d${i + 1}`);
  for (const id of order === 'down' ? ids : ids.reverse()) ensureFloor(state, id);
  return state;
}

describe('the unique defs', () => {
  it('are three handPlaced uniques with the 1 / 2 / 3 Codex tiers and the rare note', () => {
    for (const id of BOSSES) {
      const def = MONSTERS.get(id);
      expect(def.unique).toBe(true);
      expect(def.handPlaced).toBe(true);
      expect(killTiersFor(def)).toEqual({ basics: 1, stats: 2, lore: 3 });
      expect(rareTierNote(def)?.text).toBe('Rare: reveals faster');
    }
  });

  it('follow the variety rule: only the healer has abilities', () => {
    expect(MONSTERS.get('monster.gran_hollowmoss').abilities).toEqual(['ability.m_moss_pack', 'ability.m_moss_croak']);
    expect(MONSTERS.get('monster.foreman_dunmarrow').abilities).toBeUndefined();
    expect(MONSTERS.get('monster.vigil_keeper').abilities).toBeUndefined();
  });

  it('are rejected by the schema without handPlaced', () => {
    const def = { ...MONSTERS.get(BOSSES[0] as string) };
    expect(MONSTER_KIND.schema.safeParse(def).success).toBe(true);
    expect(MONSTER_KIND.schema.safeParse({ ...def, handPlaced: false }).success).toBe(false);
  });

  it('are the three strata mini-bosses, each with a non-unique guard', () => {
    const refs = DUNGEON_OLD_DELVE.strata ?? [];
    expect(refs.map((r) => STRATA.get(r.stratum).miniBoss?.monster)).toEqual(BOSSES);
    for (const r of refs) {
      const stratum = STRATA.get(r.stratum);
      expect(STRATUM_KIND.check?.([stratum])).toEqual([]);
      expect(stratum.miniBoss?.guards.length).toBeGreaterThan(0);
    }
  });

  it('are flagged by the strata check when misused', () => {
    const first = STRATA.all()[0] as StratumDef;
    const bad: StratumDef = { ...first, miniBoss: { monster: 'monster.mossling', guards: [{ monster: BOSSES[0] as string, count: { min: 1, max: 1 } }] } };
    expect(STRATUM_KIND.check?.([bad]).length).toBe(2);
  });
});

describe('placement', () => {
  it('puts each boss on exactly its stratum last floor, once, near the stairs down (or the far end on the bottom floor)', () => {
    for (const seed of SEEDS) {
      const state = buildAll(seed);
      const found = uniques(state);
      expect(found.map((e) => e.def).sort()).toEqual([...BOSSES].sort());
      state.dungeon.strata.forEach((span, i) => {
        const boss = found.find((e) => e.def === BOSSES[i]) as ActorEntity;
        expect(boss.floor).toBe(`d${span.to}`);
        const down = stairsOn(state, boss.floor, 'down');
        if (down !== undefined) {
          const d = Math.max(Math.abs(down.pos.x - boss.pos.x), Math.abs(down.pos.y - boss.pos.y));
          expect(d).toBeLessThanOrEqual(6);
          expect(d).toBeGreaterThanOrEqual(1);
        } else {
          expect(span.to).toBe(depthOf(state));
        }
      });
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('stands the Vigil-Keeper by the relic on the bottom floor (no stairs down)', () => {
    for (const seed of SEEDS) {
      const state = createRun({ party: [HERO], forks: {}, contracts: ['contract.recover_relic'] }, seed);
      for (let d = 1; d <= depthOf(state); d++) ensureFloor(state, `d${d}`);
      const bottom = `d${depthOf(state)}`;
      const relic = Object.values(state.entities).find((e) => e.floor === bottom && e.item?.def === 'item.ember_reliquary');
      const keeper = uniques(state).find((e) => e.def === 'monster.vigil_keeper');
      expect(relic).toBeDefined();
      expect(keeper?.floor).toBe(bottom);
      if (relic === undefined || keeper === undefined) continue;
      expect(Math.max(Math.abs(relic.pos.x - keeper.pos.x), Math.abs(relic.pos.y - keeper.pos.y))).toBeLessThanOrEqual(6);
    }
  });
  it('gives the boss a guard of the stratum in its own group, home-roomed', () => {
    const state = buildAll(3);
    for (const [i, id] of BOSSES.entries()) {
      const boss = uniques(state).find((e) => e.def === id) as ActorEntity;
      const guard = Object.values(state.entities).filter((e) => e.floor === boss.floor && e.monster?.groupId === boss.monster?.groupId && e.id !== boss.id);
      const want = STRATA.get(DUNGEON_OLD_DELVE.strata?.[i]?.stratum as string).miniBoss?.guards ?? [];
      expect(boss.monster?.homeRoom).toBeDefined();
      expect(guard.length).toBeGreaterThanOrEqual(want.reduce((n, g) => n + g.count.min, 0));
      expect(guard.every((g) => want.some((w) => w.monster === g.def) && g.monster?.homeRoom !== undefined)).toBe(true);
      expect(guard.every((g) => g.floor === boss.floor)).toBe(true);
    }
  });

  it('is the same for any build order and the same seed', () => {
    const where = (s: RunState) => uniques(s).map((e) => `${e.def}@${e.floor}:${e.pos.x},${e.pos.y}`).sort();
    expect(where(buildAll(5, 'up'))).toEqual(where(buildAll(5, 'down')));
    expect(where(buildAll(5, 'down'))).toEqual(where(buildAll(5, 'down')));
  });

  it('puts none on a run without monsters', () => {
    const state = createRun({ party: [HERO], forks: {}, monsters: false }, 2);
    for (let d = 1; d <= depthOf(state); d++) ensureFloor(state, `d${d}`);
    expect(uniques(state)).toHaveLength(0);
  });

  it('marks the boss group so sleeping logic can leave it alone', () => {
    const state = buildAll(4);
    const boss = uniques(state)[0] as ActorEntity;
    const spawns = Object.values(state.entities)
      .filter((e) => e.monster !== undefined)
      .map((e) => ({ def: e.def, ...(e.monster?.groupId === undefined ? {} : { monster: { groupId: e.monster.groupId } }) }));
    expect(isBossGroup(spawns, boss.monster?.groupId)).toBe(true);
    expect(isBossGroup(spawns, undefined)).toBe(false);
  });
});

describe('at most once per run', () => {
  it('no spawn pool draws a unique, at any Danger, with or without an ecology', () => {
    for (let danger = 1; danger <= 30; danger += 0.5) {
      expect(monstersForDanger(danger).filter((m) => m.unique === true)).toEqual([]);
      for (const id of BOSSES) expect(monsterWeightAt(MONSTERS.get(id), danger)).toBe(0);
    }
  });

  it('respawn waves and the deep surge never add one', () => {
    for (const seed of [1, 2, 3]) {
      const state = buildAll(seed);
      const before = uniques(state).length;
      const depth = depthOf(state);
      for (let d = 1; d <= depth; d++) {
        const id = `d${d}`;
        const arrival = stairsOn(state, id, 'up')?.pos ?? { x: 1, y: 1 };
        for (let wave = 1; wave <= 4; wave++) {
          respawnFloor(state, id, arrival, wave);
          surgeFloor(state, id, arrival, wave + 4);
        }
      }
      expect(uniques(state)).toHaveLength(before);
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('the invariant reports a duplicate', () => {
    const state = createRun({ party: [HERO], floorText: ['#######', '#@....#', '#.....#', '#######'], depth: 1 }, 1);
    spawnMonster(state, 'monster.vigil_keeper', 'd1', { x: 4, y: 1 });
    expect(checkInvariants(state)).toEqual([]);
    spawnMonster(state, 'monster.vigil_keeper', 'd1', { x: 5, y: 2 });
    expect(checkInvariants(state).join('\n')).toMatch(/combat\.uniques.*stands twice/);
  });
});

describe('sighting, kills and text', () => {
  function arena(def: string) {
    const state = createRun({ party: [HERO], floorText: ['#########', '#@......#', '#.......#', '#########'], depth: 1 }, 1);
    const hero = getEntity(state, state.party[0] as number) as ActorEntity;
    const boss = spawnMonster(state, def, 'd1', { x: 5, y: 1 }) as ActorEntity;
    return { state, hero, boss };
  }

  it('discovers the entry on first sighting, once, and records the kill', () => {
    const { state, boss } = arena('monster.foreman_dunmarrow');
    let codex = CODEX_TRACKER.init();
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      for (const event of step(state, [])) {
        codex = CODEX_TRACKER.reduce(codex, event);
        if (event.type === 'monsterSighted') seen.push(describeEvent(event, (id) => String(id)).text);
      }
    }
    expect(codex['monster.foreman_dunmarrow']).toContain('seen');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/Foreman Dunmarrow, a named foe that keeps its post\./);
    expect(seen[0]).not.toMatch(/\bthe foreman\b/i);
    // Kill it: the died line is the proper name, and the kill is recorded.
    boss.actor.hp = 1;
    let line = '';
    for (let i = 0; i < 60 && getFloor(state, 'd1').entities.includes(boss.id); i++) {
      for (const event of step(state, [])) {
        codex = CODEX_TRACKER.reduce(codex, event);
        if (event.type === 'died' && event.def === boss.def) line = describeEvent(event, (id) => String(id)).text;
      }
    }
    expect(line).toMatch(/^Foreman Dunmarrow, a mini-boss, dies/);
    expect(codex['monster.foreman_dunmarrow']).toContain('killed');
  });
});

describe('how they fight', () => {
  const room = ['###########', '#@........#', '#.........#', '#.........#', '###########'];
  function setup(boss: string, others: string[]) {
    const state = createRun({ party: [HERO], floorText: room, depth: 1 }, 7);
    const hero = getEntity(state, state.party[0] as number) as ActorEntity;
    hero.ai?.rules?.splice(0, hero.ai.rules.length, { condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true });
    if (hero.ai !== undefined) delete hero.ai.tactics;
    const b = spawnMonster(state, boss, 'd1', { x: 8, y: 2 }) as ActorEntity;
    const rest = others.map((d, i) => spawnMonster(state, d, 'd1', { x: 8, y: 1 + i * 2 }) as ActorEntity);
    return { state, hero, b, rest };
  }

  it('Gran Hollowmoss mends a hurt guard and spends MP', () => {
    const { state, b, rest } = setup('monster.gran_hollowmoss', ['monster.mossling']);
    const guard = rest[0] as ActorEntity;
    guard.actor.hp = 1;
    const mp = b.actor.mp;
    const events: string[] = [];
    for (let i = 0; i < 12; i++) for (const e of step(state, [])) if (e.type === 'abilityUsed' && e.actor === b.id) events.push(e.ability);
    expect(events).toContain('ability.m_moss_pack');
    expect(b.actor.mp).toBeLessThan(mp as number);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Dunmarrow charges and hits harder than a pickman; the Vigil-Keeper leaves no corpse', () => {
    expect(MONSTERS.get('monster.foreman_dunmarrow').stats.damage).toBeGreaterThan(MONSTERS.get('monster.delver_pickman').stats.damage);
    const { state, hero, b } = setup('monster.foreman_dunmarrow', []);
    const hp = hero.actor.hp;
    for (let i = 0; i < 14; i++) step(state, []);
    expect(hero.actor.hp).toBeLessThan(hp);
    expect(b.actor.hp).toBeGreaterThan(0);
    expect(MONSTERS.get('monster.vigil_keeper').tags).toContain('undead');
    expect(monsterLeavesCorpse(MONSTERS.get('monster.vigil_keeper'))).toBe(false);
  });
});
