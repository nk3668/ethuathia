/**
 * ETH-201: Lay of the Land (the stairs reveal and the explore bias) and the Trailblazer role.
 */
import { describe, expect, it } from 'vitest';
import { ROLE_TRAILBLAZER, TACTICS, tacticFitProblem, TALENTS, TALENT_OUTRIDER_LAY_OF_THE_LAND } from '../../src/content';
import { checkInvariants, createRun, ensureFloor, getEntity, getFloor, getMemory, knownStairs, moveEntity, newItem, placeItem, snapshot, spawnMonster, step, waitDecide } from '../../src/sim';
import type { ActionRequest, AiActor, EntityId, RunConfig, RunState } from '../../src/sim';
import { revealStairsDown } from '../../src/sim/floors/revealStairs';
import { aiPathGrid } from '../../src/sim/ai/navigate';
import { hintedGoals } from '../../src/sim/ai/stairsHint';
import { FRONT, PATHFINDER_BASE, rider } from '../setup/outriderFixtures';

describe('Lay of the Land', () => {
  const LAY = { ...PATHFINDER_BASE, [TALENT_OUTRIDER_LAY_OF_THE_LAND.id]: 1 };
  const D1 = ['#########', '#@.....>#', '#########'];
  const D2 = ['#########', '#<..+..>#', '#########'];
  const D3 = ['#####', '#<.>#', '#####'];

  function descend(talents: Record<string, number> | undefined): { state: RunState; hero: AiActor } {
    const config: RunConfig = { party: [rider('Rid', FRONT, talents)], depth: 3, floorTexts: [D1, D2, D3] };
    const state = createRun(config, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    moveEntity(state, hero.id, 'd1', { x: 7, y: 1 });
    const action: ActionRequest = { id: 'stairs', dir: 'down' };
    step(state, [{ type: 'playerAction', actor: hero.id, action }], { decide: waitDecide });
    return { state, hero };
  }
  const remembered = (state: RunState, floor: string) => {
    const memory = getMemory(state, floor);
    return { terrain: [...memory.terrain.cells].map((c, i) => (c === 0 ? -1 : i)).filter((i) => i >= 0), features: Object.keys(memory.features).map(Number) };
  };

  it('shows exactly the stairs down on arrival, and a party without it learns nothing extra', () => {
    const without = descend(undefined);
    const withLay = descend(LAY);
    expect(withLay.hero.floor).toBe('d2');
    expect(knownStairs(without.state, 'd2', 'down')).toBeNull();
    expect(knownStairs(withLay.state, 'd2', 'down')).toEqual({ x: 7, y: 1 });
    const a = remembered(without.state, 'd2');
    const b = remembered(withLay.state, 'd2');
    const stairsTile = 1 * 9 + 7;
    expect(b.terrain.filter((i) => !a.terrain.includes(i))).toEqual([stairsTile]);
    expect(b.features.filter((i) => !a.features.includes(i))).toEqual([stairsTile]);
    expect(a.terrain.every((i) => b.terrain.includes(i))).toBe(true);
    expect(checkInvariants(withLay.state)).toEqual([]);
  });

  it('does nothing on the bottom floor, and shows the same stairs only once', () => {
    const { state, hero } = descend(LAY);
    expect(revealStairsDown(state, 'd2')).toBeNull();
    moveEntity(state, hero.id, 'd2', { x: 7, y: 1 });
    const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'stairs', dir: 'down' } }], { decide: waitDecide });
    expect(hero.floor).toBe('d3');
    expect(events.filter((e) => e.type === 'stairsRevealed')).toHaveLength(0);
    expect(knownStairs(state, 'd3', 'down')).toBeNull();
    expect(revealStairsDown(state, 'd3')).toBeNull();
  });

  it('narrows exploration to the frontier nearest the stairs only while they are known and out of reach', () => {
    const withLay = descend(LAY);
    const ctx = { state: withLay.state, actor: withLay.hero };
    const paths = aiPathGrid(ctx);
    const near = { x: 3, y: 1 };
    const far = { x: 1, y: 1 };
    // Stairs known (x 7) but not reachable through remembered ground (the door is shut): head for the nearer goal.
    expect(hintedGoals(ctx, paths, [far, near])).toEqual([near]);
    // With no talent in the party, or no stairs known, the goals are untouched.
    const without = descend(undefined);
    const wctx = { state: without.state, actor: without.hero };
    expect(hintedGoals(wctx, aiPathGrid(wctx), [far, near])).toEqual([far, near]);
  });
});

describe('the Trailblazer role', () => {
  it('is Outrider only and needs Lay of the Land', () => {
    expect(TACTICS.has(ROLE_TRAILBLAZER.id)).toBe(true);
    expect(ROLE_TRAILBLAZER.requires?.classes).toEqual(['class.outrider']);
    expect(tacticFitProblem(ROLE_TRAILBLAZER, { classId: 'class.outrider' })?.reason).toBe('needsTalent');
    expect(tacticFitProblem(ROLE_TRAILBLAZER, { classId: 'class.outrider', talents: { [TALENT_OUTRIDER_LAY_OF_THE_LAND.id]: 1 } })).toBeNull();
    expect(tacticFitProblem(ROLE_TRAILBLAZER, { classId: 'class.vanguard' })?.reason).toBe('wrongClass');
    expect(TALENTS.get(TALENT_OUTRIDER_LAY_OF_THE_LAND.id).grants.some((g) => g.kind === 'tactic' && g.tactic === ROLE_TRAILBLAZER.id)).toBe(true);
  });

  it('is a Scout that may range 4 times the leash, and the plain Scout stays at 2', () => {
    const factor = (rows: typeof ROLE_TRAILBLAZER.rows) => (rows ?? []).find((r) => r.action.id === 'act.scout_ahead')?.action.params;
    expect(factor(ROLE_TRAILBLAZER.rows)).toEqual({ factor: 4 });
    expect(factor(TACTICS.get('tactic.scout').rows)).toBeUndefined();
  });
});

describe('Lay of the Land: floor 1, reachable stairs and secrecy', () => {
  const LAY = { ...PATHFINDER_BASE, [TALENT_OUTRIDER_LAY_OF_THE_LAND.id]: 1 };
  const LONG = ['#'.repeat(40), `#@${'.'.repeat(36)}>#`, '#'.repeat(40)];

  it('shows the stairs down on floor 1 at the start of the run, and only for a holder', () => {
    const start = (talents: Record<string, number> | undefined) => createRun({ party: [rider('Rid', FRONT, talents)], depth: 2, floorTexts: [LONG, ['#####', '#<.>#', '#####']] }, 1);
    expect(knownStairs(start(undefined), 'd1', 'down')).toBeNull();
    const withLay = start(LAY);
    expect(knownStairs(withLay, 'd1', 'down')).toEqual({ x: 38, y: 1 });
    expect(checkInvariants(withLay)).toEqual([]);
  });

  it('leaves the frontier alone when the stairs can already be walked to', () => {
    const state = createRun({ party: [rider('Rid', FRONT, LAY)], depth: 2, floorTexts: [LONG, ['#####', '#<.>#', '#####']] }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    const memory = getMemory(state, 'd1').terrain.cells;
    const terrain = getFloor(state, 'd1').terrain.cells;
    for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
    const ctx = { state, actor: hero };
    expect(knownStairs(state, 'd1', 'down')).toEqual({ x: 38, y: 1 });
    const goals = [{ x: 2, y: 1 }, { x: 30, y: 1 }];
    expect(hintedGoals(ctx, aiPathGrid(ctx), goals)).toEqual(goals);
  });

  it('shows nothing but the stairs tile: not the item, the monster or anything else on the next floor', () => {
    const run = (talents: Record<string, number> | undefined) => {
      const D2 = ['#########', '#<..+..>#', '#########'];
      const state = createRun({ party: [rider('Rid', FRONT, talents)], depth: 3, floorTexts: [['#########', '#@.....>#', '#########'], D2, ['#####', '#<.>#', '#####']] }, 1);
      const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
      ensureFloor(state, 'd2');
      placeItem(state, 'd2', { x: 5, y: 1 }, newItem('item.ashwood_staff'));
      spawnMonster(state, 'monster.gloam_rat', 'd2', { x: 6, y: 1 });
      moveEntity(state, hero.id, 'd1', { x: 7, y: 1 });
      step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'stairs', dir: 'down' } }], { decide: waitDecide });
      return { state, memory: getMemory(state, 'd2'), seen: JSON.stringify(snapshot(state)) };
    };
    const without = run(undefined);
    const withLay = run(LAY);
    expect(withLay.seen).not.toContain('gloam_rat');
    expect(withLay.seen).not.toContain('ashwood_staff');
    expect(Object.keys(withLay.memory.features).filter((k) => !(k in without.memory.features))).toEqual(['16']);
    expect(Object.keys(withLay.memory.features)).toHaveLength(Object.keys(without.memory.features).length + 1);
  });
});
