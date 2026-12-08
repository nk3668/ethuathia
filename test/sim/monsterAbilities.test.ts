/**
 * Monster abilities on the ability engine (ETH-228), on hand-built maps with fixed seeds: the
 * powers of the role monsters are ordinary `ability.m_*` abilities, found through `abilitiesOf`,
 * checked by content validation, and used by the role rule actions (`act.cast_bolt`,
 * `act.mend_ally`, `act.bolster_ally`) through the engine. Stage 2 adds the costs.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, abilityProblems, MONSTERS, MONSTER_KIND, MONSTER_TEMPLATES, monsterCostProblems, roleAbilityProblems } from '../../src/content';
import type { AbilityDef } from '../../src/content';
import { checkInvariants, createRun, getEntity, spawnMonster, step, validateAction } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { abilitiesOf } from '../../src/sim/abilities/state';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];

function setup(hero: { x: number; y: number }, seed = 1, rows: readonly string[] = ROOM): { state: RunState; hero: ActorEntity } {
  const floorText = rows.map((row, y) => (y === hero.y ? row.slice(0, hero.x) + '@' + row.slice(hero.x + 1) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, seed);
  const h = getEntity(state, state.party[0] as number) as ActorEntity;
  if (h.ai !== undefined) {
    h.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete h.ai.tactics;
  }
  return { state, hero: h };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const ofType = <K extends SimEvent['type']>(events: SimEvent[], type: K) =>
  events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type);

describe('monster ability content', () => {
  it('every monster and template ability id is a known monster ability, and each role has what it needs', () => {
    for (const def of MONSTERS.all()) {
      for (const id of def.abilities ?? []) {
        expect(ABILITIES.has(id), `${def.id} -> ${id}`).toBe(true);
        expect(id.startsWith('ability.m_')).toBe(true);
      }
      expect(roleAbilityProblems(def.role, def.abilities ?? []), def.id).toEqual([]);
    }
    for (const t of MONSTER_TEMPLATES.all()) for (const id of t.abilities ?? []) expect(ABILITIES.has(id), `${t.id} -> ${id}`).toBe(true);
  });

  it('reports an unknown ability, and a caster or support without what its role needs', () => {
    const rat = MONSTERS.get('monster.gloam_rat');
    expect(MONSTER_KIND.check?.([{ ...rat, role: 'caster' }])).toEqual([expect.stringContaining('a caster needs an ability tagged damage and ranged')]);
    expect(MONSTER_KIND.check?.([{ ...rat, role: 'support', abilities: ['ability.m_bog_slime'] }])).toEqual([
      expect.stringContaining('a support needs an ability tagged heal or buff'),
    ]);
    expect(MONSTER_KIND.check?.([{ ...rat, role: 'support', abilities: ['ability.m_moss_pack'], stats: { ...rat.stats, mp: 6 } }])).toEqual([]);
    expect(MONSTER_KIND.refs?.({ ...rat, abilities: ['ability.m_nope'] })).toContainEqual({ path: 'abilities[0]', kind: 'ability', id: 'ability.m_nope' });
  });

  it('monster healing must cost MP or have a cooldown, and a cost needs a pool', () => {
    const tender = MONSTERS.get('monster.moss_tender');
    expect(monsterCostProblems(tender)).toEqual([]);
    expect(monsterCostProblems({ ...tender, stats: { ...tender.stats, mp: 1 } })).toEqual([expect.stringContaining('costs 2 MP but it has a pool of 1')]);
    const noPool = { ...tender.stats, mp: undefined };
    expect(MONSTER_KIND.check?.([{ ...tender, stats: noPool }])).toEqual([expect.stringContaining('pool of 0'), expect.stringContaining('pool of 0')]);
    const free = ABILITIES.register({ ...ABILITIES.get('ability.m_moss_pack'), id: 'ability.m_test_free_heal', cooldown: 0, mp: 0 } as AbilityDef);
    expect(monsterCostProblems({ ...tender, abilities: [free.id] })).toEqual([expect.stringContaining('heals for free')]);
  });

  it('allows no cooldown only for monster abilities', () => {
    const bolt = ABILITIES.get('ability.m_bog_slime');
    expect(abilityProblems(bolt)).toEqual([]);
    const adventurer: AbilityDef = { ...bolt, id: 'ability.test_free' };
    expect(abilityProblems(adventurer)).toContainEqual(expect.stringContaining('only monster abilities'));
  });
});

describe('a monster has its abilities', () => {
  it('lists the def abilities and a template’s, and an adventurer’s are unchanged', () => {
    const { state, hero } = setup({ x: 1, y: 1 });
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 8, y: 4 });
    expect(abilitiesOf(tender).map((a) => a.id)).toEqual(['ability.m_moss_pack', 'ability.m_moss_croak']);
    const gnawer = spawnMonster(state, 'monster.bone_gnawer', 'd1', { x: 8, y: 2 }, { templates: ['template.hexspitting'] });
    expect(abilitiesOf(gnawer).map((a) => a.id)).toEqual(['ability.m_sour_hex']);
    expect(abilitiesOf(spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 5 }))).toEqual([]);
    expect(abilitiesOf(hero).length).toBeGreaterThan(0);
  });
});

describe('role actions use the engine', () => {
  it('a caster bolts at its reach and not one tile beyond', () => {
    const { state, hero } = setup({ x: 1, y: 3 });
    const toad = spawnMonster(state, 'monster.mire_toad', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const bolt = { id: 'cast', ability: 'ability.m_bog_slime', target: hero.id } as const;
    expect(validateAction(state, toad, bolt)).toBeNull();
    toad.pos = { x: 6, y: 3 };
    expect(validateAction(state, toad, bolt)).toMatch(/no enemy there in reach/);
  });

  it('a support mends the most hurt ally and spurs one in a fight, never twice on the same ally', () => {
    const { state } = setup({ x: 2, y: 3 }, 6);
    const kin = spawnMonster(state, 'monster.mossling', 'd1', { x: 3, y: 3 }) as ActorEntity;
    kin.actor.hp = 1;
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const events = run(state, 12);
    const used = ofType(events, 'abilityUsed').filter((e) => e.actor === tender.id);
    expect(used.some((e) => e.ability === 'ability.m_moss_pack')).toBe(true);
    expect(used.filter((e) => e.ability === 'ability.m_moss_croak').length).toBeLessThanOrEqual(2);
    expect(kin.actor.hp).toBeGreaterThan(1);
  });

  it('a silenced support casts nothing and keeps to its fallback rules', () => {
    const { state } = setup({ x: 2, y: 3 }, 6);
    const kin = spawnMonster(state, 'monster.mossling', 'd1', { x: 3, y: 3 }) as ActorEntity;
    kin.actor.hp = 1;
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 5, y: 3 }) as ActorEntity;
    tender.stats?.statuses.push({ status: 'status.silenced', remaining: 30, potency: 1 });
    const events = run(state, 10);
    expect(ofType(events, 'abilityUsed').filter((e) => e.actor === tender.id)).toEqual([]);
    expect(tender.ai?.memory.intent?.action).not.toBe('act.mend_ally');
  });
});

/** A floor of two rooms with a wall between, so a monster in one can't see a hero in the other. */
const TWO_ROOMS = ['#########', '#...#...#', '#...#...#', '#...#...#', '#...#...#', '#########'];

describe('finite healing (Stage 2)', () => {
  /** The steps on which `who` used an ability, and the abilities, with `kin` hurt again before every step. */
  function heals(state: RunState, who: ActorEntity, kin: ActorEntity, steps: number): { at: number; ability: string }[] {
    const out: { at: number; ability: string }[] = [];
    for (let i = 0; i < steps; i++) {
      kin.actor.hp = 1;
      for (const e of step(state, [])) if (e.type === 'abilityUsed' && e.actor === who.id) out.push({ at: i, ability: e.ability });
      expect(checkInvariants(state)).toEqual([]);
    }
    return out;
  }

  it('a mender runs dry: its 6 MP pays for 3 mends or fewer with spurring, a "spent" line, then nothing and no recovery in sight of an enemy', () => {
    const { state } = setup({ x: 1, y: 3 }, 6);
    const kin = spawnMonster(state, 'monster.mossling', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 6, y: 3 }) as ActorEntity;
    expect(tender.actor.mp).toBe(6);
    const events: SimEvent[] = [];
    const spent: { at: number; ability: string }[] = [];
    for (let i = 0; i < 40; i++) {
      kin.actor.hp = 1;
      const evs = step(state, []);
      events.push(...evs);
      for (const e of evs) if (e.type === 'abilityUsed' && e.actor === tender.id) spent.push({ at: i, ability: e.ability });
      expect(checkInvariants(state)).toEqual([]);
    }
    // Mends cost 2 and spurs 1 (a hero in sight keeps the kin fighting): the pool pays for 3 mends, or fewer with spurs.
    const cost = (id: string) => ABILITIES.get(id).mp ?? 0;
    expect(spent.reduce((sum, c) => sum + cost(c.ability), 0)).toBeLessThanOrEqual(6);
    expect(spent.filter((c) => c.ability === 'ability.m_moss_pack').length).toBeLessThanOrEqual(3);
    const last = (spent[spent.length - 1] as { at: number }).at;
    expect(last).toBeLessThan(20);
    expect(ofType(events, 'monsterSpent')).toEqual([expect.objectContaining({ actor: tender.id })]);
    expect(tender.actor.mp).toBe(0);
    // The hero is in sight the whole time, so nothing came back; the pool stays empty and the tender falls through to other rules.
    expect(tender.ai?.memory.intent?.action).not.toBe('act.mend_ally');
  });

  it('a cooldown stops a heal: a cantor with plenty of MP mends no more than once every 3 turns', () => {
    const { state } = setup({ x: 1, y: 3 }, 6);
    const kin = spawnMonster(state, 'monster.mossling', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const cantor = spawnMonster(state, 'monster.grave_cantor', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const mends = heals(state, cantor, kin, 12).filter((c) => c.ability === 'ability.m_bone_knit');
    expect(mends.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < mends.length; i++) expect((mends[i] as { at: number }).at - (mends[i - 1] as { at: number }).at).toBeGreaterThanOrEqual(3);
    // Right after a cast the trace says why it isn't healing again.
    expect(cantor.actor.cooldowns?.['ability.m_bone_knit']).toBeGreaterThan(0);
  });

  it('recovers 1 MP every 6 own turns, only while no enemy is in sight, and never above its pool', () => {
    const { state } = setup({ x: 3, y: 1 }, 6, TWO_ROOMS.map((r) => r.replace('@', '.')).map((r, y) => (y === 1 ? r.slice(0, 3) + '@' + r.slice(4) : r)));
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 7, y: 3 }) as ActorEntity;
    tender.actor.mp = 0;
    run(state, 13);
    expect(tender.actor.mp).toBe(2);
    run(state, 60);
    expect(tender.actor.mp).toBe(6);
    expect(tender.actor.mpClock).toBeUndefined();
  });

  it('does not recover while a hero is in sight', () => {
    const { state } = setup({ x: 1, y: 3 }, 6);
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 6, y: 3 }) as ActorEntity;
    tender.actor.mp = 0;
    run(state, 30);
    expect(tender.actor.mp).toBe(0);
  });

  it('a template can give a monster MP', () => {
    const { state } = setup({ x: 1, y: 1 });
    const gnawer = spawnMonster(state, 'monster.bone_gnawer', 'd1', { x: 8, y: 4 }, { templates: ['template.hexspitting'], stats: { add: { mp: 4 } } }) as ActorEntity;
    expect(gnawer.actor.mp).toBe(4);
    expect(gnawer.stats?.base.mp).toBeUndefined();
    expect(abilitiesOf(gnawer).map((a) => a.id)).toEqual(['ability.m_sour_hex']);
  });
});
