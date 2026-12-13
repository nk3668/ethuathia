import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  TALENT_VANGUARD_COMMANDING_VOICE,
  TALENT_VANGUARD_CONCUSSIVE_BASH,
  TALENT_VANGUARD_HOLD_FAST,
  TALENT_VANGUARD_LONG_CAMPAIGN,
  TALENT_VANGUARD_QUARTERMASTER,
  TALENT_VANGUARD_RALLYING_CRY,
  TALENT_VANGUARD_SECOND_BREATH,
  TALENT_VANGUARD_THICK_HIDE,
  defineAbility,
  defineTalent,
  defineTalentTree,
} from '../../src/content';
import {
  checkInvariants,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  groupLabel,
  groupStatParts,
  snapshot,
  spawnMonster,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState, StatPartGroup } from '../../src/sim';
import { abilitiesOf, resolveAbility } from '../../src/sim/abilities/state';
import { scaledEffect } from '../../src/sim/abilities/numbers';
import { interceptFall } from '../../src/sim/abilities/triggers';
import { runEffect } from '../../src/sim/stats/effects';
import { getStat, statValue } from '../../src/sim/stats/getStat';

/** A legal 25-point Warlord build that reaches Hold Fast + Quartermaster + Commanding Voice. */
const WARLORD_BUILD: Record<string, number> = {
  'talent.vanguard_rallying_cry': 1,
  'talent.vanguard_long_campaign': 5,
  'talent.vanguard_hold_fast': 1,
  'talent.vanguard_commanding_voice': 3,
  'talent.vanguard_campaigner': 3,
  'talent.vanguard_battle_orders': 1,
  'talent.vanguard_drillmaster': 3,
  'talent.vanguard_shared_wind': 1,
  'talent.vanguard_warlords_presence': 2,
  'talent.vanguard_quartermaster': 3,
  'talent.vanguard_orders_ring_out': 2,
};

const WIDTH = 20;
const WALL = '#'.repeat(WIDTH);
const HALL = [WALL, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, WALL];

const TEST_TREE = defineTalentTree({
  id: 'talent_tree.outrider_test',
  name: 'Skirmisher Test',
  description: 'Test tree for outrider ability modifiers in sim tests.',
  tags: [],
  classId: 'class.outrider',
  order: 0,
});

const TEST_SAVE = defineAbility({
  id: 'ability.test_talent_save',
  name: 'Test Talent Save',
  description: 'Intercepts lethal damage with extendable radius.',
  hint: 'Test talent save.',
  tags: [],
  abilityTags: ['buff'],
  trigger: 'allyWouldFall',
  radius: 1,
  cooldown: 20,
  intercept: { leaveAt: 1 },
  effects: [{ effect: { kind: 'ward', amount: 4, turns: 2, to: 'other' } }],
});

const TALENT_SAVE_GRANT = defineTalent({
  id: 'talent.test_save_grant',
  name: 'Test Save',
  description: 'Grants Test Talent Save.',
  hint: 'Test save hint.',
  tags: [],
  tree: TEST_TREE.id,
  kind: 'ability',
  row: 1,
  column: 0,
  grants: [{ kind: 'ability', ability: TEST_SAVE.id }],
});

const TALENT_SAVE_RANGE = defineTalent({
  id: 'talent.test_save_range',
  name: 'Wide Save',
  description: 'Increases Test Talent Save reach and potency.',
  hint: 'Test save range hint.',
  tags: [],
  tree: TEST_TREE.id,
  kind: 'upgrade',
  row: 1,
  column: 1,
  maxRank: 2,
  requires: [TALENT_SAVE_GRANT.id],
  grants: [{ kind: 'abilityMod', abilities: [TEST_SAVE.id], radiusByRank: [1, 3] }],
});

function setup(party: Parameters<typeof createRun>[0]['party']): RunState {
  const state = createRun({ party, floorText: HALL, depth: 1, monsters: false }, 7);
  const mem = getMemory(state, 'd1').terrain.cells;
  const cells = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < cells.length; i++) mem[i] = (cells[i] as number) + 1;
  return state;
}

describe('sim talent integration (ETH-088)', () => {
  it('applies self bundles per rank, collapses multi-rank stat parts, and exposes snapshot talents', () => {
    const baseState = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' }]);
    const talentState = setup([
      {
        name: 'Brannoc',
        classId: 'class.vanguard',
        raceId: 'race.human',
        talents: { [TALENT_VANGUARD_THICK_HIDE.id]: 3 },
      },
    ]);
    const plain = getEntity(baseState, baseState.party[0] as EntityId) as ActorEntity;
    const boosted = getEntity(talentState, talentState.party[0] as EntityId) as ActorEntity;

    expect(statValue(talentState, boosted, 'hp')).toBe(statValue(baseState, plain, 'hp') + 9);
    const hpParts = groupStatParts(getStat(talentState, boosted, 'hp').parts).filter(
      (g) => g.source.id === TALENT_VANGUARD_THICK_HIDE.id,
    );
    expect(hpParts).toHaveLength(1);
    expect(hpParts[0]).toMatchObject({ op: 'add', value: 9, count: 3 });
    expect(groupLabel(hpParts[0] as StatPartGroup)).toBe(`${TALENT_VANGUARD_THICK_HIDE.name} ×3`);
    expect(snapshot(talentState).party[0]?.talents).toEqual({ [TALENT_VANGUARD_THICK_HIDE.id]: 3 });
    expect(checkInvariants(talentState)).toEqual([]);
  });

  it('applies party-scope auras to living party members and drops them when the bearer falls', () => {
    const baseState = setup([
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
    ]);
    const auraState = setup([
      {
        name: 'Brannoc',
        classId: 'class.vanguard',
        raceId: 'race.human',
        talents: { [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 3 },
      },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
    ]);
    const miraPlain = getEntity(baseState, baseState.party[1] as EntityId) as ActorEntity;
    const miraAura = getEntity(auraState, auraState.party[1] as EntityId) as ActorEntity;
    expect(statValue(auraState, miraAura, 'hp')).toBe(statValue(baseState, miraPlain, 'hp') + 3);

    // Monsters never receive party-scope auras.
    const rat = spawnMonster(auraState, 'monster.gloam_rat', 'd1', { x: 10, y: 1 }) as ActorEntity;
    const ratBase = spawnMonster(baseState, 'monster.gloam_rat', 'd1', { x: 10, y: 1 }) as ActorEntity;
    expect(statValue(auraState, rat, 'hp')).toBe(statValue(baseState, ratBase, 'hp'));

    // Bearer dying removes their party aura from allies cleanly and clamps surviving vitals.
    const bearer = getEntity(auraState, auraState.party[0] as EntityId) as ActorEntity;
    const expectedMaxHp = statValue(baseState, miraPlain, 'hp');
    expect(miraAura.actor.hp).toBe(expectedMaxHp + 3);
    runEffect({ state: auraState, emit: () => undefined, self: bearer.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    expect(bearer.actor.hp).toBe(0);
    expect(statValue(auraState, miraAura, 'hp')).toBe(expectedMaxHp);
    expect(miraAura.actor.hp).toBe(expectedMaxHp);
    expect(checkInvariants(auraState)).toEqual([]);
  });

  it('adds +1 max HP per Mastery overflow level past 40', () => {
    const baseState = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' }]);
    const overflowState = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', masteryOverflow: 10 }]);
    const plain = getEntity(baseState, baseState.party[0] as EntityId) as ActorEntity;
    const vet = getEntity(overflowState, overflowState.party[0] as EntityId) as ActorEntity;
    expect(statValue(overflowState, vet, 'hp')).toBe(statValue(baseState, plain, 'hp') + 10);
    expect(getStat(overflowState, vet, 'hp').parts).toContainEqual(
      expect.objectContaining({ source: { id: 'class.vanguard', label: 'Vanguard Mastery (+10)' }, value: 10 }),
    );
  });

  it('grants talent abilities and applies resolveAbility + scaledEffect abilityMod modifiers', () => {
    const build = {
      'talent.vanguard_heavy_hands': 3,
      'talent.vanguard_brutal_precision': 1,
      [TALENT_VANGUARD_CONCUSSIVE_BASH.id]: 2,
      [TALENT_VANGUARD_RALLYING_CRY.id]: 1,
      'talent.vanguard_taunt': 1,
      [TALENT_VANGUARD_THICK_HIDE.id]: 5,
      'talent.vanguard_steadfast': 2,
      [TALENT_VANGUARD_SECOND_BREATH.id]: 1,
    };
    const state = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: build }]);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const bash = ABILITIES.get('ability.shield_bash');
    expect(abilitiesOf(hero).map((a) => a.id)).toContain('ability.vanguard_rallying_cry');

    const res = resolveAbility(state, hero, bash);
    expect(res.cooldown).toBe(8); // 12 - 4 = 8
    expect(res.effectTurnsAdd).toBe(2); // +1 * 2 ranks
    const eff = scaledEffect(state, hero, bash.effects[0] as NonNullable<(typeof bash.effects)[number]>, 0, res);
    expect(eff.kind === 'applyStatus' && eff.turns).toBe(3);

    const wind = ABILITIES.get('ability.second_wind');
    const resWind = resolveAbility(state, hero, wind);
    expect(resWind.cooldown).toBe(20); // 30 - 10 = 20
    expect(resWind.effectAmountPct).toBe(50);

    // Check Rallying Cry radiusAdd + effectTurnsAdd and Hold Fast effectAmountAdd stacking too.
    const stateWarlord = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: WARLORD_BUILD }]);
    const heroW = getEntity(stateWarlord, stateWarlord.party[0] as EntityId) as ActorEntity;
    const cry = ABILITIES.get('ability.vanguard_rallying_cry');
    const resCry = resolveAbility(stateWarlord, heroW, cry);
    expect(resCry.radius).toBe(4 + 3); // Commanding Voice rank 3 (+3)
    expect(resCry.effectTurnsAdd).toBe(6); // +2 * 3

    const hold = ABILITIES.get('ability.vanguard_hold_fast');
    const resHold = resolveAbility(stateWarlord, heroW, hold);
    expect(resHold.effectAmountAdd).toBe(6); // Quartermaster rank 3 (+2 * 3)
    const holdEffect = hold.effects[0] as NonNullable<(typeof hold.effects)[number]>;
    const wardBase = scaledEffect(stateWarlord, heroW, holdEffect);
    const wardMod = scaledEffect(stateWarlord, heroW, holdEffect, 0, resHold);
    expect((wardMod as { amount: number }).amount).toBe((wardBase as { amount: number }).amount + 6);
    expect(TALENT_VANGUARD_COMMANDING_VOICE.id).toBeTruthy();
    expect(TALENT_VANGUARD_HOLD_FAST.id).toBeTruthy();
    expect(TALENT_VANGUARD_QUARTERMASTER.id).toBeTruthy();
    expect(checkInvariants(stateWarlord)).toEqual([]);
  });

  it('uses resolved radius for triggered allyWouldFall abilities and enforces stats.talents invariant', () => {
    const state = setup([
      {
        name: 'Lyra',
        classId: 'class.outrider',
        raceId: 'race.human',
        talents: { [TALENT_SAVE_GRANT.id]: 1, [TALENT_SAVE_RANGE.id]: 2 },
      },
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
    ]);
    const outrider = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const victim = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    outrider.pos = { x: 2, y: 1 };
    victim.pos = { x: 6, y: 1 }; // distance 4: base radius is 1, rank 2 adds +3 -> 4!
    expect(resolveAbility(state, outrider, TEST_SAVE).radius).toBe(4);
    victim.actor.hp = 2;
    const events: unknown[] = [];
    // At distance 4 (beyond base radius 1), rank 2 Wide Save expands radius to 4 and saves victim.
    const taken = interceptFall(state, victim, 10, (ev) => events.push(ev));
    expect(taken).toBe(1); // reduces 2 -> 1 HP (leaveAt: 1)
    expect(events).toContainEqual(expect.objectContaining({ type: 'abilityTriggered', ability: TEST_SAVE.id }));

    // Without Wide Save rank 2 (base radius 1 only), distance 4 misses and passes full damage through.
    const baseSaveState = setup([
      {
        name: 'Lyra',
        classId: 'class.outrider',
        raceId: 'race.human',
        talents: { [TALENT_SAVE_GRANT.id]: 1 },
      },
      { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' },
    ]);
    const oBase = getEntity(baseSaveState, baseSaveState.party[0] as EntityId) as ActorEntity;
    const vBase = getEntity(baseSaveState, baseSaveState.party[1] as EntityId) as ActorEntity;
    oBase.pos = { x: 2, y: 1 };
    vBase.pos = { x: 6, y: 1 };
    vBase.actor.hp = 2;
    expect(interceptFall(baseSaveState, vBase, 10, () => undefined)).toBe(10);

    step(state, [], { decide: waitDecide });
    expect(checkInvariants(state)).toEqual([]);

    if (outrider.adventurer) outrider.adventurer.talents = { [TALENT_VANGUARD_THICK_HIDE.id]: 1 }; // wrong class
    expect(checkInvariants(state)).toContainEqual(expect.stringMatching(/stats\.talents/));
  });
});
