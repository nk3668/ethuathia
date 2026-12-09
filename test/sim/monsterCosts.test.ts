/**
 * The costs of monster abilities (ETH-228 Stage 2), second pass: the "spent" line when the heal
 * goes out of reach, the 49 -> 50 migration, a save round trip mid-cooldown, template and class
 * content checks, and the trace notes of a support that can't cast.
 */
import { describe, expect, it } from 'vitest';
import { CLASS_KIND, defineAbility, defineMonsterTemplate, MONSTER_TEMPLATE_KIND, MONSTERS, TALENT_KIND } from '../../src/content';
import type { MonsterTemplateDef } from '../../src/content';
import { createRun, deserialize, getEntity, serialize, spawnMonster, STATE_VERSION, stateHash, step } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { healLostTo, noteSpent } from '../../src/sim/abilities/spent';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];

function setup(heroAt: { x: number; y: number }, seed = 1): RunState {
  const floorText = ROOM.map((row, y) => (y === heroAt.y ? row.slice(0, heroAt.x) + '@' + row.slice(heroAt.x + 1) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, seed);
  const h = getEntity(state, state.party[0] as number) as ActorEntity;
  if (h.ai !== undefined) {
    h.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete h.ai.tactics;
  }
  return state;
}

describe('the spent line', () => {
  it('appears when a cast takes a Moss tender below the cost of its heal: bolster once, mend twice, and 1 MP is left', () => {
    const state = setup({ x: 1, y: 3 });
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const events: SimEvent[] = [];
    const emit = (e: unknown) => events.push({ ...(e as SimEvent), turn: 0 });
    const pay = (cost: number) => {
      tender.actor.mp -= cost;
      return healLostTo(state, tender, cost);
    };
    expect(tender.actor.mp).toBe(6);
    expect(pay(1)).toBeNull(); // bolster: 5 left
    expect(pay(2)).toBeNull(); // mend: 3 left
    expect(pay(2)).toBe('ability.m_moss_pack'); // mend: 1 left, one short of another
    tender.actor.mp = 3;
    tender.actor.mp -= 2;
    noteSpent(state, tender, 2, emit as never);
    expect(events).toEqual([expect.objectContaining({ type: 'monsterSpent', actor: tender.id, ability: 'ability.m_moss_pack' })]);
    // Already below the cost: a bolster of the last point says nothing more.
    tender.actor.mp = 1;
    tender.actor.mp -= 1;
    expect(healLostTo(state, tender, 1)).toBeNull();
  });
});

describe('migrating a version 49 state', () => {
  /** A state as main wrote it: no MP pool on monsters. */
  function oldState(): { text: string; tenderId: number; deadId: number } {
    const state = setup({ x: 1, y: 3 });
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const dead = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 7, y: 3 }) as ActorEntity;
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 3 }) as ActorEntity;
    for (const e of [tender, dead]) {
      delete (e.stats as { base: Record<string, number> }).base.mp;
      e.actor.mp = 0;
    }
    dead.actor.hp = 0;
    expect(rat.actor.mp).toBe(0);
    const raw = JSON.parse(serialize(state)) as { version: number };
    raw.version = 49;
    return { text: JSON.stringify(raw), tenderId: tender.id, deadId: dead.id };
  }

  it('gives a living support its pool, full, and bumps the version', () => {
    const { text, tenderId, deadId } = oldState();
    const state = deserialize(text);
    // 49 -> 50 -> 51 (ETH-229) -> 52 (ETH-042) -> 53 (ETH-097).
    expect(state.version).toBe(STATE_VERSION);
    const tender = getEntity(state, tenderId) as ActorEntity;
    expect(tender.stats?.base.mp).toBe(MONSTERS.get('monster.moss_tender').stats.mp);
    expect(tender.actor.mp).toBe(6);
    const dead = getEntity(state, deadId) as ActorEntity;
    expect(dead.stats?.base.mp).toBeUndefined();
    expect(dead.actor.mp).toBe(0);
  });

  it('refuses a state two versions behind', () => {
    const raw = JSON.parse(oldState().text) as { version: number };
    raw.version = 48;
    expect(() => deserialize(JSON.stringify(raw))).toThrow(/version 48/);
  });
});

describe('a save round trip', () => {
  it('keeps a monster mid-cooldown with partial MP and a running MP clock, and the run carries on the same', () => {
    const a = setup({ x: 1, y: 3 }, 5);
    const tender = spawnMonster(a, 'monster.moss_tender', 'd1', { x: 8, y: 4 }) as ActorEntity;
    tender.actor.mp = 3;
    tender.actor.mpClock = 4;
    tender.actor.cooldowns = { 'ability.m_moss_pack': 2 };
    const b = deserialize(serialize(a));
    expect(b).toStrictEqual(a);
    const back = getEntity(b, tender.id) as ActorEntity;
    expect([back.actor.mp, back.actor.mpClock, back.actor.cooldowns]).toEqual([3, 4, { 'ability.m_moss_pack': 2 }]);
    for (let i = 0; i < 25; i++) {
      step(a, []);
      step(b, []);
    }
    expect(stateHash(b)).toBe(stateHash(a));
  });
});

describe('content checks for monster abilities', () => {
  it('a template that adds a free heal, or an MP cost no fitting monster can pay, is reported; a fitting one passes', () => {
    defineAbility({
      id: 'ability.m_test_free_mend', name: 'Free mend', description: 'x', hint: 'x', tags: ['monster'], abilityTags: ['heal'], target: 'ally', range: 3, cooldown: 0,
      effects: [{ effect: { kind: 'heal', amount: 2, to: 'other' } }], useWhen: [[{ kind: 'hpBelow', percent: 100 }]],
    });
    defineAbility({
      id: 'ability.m_test_dear_mend', name: 'Dear mend', description: 'x', hint: 'x', tags: ['monster'], abilityTags: ['heal'], target: 'ally', range: 3, cooldown: 2, mp: 5,
      effects: [{ effect: { kind: 'heal', amount: 2, to: 'other' } }], useWhen: [[{ kind: 'hpBelow', percent: 100 }]],
    });
    const base: MonsterTemplateDef = {
      id: 'template.test_free', name: 'x', description: 'x', hint: 'x', tags: [], prefix: 'Gratis', threatMul: 1, lootTier: 0, weight: 1,
      role: 'support', abilities: ['ability.m_test_free_mend'],
    } as MonsterTemplateDef;
    expect(MONSTER_TEMPLATE_KIND.check?.([base])).toEqual([expect.stringContaining('heals for free')]);
    const dear = { ...base, id: 'template.test_dear', abilities: ['ability.m_test_dear_mend'], families: ['undead'] } as MonsterTemplateDef;
    const problems = MONSTER_TEMPLATE_KIND.check?.([dear]) ?? [];
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((p) => p.includes('costs 5 MP'))).toBe(true);
    // Giving every monster it fits enough MP clears it.
    const funded = { ...dear, id: 'template.test_funded', stats: { add: { mp: 5 } } } as MonsterTemplateDef;
    expect(MONSTER_TEMPLATE_KIND.check?.([funded])).toEqual([]);
    expect(defineMonsterTemplate(funded).id).toBe('template.test_funded');
  });

  it('a class or a talent that holds a monster ability is reported', () => {
    const vanguard = CLASS_KIND.registry.get('class.vanguard');
    const bad = { ...vanguard, abilities: ['ability.m_moss_pack'] } as never;
    expect(CLASS_KIND.check?.([bad])).toContainEqual(expect.stringContaining('ability.m_moss_pack is a monster ability'));
    const talent = TALENT_KIND.registry.all().find((t) => t.grants.some((g) => g.kind === 'ability'));
    expect(talent).toBeDefined();
    const badTalent = { ...talent, grants: [{ kind: 'ability', ability: 'ability.m_bone_knit' }] } as never;
    expect(TALENT_KIND.check?.([badTalent])).toContainEqual(expect.stringContaining('ability.m_bone_knit is a monster ability'));
  });
});

describe('what a support says when it cannot cast', () => {
  /** The detail of `who`'s intent after each of `steps` steps, with `before` run first each step. */
  function details(state: RunState, who: ActorEntity, steps: number, before: () => void): string[] {
    const out: string[] = [];
    for (let i = 0; i < steps; i++) {
      before();
      step(state, []);
      out.push(who.ai?.memory.intent?.detail ?? '');
    }
    return out;
  }

  it('notes the spent heal in its trace, and the spent bolster when nobody is hurt', () => {
    const state = setup({ x: 1, y: 3 });
    const kin = spawnMonster(state, 'monster.mossling', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const hurt = details(state, tender, 6, () => {
      tender.actor.mp = 0;
      kin.actor.hp = 1;
    });
    expect(hurt.some((d) => /no healing now/.test(d))).toBe(true);
    const well = details(state, tender, 6, () => {
      tender.actor.mp = 0;
      kin.actor.hp = 99;
    });
    expect(well.some((d) => /no bolstering now/.test(d))).toBe(true);
  });

  it('names the reason the engine would have chosen, for a cantor with no MP', () => {
    const state = setup({ x: 1, y: 3 });
    const kin = spawnMonster(state, 'monster.mossling', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const cantor = spawnMonster(state, 'monster.grave_cantor', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const seen = details(state, cantor, 6, () => {
      cantor.actor.mp = 0;
      kin.actor.hp = 1;
    });
    expect(seen.some((d) => /no healing now: .*MP/.test(d))).toBe(true);
  });
});
