import { describe, expect, it } from 'vitest';
import { chooseRule, createRun, getEntity, spawnMonster, step } from '../../src/sim';
import type { AiActor, RunState } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { chooseTarget, enemyKind } from '../../src/sim/combat/focus';

const HALL = ['############', '#..........#', '#@.........#', '#..........#', '############'];
function scene(classId: string): { state: RunState; hero: AiActor } {
  const talents: Record<string, number> = classId === 'class.lorekeeper' ? {
    'talent.lorekeeper_steady_gaze': 3, 'talent.lorekeeper_frailty': 1, 'talent.lorekeeper_hush': 1,
  } : classId === 'class.runeward' ? {
    'talent.runeward_deep_well': 3, 'talent.runeward_steady_hand': 1, 'talent.runeward_null_circle': 1,
  } : {
    'talent.vanguard_heavy_hands': 3, 'talent.vanguard_brutal_precision': 1, 'talent.vanguard_overpower': 1,
  };
  const state = createRun({ party: [{ name: 'Hero', classId, raceId: 'race.human', talents, tactics: { focus: 'tactic.casters' } }], floorText: HALL, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  hero.pos = { x: 2, y: 2 };
  return { state, hero };
}
const foe = (state: RunState, def: string, x: number, y: number) => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const options = (state: RunState, hero: AiActor, id: string) => candidatesOf({ state, actor: hero }).filter((c) => c.def.id === id);

describe('hatch casters', () => {
  it('classifies a nurse as a caster without making it ranged, and leaves melee alone', () => {
    const { state } = scene('class.vanguard');
    expect(enemyKind(foe(state, 'monster.husk_nurse', 5, 2))).toEqual({ caster: true, ranged: false });
    expect(enemyKind(foe(state, 'monster.gloam_rat', 6, 2))).toEqual({ caster: false, ranged: false });
  });

  it('still classifies a nurse as a caster while hatch is on cooldown', () => {
    const { state } = scene('class.vanguard');
    const nurse = foe(state, 'monster.husk_nurse', 5, 2);
    nurse.actor.cooldowns = { 'ability.m_hatch': 5 };
    expect(enemyKind(nurse)).toEqual({ caster: true, ranged: false });
  });

  it('focuses the nurse over a weaker melee enemy', () => {
    const { state, hero } = scene('class.vanguard');
    const rat = foe(state, 'monster.gloam_rat', 3, 1);
    const nurse = foe(state, 'monster.husk_nurse', 3, 2);
    rat.actor.hp = 1;
    expect(chooseTarget({ state, actor: hero }, [rat, nurse])?.target.id).toBe(nurse.id);
  });

  it('chooses Hush and silences the nurse', () => {
    const { state, hero } = scene('class.lorekeeper');
    const nurse = foe(state, 'monster.husk_nurse', 5, 2);
    if (nurse.stats !== undefined) nurse.stats.base.statusResist = 0;
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.request).toMatchObject({ id: 'cast', ability: 'ability.hush', target: nurse.id });
    step(state, [], { decide: ({ actor }) => actor.id === hero.id ? { id: 'cast', ability: 'ability.hush', target: nurse.id } : { id: 'wait' } });
    expect(nurse.stats?.statuses.some((s) => s.status === 'status.silenced')).toBe(true);
  });

  it('offers Null Circle for a lone nurse', () => {
    const { state, hero } = scene('class.runeward');
    const nurse = foe(state, 'monster.husk_nurse', 5, 2);
    expect(options(state, hero, 'ability.null_circle').map((c) => c.primary?.id)).toContain(nurse.id);
  });

  it('offers Overpower for an adjacent nurse with no wounded ally', () => {
    const { state, hero } = scene('class.vanguard');
    const nurse = foe(state, 'monster.husk_nurse', 3, 2);
    expect(options(state, hero, 'ability.vanguard_overpower').map((c) => c.primary?.id)).toContain(nurse.id);
  });
});
