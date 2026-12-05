import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  TALENT_VANGUARD_CARRYING_CADENCE,
  TALENT_VANGUARD_CONCUSSIVE_BLOWS,
  TALENT_VANGUARD_DRILLMASTER,
  TALENT_VANGUARD_HEAVY_IMPACT,
  TALENT_VANGUARD_IRON_SKIN,
  TALENT_VANGUARD_RALLYING_CRY,
  TALENT_VANGUARD_SHIELD_SLAM,
  TALENT_VANGUARD_STEADFAST,
  TALENT_VANGUARD_TACTICAL_TEMPO,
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
import { getStat, statValue } from '../../src/sim/stats/getStat';

/** A legal 40-point Vanguard build (22 Bulwark + 18 Warlord) that takes Rallying Cry's upgrades, written out by hand. */
const FORTY_POINT_VANGUARD: Record<string, number> = {
  'talent.vanguard_iron_skin': 3, 'talent.vanguard_steadfast': 1, 'talent.vanguard_shield_slam': 1, 'talent.vanguard_concussive_blows': 3,
  'talent.vanguard_taunting_roar': 1, 'talent.vanguard_heavy_impact': 2, 'talent.vanguard_deep_guards': 2, 'talent.vanguard_towering_presence': 3,
  'talent.vanguard_brace': 1, 'talent.vanguard_bastion_reserve': 1, 'talent.vanguard_shield_discipline': 2, 'talent.vanguard_guardian_vow': 1,
  'talent.vanguard_living_bastion': 1, 'talent.vanguard_battle_voice': 3, 'talent.vanguard_drillmaster': 1, 'talent.vanguard_rallying_cry': 1,
  'talent.vanguard_carrying_cadence': 2, 'talent.vanguard_banner_march': 2, 'talent.vanguard_war_horn': 1, 'talent.vanguard_field_surgeons': 3,
  'talent.vanguard_united_front': 2, 'talent.vanguard_tactical_tempo': 2, 'talent.vanguard_second_wind': 1,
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
        talents: { [TALENT_VANGUARD_IRON_SKIN.id]: 3 },
      },
    ]);
    const plain = getEntity(baseState, baseState.party[0] as EntityId) as ActorEntity;
    const boosted = getEntity(talentState, talentState.party[0] as EntityId) as ActorEntity;

    expect(statValue(talentState, boosted, 'hp')).toBe(statValue(baseState, plain, 'hp') + 9);
    expect(statValue(talentState, boosted, 'armor')).toBe(statValue(baseState, plain, 'armor') + 3);
    const hpParts = groupStatParts(getStat(talentState, boosted, 'hp').parts).filter(
      (g) => g.source.id === TALENT_VANGUARD_IRON_SKIN.id,
    );
    expect(hpParts).toHaveLength(1);
    expect(hpParts[0]).toMatchObject({ op: 'add', value: 9, count: 3 });
    expect(groupLabel(hpParts[0] as StatPartGroup)).toBe(`${TALENT_VANGUARD_IRON_SKIN.name} ×3`);
    expect(snapshot(talentState).party[0]?.talents).toEqual({ [TALENT_VANGUARD_IRON_SKIN.id]: 3 });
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
        talents: { [TALENT_VANGUARD_DRILLMASTER.id]: 3 },
      },
      { name: 'Mira', classId: 'class.outrider', raceId: 'race.human' },
    ]);
    const miraPlain = getEntity(baseState, baseState.party[1] as EntityId) as ActorEntity;
    const miraAura = getEntity(auraState, auraState.party[1] as EntityId) as ActorEntity;
    expect(statValue(auraState, miraAura, 'accuracy')).toBe(statValue(baseState, miraPlain, 'accuracy') + 6);

    // Monsters never receive party-scope auras.
    const rat = spawnMonster(auraState, 'monster.gloam_rat', 'd1', { x: 10, y: 1 }) as ActorEntity;
    const ratBase = spawnMonster(baseState, 'monster.gloam_rat', 'd1', { x: 10, y: 1 }) as ActorEntity;
    expect(statValue(auraState, rat, 'accuracy')).toBe(statValue(baseState, ratBase, 'accuracy'));

    // Bearer dying removes their party aura from allies cleanly.
    const bearer = getEntity(auraState, auraState.party[0] as EntityId) as ActorEntity;
    bearer.actor.hp = 0;
    expect(statValue(auraState, miraAura, 'accuracy')).toBe(statValue(baseState, miraPlain, 'accuracy'));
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
      [TALENT_VANGUARD_IRON_SKIN.id]: 3,
      [TALENT_VANGUARD_STEADFAST.id]: 1,
      [TALENT_VANGUARD_SHIELD_SLAM.id]: 1,
      [TALENT_VANGUARD_CONCUSSIVE_BLOWS.id]: 3,
      [TALENT_VANGUARD_HEAVY_IMPACT.id]: 2,
    };
    const state = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: build }]);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const slam = ABILITIES.get('ability.vanguard_shield_slam');
    expect(abilitiesOf(hero).map((a) => a.id)).toContain(slam.id);

    const res = resolveAbility(state, hero, slam);
    expect(res.cooldown).toBe(1); // 3 - 2 = 1
    expect(res.strikeDamageAdd).toBe(3); // +1 * 3 ranks
    expect(res.strikeAccuracyAdd).toBe(15); // +5 * 3 ranks
    expect(res.effectTurnsAdd).toBe(2); // +1 * 2 ranks
    const eff = scaledEffect(state, hero, slam.effects[0] as NonNullable<(typeof slam.effects)[number]>, 0, res);
    expect(eff.kind === 'applyStatus' && eff.turns).toBe(4);

    // Check Rallying Cry effectAmountPct + radiusAdd + cooldownAdd stacking too.
    const cryBuild = FORTY_POINT_VANGUARD;
    const state40 = setup([{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human', talents: cryBuild }]);
    const hero40 = getEntity(state40, state40.party[0] as EntityId) as ActorEntity;
    const cry = ABILITIES.get('ability.vanguard_rallying_cry');
    const resCry = resolveAbility(state40, hero40, cry);
    expect(resCry.radius).toBe(3 + 2); // Carrying Cadence rank 2 (+2)
    expect(resCry.cooldown).toBe(4); // Tactical Tempo rank 2 (-2 from 6)
    expect(resCry.effectAmountAdd).toBe(4); // +2 * 2
    expect(resCry.effectAmountPct).toBe(30); // +15% * 2
    const cryEffect = cry.effects[0] as NonNullable<(typeof cry.effects)[number]>;
    const healBase = scaledEffect(state40, hero40, cryEffect);
    const healMod = scaledEffect(state40, hero40, cryEffect, 0, resCry);
    expect((healMod as { amount: number }).amount).toBeGreaterThan((healBase as { amount: number }).amount);
    expect(TALENT_VANGUARD_RALLYING_CRY.id).toBeTruthy();
    expect(TALENT_VANGUARD_CARRYING_CADENCE.id).toBeTruthy();
    expect(TALENT_VANGUARD_TACTICAL_TEMPO.id).toBeTruthy();
    expect(checkInvariants(state40)).toEqual([]);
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

    if (outrider.adventurer) outrider.adventurer.talents = { [TALENT_VANGUARD_IRON_SKIN.id]: 1 }; // wrong class
    expect(checkInvariants(state)).toContainEqual(expect.stringMatching(/stats\.talents/));
  });
});
