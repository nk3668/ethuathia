/**
 * ETH-203: a talent's `abilityMod` grant can add effects (a status or a ward) to an ability. They
 * run on the same affected set as the ability's own effects, `perRank` multiplies their turns, and
 * a self-targeted ability's added effect lands on the caster. Test-only talent and abilities.
 */
import { describe, expect, it } from 'vitest';
import { checkContent, defineAbility, defineTalent, defineTalentTree, talentSchema } from '../../src/content';
import { createRun, getEntity, getFloor, getMemory } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const base = { tags: [] as string[], hint: 'Test.', description: 'Test.' };
const SELF = defineAbility({
  ...base,
  id: 'ability.t203_self',
  name: 'Self Test',
  abilityTags: ['buff'],
  target: 'self',
  cooldown: 5,
  effects: [{ effect: { kind: 'heal', amount: 1, to: 'self' } }],
  useWhen: [[{ kind: 'selfHpBelow', percent: 100 }]],
});
const ALLY = defineAbility({
  ...base,
  id: 'ability.t203_ally',
  name: 'Ally Test',
  abilityTags: ['buff'],
  target: 'ally',
  range: 5,
  cooldown: 5,
  effects: [{ effect: { kind: 'heal', amount: 1, to: 'other' } }],
  useWhen: [[{ kind: 'selfHpBelow', percent: 100 }]],
});

const TREE = defineTalentTree({ id: 'talent_tree.t203_add', name: 'Add Test', description: 'Test.', tags: [], classId: 'class.lorekeeper', order: 0 });
const mkTalent = (id: string, column: number, grant: object, maxRank = 2) =>
  defineTalent({
    ...base,
    id: `talent.t203_${id}`,
    name: `T203 ${id}`,
    tree: TREE.id,
    kind: 'passive',
    row: 1,
    column,
    maxRank,
    grants: [grant as never],
  });
const HASTE_SELF = mkTalent('haste_self', 0, {
  kind: 'abilityMod',
  abilities: [SELF.id],
  addEffects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 2, to: 'self' }, perRank: true }],
});
const WARD_ALLY = mkTalent('ward_ally', 1, {
  kind: 'abilityMod',
  abilities: [ALLY.id],
  addEffects: [{ effect: { kind: 'ward', amount: 4, turns: 6, to: 'other' } }],
});

const W = 12;
const wall = '#'.repeat(W);
const ROWS = [wall, `#@@${'.'.repeat(W - 4)}#`, wall];

function build(talents: Record<string, number>): { state: RunState; hero: AiActor; mate: AiActor; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const state = createRun(
    {
      party: [
        { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human', abilities: [SELF.id, ALLY.id], talents },
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      floorText: ROWS,
      depth: 1,
      monsters: false,
    },
    3,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  const mate = getEntity(state, state.party[1] as EntityId) as AiActor;
  hero.pos = { x: 1, y: 1 };
  mate.pos = { x: 2, y: 1 };
  return { state, hero, mate, emit: () => undefined };
}

const has = (e: AiActor, status: string) => e.stats?.statuses.some((s) => s.status === status) === true;
const turnsOf = (e: AiActor, status: string) => e.stats?.statuses.find((s) => s.status === status)?.remaining;

describe('abilityMod addEffects', () => {
  it('the resolver returns the extra effects, multiplying turns by rank when perRank, and none without the talent', () => {
    const one = build({ [HASTE_SELF.id]: 1 });
    expect(resolveAbility(one.state, one.hero, SELF).extraEffects).toMatchObject([{ effect: { status: 'status.hasted', turns: 2 } }]);
    const two = build({ [HASTE_SELF.id]: 2 });
    expect(resolveAbility(two.state, two.hero, SELF).extraEffects).toMatchObject([{ effect: { turns: 4 } }]);
    expect(resolveAbility(two.state, two.hero, ALLY).extraEffects).toEqual([]);
    const none = build({});
    expect(resolveAbility(none.state, none.hero, SELF).extraEffects).toEqual([]);
  });

  it('a self-targeted ability’s added effect lands on the caster, for the ranked turns', () => {
    const { state, hero, mate, emit } = build({ [HASTE_SELF.id]: 2 });
    runCast(state, hero, SELF, undefined, emit);
    expect(has(hero, 'status.hasted')).toBe(true);
    expect(turnsOf(hero, 'status.hasted')).toBeGreaterThanOrEqual(3);
    expect(has(mate, 'status.hasted')).toBe(false);
  });

  it('an ally-targeted ability’s added effect lands on the target, not the caster', () => {
    const { state, hero, mate, emit } = build({ [WARD_ALLY.id]: 1 });
    runCast(state, hero, ALLY, mate, emit);
    expect(has(mate, 'status.warded')).toBe(true);
    expect(has(hero, 'status.warded')).toBe(false);
  });

  it('without the talent nothing is added', () => {
    const { state, hero, emit } = build({});
    runCast(state, hero, SELF, undefined, emit);
    expect(has(hero, 'status.hasted')).toBe(false);
  });

  it('the schema accepts a status or a ward and rejects any other kind or an empty list', () => {
    expect(talentSchema.safeParse(HASTE_SELF).success).toBe(true);
    expect(talentSchema.safeParse(WARD_ALLY).success).toBe(true);
    const bad = (addEffects: unknown[]) => talentSchema.safeParse({ ...HASTE_SELF, grants: [{ kind: 'abilityMod', abilities: [SELF.id], addEffects }] }).success;
    expect(bad([{ effect: { kind: 'heal', amount: 3, to: 'self' } }])).toBe(false);
    expect(bad([])).toBe(false);
  });

  it('an unknown status in addEffects is a content reference problem', () => {
    const broken = { ...HASTE_SELF, id: 'talent.t203_broken', column: 3, grants: [{ kind: 'abilityMod', abilities: [SELF.id], addEffects: [{ effect: { kind: 'applyStatus', status: 'status.nope', turns: 2, to: 'self' } }] }] };
    defineTalent(broken as never);
    expect(checkContent().join('\n')).toContain('status.nope');
  });
});
