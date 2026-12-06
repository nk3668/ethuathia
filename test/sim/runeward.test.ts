/**
 * ETH-221: The Runeward (`class.runeward`) — content & talent tree structure, all 15 abilities
 * (2 starter + 13 tree abilities) and key talent mechanics on hand-built fixed-seed sim rooms,
 * plus an Aegis vs Spellblade vs Reaver balance check.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  CLASSES,
  TALENTS,
  TALENT_TREES,
  TREE_RUNEWARD_AEGIS,
  TREE_RUNEWARD_SIGILCRAFT,
  TREE_RUNEWARD_SPELLBLADE,
  TALENT_RUNEWARD_AEGIS_VOW,
  TALENT_RUNEWARD_ARCANE_LASH,
  TALENT_RUNEWARD_BATTLE_TEMPER,
  TALENT_RUNEWARD_BECKONING_SIGIL,
  TALENT_RUNEWARD_CARVED_STAVE,
  TALENT_RUNEWARD_CRACKLING_FOLLOW_UP,
  TALENT_RUNEWARD_DAMPENING_RUNE,
  TALENT_RUNEWARD_DEEP_RESERVOIR,
  TALENT_RUNEWARD_DEEP_WELL,
  TALENT_RUNEWARD_DOME_OF_CHALK,
  TALENT_RUNEWARD_EMBER_ETCHING,
  TALENT_RUNEWARD_ENDURING_SHELL,
  TALENT_RUNEWARD_EXPLOIT_BINDINGS,
  TALENT_RUNEWARD_HONED_RUNES,
  TALENT_RUNEWARD_HUSHING_INK,
  TALENT_RUNEWARD_INTERPOSE_WARD,
  TALENT_RUNEWARD_LAYERED_CHALK,
  TALENT_RUNEWARD_MIRE_RUNE,
  TALENT_RUNEWARD_NULL_CIRCLE,
  TALENT_RUNEWARD_RUNE_SENSE,
  TALENT_RUNEWARD_RUNE_STRIKE,
  TALENT_RUNEWARD_SANCTUARY_SHELL,
  TALENT_RUNEWARD_SEAL_OF_REPULSION,
  TALENT_RUNEWARD_SHARP_SIGHT,
  TALENT_RUNEWARD_SHATTERING_SWEEP,
  TALENT_RUNEWARD_SIPHONING_EDGE,
  TALENT_RUNEWARD_SIPHONING_LINES,
  TALENT_RUNEWARD_SNARE_GLYPH,
  TALENT_RUNEWARD_SPELLBLADES_TEMPO,
  TALENT_RUNEWARD_STEADY_HAND,
  TALENT_RUNEWARD_STEADY_MIND,
  TALENT_RUNEWARD_SUNDER_THE_WARD,
  TALENT_RUNEWARD_SWIFT_SCRIBE,
  TALENT_RUNEWARD_THICKENED_SHELL,
  TALENT_RUNEWARD_THORNS_OF_CHALK,
  TALENT_RUNEWARD_THRIFTY_WARDS,
  TALENT_RUNEWARD_TIGHTENED_SNARE,
  TALENT_RUNEWARD_WARDED_FLESH,
  TALENT_RUNEWARD_WARDING_CHALK,
  TALENT_RUNEWARD_WARD_OF_LAST_BREATH,
  TALENT_RUNEWARD_WIDE_BECKON,
  TALENT_RUNEWARD_WIDE_CIRCLES,
  TALENT_RUNEWARD_WIDE_SWEEP,
  checkContent,
  checkTalentTrees,
  checkTalents,
  classTalentTrees,
  pointsSpent,
  rollRecruitBuild,
  talentBuildProblems,
  talentMaxRank,
  treeTalents,
} from '../../src/content';
import { Rng } from '../../src/core';
import { reachabilityProblems } from '../../tools/content-reachability';
import {
  applyStatus,
  checkGame,
  checkInvariants,
  createRun,
  distance,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  performAction,
  spawnMonster,
  statValue,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent, SimEventBody } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { rolledEffect } from '../../src/sim/abilities/numbers';
import { applyConditional, conditionalFor } from '../../src/sim/combat/conditional';
import { killActor } from '../../src/sim/combat/death';
import { runEffect } from '../../src/sim/stats/effects';
import { attributeValue } from '../../src/sim/stats/attributes';

const WIDTH = 20;
const WALL = '#'.repeat(WIDTH);
const HALL = [WALL, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, WALL];
const TWO_FLOORS = [HALL, [WALL, `#@${'.'.repeat(WIDTH - 3)}#`, `#.<${'.'.repeat(WIDTH - 4)}#`, WALL]];

const AEGIS_BASE: Record<string, number> = {
  [TALENT_RUNEWARD_BECKONING_SIGIL.id]: 1,
  [TALENT_RUNEWARD_LAYERED_CHALK.id]: 3,
  [TALENT_RUNEWARD_WARDED_FLESH.id]: 3,
  [TALENT_RUNEWARD_INTERPOSE_WARD.id]: 1,
  [TALENT_RUNEWARD_ENDURING_SHELL.id]: 3,
  [TALENT_RUNEWARD_DAMPENING_RUNE.id]: 1,
  [TALENT_RUNEWARD_DEEP_RESERVOIR.id]: 3,
  [TALENT_RUNEWARD_SANCTUARY_SHELL.id]: 1,
  [TALENT_RUNEWARD_STEADY_MIND.id]: 3,
  [TALENT_RUNEWARD_WIDE_BECKON.id]: 2,
  [TALENT_RUNEWARD_THICKENED_SHELL.id]: 2,
  [TALENT_RUNEWARD_THRIFTY_WARDS.id]: 2,
  [TALENT_RUNEWARD_DOME_OF_CHALK.id]: 1,
};

const AEGIS_VOW_BUILD: Record<string, number> = { ...AEGIS_BASE, [TALENT_RUNEWARD_AEGIS_VOW.id]: 1 };
const AEGIS_BREATH_BUILD: Record<string, number> = { ...AEGIS_BASE, [TALENT_RUNEWARD_WARD_OF_LAST_BREATH.id]: 1 };

const SIGILCRAFT_BUILD: Record<string, number> = {
  [TALENT_RUNEWARD_SNARE_GLYPH.id]: 1,
  [TALENT_RUNEWARD_DEEP_WELL.id]: 3,
  [TALENT_RUNEWARD_STEADY_HAND.id]: 3,
  [TALENT_RUNEWARD_NULL_CIRCLE.id]: 1,
  [TALENT_RUNEWARD_TIGHTENED_SNARE.id]: 3,
  [TALENT_RUNEWARD_WARDING_CHALK.id]: 2,
  [TALENT_RUNEWARD_SIPHONING_LINES.id]: 2,
  [TALENT_RUNEWARD_MIRE_RUNE.id]: 1,
  [TALENT_RUNEWARD_RUNE_SENSE.id]: 3,
  [TALENT_RUNEWARD_WIDE_CIRCLES.id]: 1,
  [TALENT_RUNEWARD_HUSHING_INK.id]: 2,
  [TALENT_RUNEWARD_EXPLOIT_BINDINGS.id]: 2,
  [TALENT_RUNEWARD_SWIFT_SCRIBE.id]: 2,
  [TALENT_RUNEWARD_SEAL_OF_REPULSION.id]: 1,
};

const SPELLBLADE_BASE: Record<string, number> = {
  [TALENT_RUNEWARD_RUNE_STRIKE.id]: 1,
  [TALENT_RUNEWARD_CARVED_STAVE.id]: 3,
  [TALENT_RUNEWARD_SHARP_SIGHT.id]: 3,
  [TALENT_RUNEWARD_ARCANE_LASH.id]: 1,
  [TALENT_RUNEWARD_HONED_RUNES.id]: 3,
  [TALENT_RUNEWARD_BATTLE_TEMPER.id]: 3,
  [TALENT_RUNEWARD_SHATTERING_SWEEP.id]: 1,
  [TALENT_RUNEWARD_EMBER_ETCHING.id]: 3,
  [TALENT_RUNEWARD_SPELLBLADES_TEMPO.id]: 2,
  [TALENT_RUNEWARD_CRACKLING_FOLLOW_UP.id]: 2,
  [TALENT_RUNEWARD_WIDE_SWEEP.id]: 2,
  [TALENT_RUNEWARD_SUNDER_THE_WARD.id]: 1,
};

const SPELLBLADE_THORNS_BUILD: Record<string, number> = { ...SPELLBLADE_BASE, [TALENT_RUNEWARD_THORNS_OF_CHALK.id]: 1 };
const SPELLBLADE_SIPHON_BUILD: Record<string, number> = { ...SPELLBLADE_BASE, [TALENT_RUNEWARD_SIPHONING_EDGE.id]: 1 };

const RUNEWARD_CFG = (name = 'Mira', talents: Record<string, number> = {}): AdventurerConfig => ({
  name,
  classId: 'class.runeward',
  raceId: 'race.human',
  talents,
});

function setup(
  party: AdventurerConfig[] = [RUNEWARD_CFG()],
  seed = 1,
  floorTexts: string[][] = [HALL],
): { state: RunState; actors: AiActor[] } {
  const state = createRun({ party, depth: 1, floorTexts, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const actors = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  return { state, actors };
}

const foe = (state: RunState, def: string, x: number, y: number): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const hasStatus = (e: ActorEntity, statusId: string) => e.stats?.statuses.some((s) => s.status === statusId) === true;
const getStatus = (e: ActorEntity, statusId: string) => e.stats?.statuses.find((s) => s.status === statusId);

function castNow(state: RunState, caster: AiActor, abilityId: string, target?: ActorEntity, pos?: { x: number; y: number }): SimEvent[] {
  return step(state, [], {
    decide: ({ actor }) =>
      actor.id === caster.id
        ? { id: 'cast', ability: abilityId, ...(target === undefined ? {} : { target: target.id }), ...(pos === undefined ? {} : { pos }) }
        : { id: 'wait' },
  });
}

function landStrike(
  state: RunState,
  attacker: AiActor,
  req: ActionRequest,
  emit: (e: SimEventBody) => void,
  events: SimEventBody[],
): void {
  for (let i = 0; i < 20; i++) {
    events.length = 0;
    performAction(state, attacker, req, emit);
    if (events.some((e) => e.type === 'attacked')) return;
  }
  throw new Error('Expected attack to land within 20 swings');
}

describe('Runeward content & talent tree structure (ETH-221)', () => {
  it('passes checkContent, checkGame, checkTalentTrees, checkTalents, and reachabilityProblems', () => {
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
    expect(checkGame()).toEqual([]);
    expect(checkTalentTrees(TALENT_TREES.all())).toEqual([]);
    expect(checkTalents(TALENTS.all())).toEqual([]);
    expect(reachabilityProblems()).toEqual([]);
  });

  it('has 3 trees (Aegis, Sigilcraft, Spellblade), 44 nodes (15+15+14), 80 points (27+27+26), 13 abilities, and 0 Aegis damage mods', () => {
    const trees = classTalentTrees('class.runeward');
    expect(trees.map((t) => t.name)).toEqual(['Aegis', 'Sigilcraft', 'Spellblade']);
    expect(trees.map((t) => t.id)).toEqual([TREE_RUNEWARD_AEGIS.id, TREE_RUNEWARD_SIGILCRAFT.id, TREE_RUNEWARD_SPELLBLADE.id]);

    const counts = trees.map((t) => treeTalents(t.id).length);
    expect(counts).toEqual([15, 15, 14]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(44);

    const spendablePerTree = trees.map((t) => {
      const seenGroups = new Set<string>();
      let pts = 0;
      for (const node of treeTalents(t.id)) {
        if (node.exclusiveGroup !== undefined) {
          if (seenGroups.has(node.exclusiveGroup)) continue;
          seenGroups.add(node.exclusiveGroup);
        }
        pts += talentMaxRank(node);
      }
      return pts;
    });
    expect(spendablePerTree).toEqual([27, 27, 26]);
    expect(spendablePerTree.reduce((a, b) => a + b, 0)).toBe(80);

    const abilityIds = new Set<string>();
    for (const t of trees) {
      for (const node of treeTalents(t.id)) {
        for (const grant of node.grants) {
          if (grant.kind === 'ability') abilityIds.add(grant.ability);
        }
      }
    }
    expect(abilityIds.size).toBe(13);

    // Aegis has zero +damage modifiers or conditional damage entries (and no strike/damage boosts).
    for (const node of treeTalents(TREE_RUNEWARD_AEGIS.id)) {
      for (const grant of node.grants) {
        if (grant.kind === 'bundle') {
          for (const mod of grant.bundle.modifiers ?? []) expect(mod.stat).not.toBe('damage');
          for (const cond of grant.bundle.conditional ?? []) expect(cond.stat).not.toBe('damage');
        }
        if (grant.kind === 'abilityMod') {
          expect(grant.strikeDamageAdd).toBeUndefined();
          expect(grant.effectAmountPct).toBeUndefined();
        }
      }
    }

    expect(CLASSES.get('class.runeward').abilities).toEqual(['ability.runic_ward', 'ability.siphon_mend']);
    for (const build of [AEGIS_VOW_BUILD, AEGIS_BREATH_BUILD, SIGILCRAFT_BUILD, SPELLBLADE_THORNS_BUILD, SPELLBLADE_SIPHON_BUILD]) {
      expect(talentBuildProblems('class.runeward', build)).toEqual([]);
    }
  });

  it('rollRecruitBuild produces valid 40-point builds across multiple seeds', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const build = rollRecruitBuild('class.runeward', 40, Rng.seeded(seed, 'recruit-talents/0'));
      expect(pointsSpent(build)).toBe(40);
      expect(talentBuildProblems('class.runeward', build, 40)).toEqual([]);
    }
  });
});

describe('Runeward starter & Aegis mechanics (ETH-221)', () => {
  it('Runic Ward grants status.warded that absorbs damage on hit', () => {
    const { state, actors } = setup([RUNEWARD_CFG()], 4);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    if (mira.stats !== undefined) mira.stats.base.armor = 0;

    const wits = attributeValue(mira, 'wits');
    const expectedWard = 4 + Math.floor(wits * 0.25);
    const rolled = rolledEffect(state, mira, ABILITIES.get('ability.runic_ward').effects[0] as never);
    expect((rolled as { amount: number }).amount).toBe(expectedWard);

    const castEvents = castNow(state, mira, 'ability.runic_ward');
    expect(castEvents.some((e) => e.type === 'abilityUsed' && e.ability === 'ability.runic_ward')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);

    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;
    const hpBefore = mira.actor.hp;
    const hitEvents: SimEventBody[] = [];
    landStrike(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, (ev) => hitEvents.push(ev), hitEvents);
    const absorbed = hitEvents.find((e) => e.type === 'shieldAbsorbed');
    expect(absorbed).toMatchObject({ actor: mira.id, status: 'status.warded' });
    expect((absorbed as Extract<SimEventBody, { type: 'shieldAbsorbed' }>).amount).toBeGreaterThan(0);
    const attacked = hitEvents.find((e) => e.type === 'attacked') as Extract<SimEventBody, { type: 'attacked' }>;
    expect(hpBefore - mira.actor.hp).toBe(attacked.damage);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Siphon Mend heals self scaled by Wits when wounded', () => {
    const { state, actors } = setup([RUNEWARD_CFG()], 5);
    const [mira] = actors as [AiActor];
    const wits = attributeValue(mira, 'wits');
    const expectedHeal = 3 + Math.floor(wits * 0.25);

    mira.actor.hp = 5;
    const events = castNow(state, mira, 'ability.siphon_mend');
    expect(mira.actor.hp).toBe(5 + expectedHeal);
    expect(events.some((e) => e.type === 'healed' && e.actor === mira.id && e.amount === expectedHeal)).toBe(true);
    expect(mira.actor.cooldowns?.['ability.siphon_mend']).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Beckoning Sigil applies status.taunted to foes within radius 2 and not beyond', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', { [TALENT_RUNEWARD_BECKONING_SIGIL.id]: 1 })], 6);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const near = foe(state, 'monster.gloam_rat', 6, 2); // distance 2
    const far = foe(state, 'monster.gloam_rat', 8, 2); // distance 4

    castNow(state, mira, 'ability.beckoning_sigil');
    expect(hasStatus(near, 'status.taunted')).toBe(true);
    expect(getStatus(near, 'status.taunted')?.by?.id).toBe(mira.id);
    expect(hasStatus(far, 'status.taunted')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Interpose Ward grants Ward and status.guarded to an adjacent hurt ally, redirecting melee blows to Runeward', () => {
    const { state, actors } = setup(
      [
        RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD),
        { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
      ],
      7,
    );
    const [mira, lor] = actors as [AiActor, AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, lor.id, 'd1', { x: 3, y: 1 });
    lor.actor.hp = 6;

    castNow(state, mira, 'ability.interpose_ward', lor);
    expect(hasStatus(lor, 'status.warded')).toBe(true);
    expect(hasStatus(lor, 'status.guarded')).toBe(true);
    expect(getStatus(lor, 'status.guarded')?.by?.id).toBe(mira.id);

    const brute = foe(state, 'monster.cavern_brute', 4, 1); // adjacent to Lor, not Mira
    if (brute.stats !== undefined) brute.stats.base.accuracy = 30;
    const lorHpBefore = lor.actor.hp;
    const miraHpBefore = mira.actor.hp;
    const events: SimEventBody[] = [];
    landStrike(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, (ev) => events.push(ev), events);

    expect(events.some((e) => e.type === 'guarded' && e.actor === mira.id && e.protected === lor.id)).toBe(true);
    expect(events.some((e) => e.type === 'attacked' && e.target === mira.id)).toBe(true);
    expect(lor.actor.hp).toBe(lorHpBefore);
    expect(mira.actor.hp).toBeLessThan(miraHpBefore);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Sanctuary Shell applies status.fortified and cleanses 1 harmful status', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD)], 8);
    const [mira] = actors as [AiActor];
    const armorBefore = statValue(state, mira, 'armor');
    applyStatus(state, mira, 'status.poisoned', 5, () => undefined, 1, false);
    expect(hasStatus(mira, 'status.poisoned')).toBe(true);

    castNow(state, mira, 'ability.sanctuary_shell');
    // Base potency 2 + Thickened Shell rank 2 (+2) = potency 4; verify base ability def potency is 2 as well.
    expect(ABILITIES.get('ability.sanctuary_shell').effects[0]?.effect).toMatchObject({ kind: 'applyStatus', status: 'status.fortified', potency: 2 });
    expect(getStatus(mira, 'status.fortified')?.potency).toBe(4);
    expect(statValue(state, mira, 'armor')).toBe(armorBefore + 4);
    expect(hasStatus(mira, 'status.poisoned')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Dampening Rune (trigger.struck) applies status.weakened to melee attacker', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD)], 9);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    if (brute.stats !== undefined) {
      brute.stats.base.accuracy = 30;
      brute.stats.base.statusResist = 0;
    }
    const events: SimEventBody[] = [];
    landStrike(state, brute, { id: 'attack', dir: { x: -1, y: 0 } }, (ev) => events.push(ev), events);

    expect(hasStatus(brute, 'status.weakened')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Aegis Vow (scope: party) grants +2 max HP and +5 statusResist to allies and drops on bearer death', () => {
    const base = setup([RUNEWARD_CFG('Mira'), { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' }], 10);
    const aura = setup(
      [
        RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD),
        { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
      ],
      10,
    );
    const lorBase = base.actors[1] as AiActor;
    const miraAura = aura.actors[0] as AiActor;
    const lorAura = aura.actors[1] as AiActor;

    expect(statValue(aura.state, lorAura, 'hp')).toBe(statValue(base.state, lorBase, 'hp') + 2);
    expect(statValue(aura.state, lorAura, 'statusResist')).toBe(statValue(base.state, lorBase, 'statusResist') + 5);

    miraAura.actor.hp = 0;
    expect(statValue(aura.state, lorAura, 'hp')).toBe(statValue(base.state, lorBase, 'hp'));
    expect(statValue(aura.state, lorAura, 'statusResist')).toBe(statValue(base.state, lorBase, 'statusResist'));
  });

  it('Ward of Last Breath intercepts lethal damage once per floor at 1 HP with a Ward, and not a second time on that floor', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', AEGIS_BREATH_BUILD)], 11, TWO_FLOORS);
    const [mira] = actors as [AiActor];
    const events: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: state.turn } as SimEvent);
    const expectedWard = 6 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    mira.actor.hp = 5;
    runEffect({ state, emit, self: mira.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    expect(mira.actor.hp).toBe(1);
    expect(events.some((e) => e.type === 'abilityTriggered' && e.ability === 'ability.ward_of_last_breath')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);
    expect(mira.actor.floorUses?.['ability.ward_of_last_breath']).toEqual(['d1']);

    // Even if Ward and cooldown are cleared, a second lethal hit on the same floor kills Mira.
    delete mira.actor.cooldowns?.['ability.ward_of_last_breath'];
    if (mira.stats !== undefined) mira.stats.statuses = [];
    mira.actor.hp = 5;
    runEffect({ state, emit, self: mira.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 999 });
    expect(mira.actor.hp).toBe(0);
    expect(events.filter((e) => e.type === 'abilityTriggered' && e.ability === 'ability.ward_of_last_breath')).toHaveLength(1);
  });

  it('Dome of Chalk places an ally ground zone granting Ward and Fortified per tick', () => {
    const { state, actors } = setup(
      [
        RUNEWARD_CFG('Mira', AEGIS_VOW_BUILD),
        { name: 'Lor', classId: 'class.lorekeeper', raceId: 'race.human' },
      ],
      12,
    );
    const [mira, lor] = actors as [AiActor, AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, lor.id, 'd1', { x: 3, y: 1 });
    const enemy = foe(state, 'monster.gloam_rat', 4, 1);

    castNow(state, mira, 'ability.dome_of_chalk', undefined, { x: 2, y: 1 });
    expect(state.domains.combat.zones?.some((z) => z.name === 'Dome of Chalk' && z.affects === 'allies')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(3);
    expect(getStatus(mira, 'status.fortified')?.potency).toBe(2);
    expect(getStatus(lor, 'status.warded')?.shield).toBe(3);
    expect(getStatus(lor, 'status.fortified')?.potency).toBe(2);
    expect(hasStatus(enemy, 'status.warded')).toBe(false);
    expect(hasStatus(enemy, 'status.fortified')).toBe(false);

    if (mira.stats !== undefined) mira.stats.statuses = [];
    step(state, [], { decide: waitDecide });
    expect(getStatus(mira, 'status.warded')?.shield).toBe(3);
    expect(getStatus(mira, 'status.fortified')?.potency).toBe(2);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Runeward Sigilcraft mechanics (ETH-221)', () => {
  it('Snare Glyph applies status.rooted and status.chilled', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 13);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.bone_gnawer', 5, 1); // range 3
    if (target.stats !== undefined) target.stats.base.statusResist = 0;

    castNow(state, mira, 'ability.snare_glyph', target);
    expect(hasStatus(target, 'status.rooted')).toBe(true);
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Null Circle applies status.silenced and removes 1 helpful status (status.emboldened)', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 14);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.bone_gnawer', 5, 1);
    if (target.stats !== undefined) target.stats.base.statusResist = 0;
    applyStatus(state, target, 'status.emboldened', 5, () => undefined, 1, false);
    expect(hasStatus(target, 'status.emboldened')).toBe(true);

    castNow(state, mira, 'ability.null_circle', target);
    expect(hasStatus(target, 'status.silenced')).toBe(true);
    expect(hasStatus(target, 'status.emboldened')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Mire Rune places a foe ground zone applying status.chilled and status.weakened per tick', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 15);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const target = foe(state, 'monster.bone_gnawer', 5, 1);
    if (target.stats !== undefined) target.stats.base.statusResist = 0;

    castNow(state, mira, 'ability.mire_rune', undefined, { x: 5, y: 1 });
    expect(state.domains.combat.zones?.some((z) => z.name === 'Mire Rune' && z.affects === 'foes')).toBe(true);
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(hasStatus(target, 'status.weakened')).toBe(true);
    expect(hasStatus(mira, 'status.chilled')).toBe(false);

    if (target.stats !== undefined) target.stats.statuses = [];
    step(state, [], { decide: waitDecide });
    expect(hasStatus(target, 'status.chilled')).toBe(true);
    expect(hasStatus(target, 'status.weakened')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Seal of Repulsion pushes foes back, applies status.dazzled + status.weakened, and deals Wits-scaled damage', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SIGILCRAFT_BUILD)], 16);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 3, y: 2 });
    const target = foe(state, 'monster.cavern_brute', 5, 2); // distance 2 with room behind up to x=18
    if (target.stats !== undefined) target.stats.base.statusResist = 0;
    const hpBefore = target.actor.hp;
    const expectedDmg = 3 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    castNow(state, mira, 'ability.seal_of_repulsion');
    expect(distance(mira.pos, target.pos)).toBe(4);
    expect(hasStatus(target, 'status.dazzled')).toBe(true);
    expect(hasStatus(target, 'status.weakened')).toBe(true);
    expect(hpBefore - target.actor.hp).toBe(expectedDmg);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Runeward Spellblade mechanics (ETH-221)', () => {
  it('Rune Strike performs a melee strike and applies status.exposed on hit', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 17);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    if (mira.stats !== undefined) mira.stats.base.accuracy = 30;
    const brute = foe(state, 'monster.cavern_brute', 3, 1);
    if (brute.stats !== undefined) brute.stats.base.statusResist = 0;
    const hpBefore = brute.actor.hp;

    const events: SimEventBody[] = [];
    for (let i = 0; i < 10; i++) {
      delete mira.actor.cooldowns?.['ability.rune_strike'];
      mira.actor.mp = 20;
      events.length = 0;
      runCast(state, mira, ABILITIES.get('ability.rune_strike'), brute, (e) => events.push(e));
      if (events.some((e) => e.type === 'attacked')) break;
    }
    expect(events.some((e) => e.type === 'attacked')).toBe(true);
    expect(brute.actor.hp).toBeLessThan(hpBefore);
    expect(hasStatus(brute, 'status.exposed')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Arcane Lash deals ranged-2 Wits-scaled damage and applies status.burning', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 18);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 2, y: 1 });
    const brute = foe(state, 'monster.cavern_brute', 4, 1); // range 2
    if (brute.stats !== undefined) brute.stats.base.statusResist = 0;
    const hpBefore = brute.actor.hp;
    // Base 3 + Ember Etching rank 3 (+3) + floor(Wits * 0.25)
    const expectedDmg = 3 + 3 + Math.floor(attributeValue(mira, 'wits') * 0.25);

    castNow(state, mira, 'ability.arcane_lash', brute);
    expect(hpBefore - brute.actor.hp).toBe(expectedDmg);
    expect(hasStatus(brute, 'status.burning')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Shattering Sweep deals area damage and pushes adjacent foes back 1 tile', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 19);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 5, y: 2 });
    const left = foe(state, 'monster.cavern_brute', 4, 2);
    const right = foe(state, 'monster.cavern_brute', 6, 2);
    const leftHp = left.actor.hp;
    const rightHp = right.actor.hp;
    // Base 3 + Wide Sweep rank 2 (+4) + floor(Wits * 0.3)
    const expectedDmg = 3 + 4 + Math.floor(attributeValue(mira, 'wits') * 0.3);

    castNow(state, mira, 'ability.shattering_sweep');
    expect(leftHp - left.actor.hp).toBe(expectedDmg);
    expect(rightHp - right.actor.hp).toBe(expectedDmg);
    expect(left.pos.x).toBe(3);
    expect(right.pos.x).toBe(7);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Thorns of Chalk (trigger.struck -> status.burning) and Siphoning Edge (trigger.hit -> heal 1)', () => {
    const thornsRun = setup([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 20);
    const [thornsMira] = thornsRun.actors as [AiActor];
    moveEntity(thornsRun.state, thornsMira.id, 'd1', { x: 2, y: 1 });
    const attacker = foe(thornsRun.state, 'monster.cavern_brute', 3, 1);
    if (attacker.stats !== undefined) {
      attacker.stats.base.accuracy = 30;
      attacker.stats.base.statusResist = 0;
    }
    const strikeEvents: SimEventBody[] = [];
    landStrike(thornsRun.state, attacker, { id: 'attack', dir: { x: -1, y: 0 } }, (e) => strikeEvents.push(e), strikeEvents);
    expect(hasStatus(attacker, 'status.burning')).toBe(true);

    const siphonRun = setup([RUNEWARD_CFG('Mira', SPELLBLADE_SIPHON_BUILD)], 21);
    const [siphonMira] = siphonRun.actors as [AiActor];
    moveEntity(siphonRun.state, siphonMira.id, 'd1', { x: 2, y: 1 });
    if (siphonMira.stats !== undefined) siphonMira.stats.base.accuracy = 30;
    siphonMira.actor.hp = 10;
    const dummy = foe(siphonRun.state, 'monster.cavern_brute', 3, 1);
    const hitEvents: SimEventBody[] = [];
    landStrike(siphonRun.state, siphonMira, { id: 'attack', dir: { x: 1, y: 0 } }, (e) => hitEvents.push(e), hitEvents);
    expect(siphonMira.actor.hp).toBe(11);
    expect(hitEvents.some((e) => e.type === 'healed' && e.actor === siphonMira.id && e.amount === 1)).toBe(true);
    expect(dummy.actor.hp).toBeGreaterThan(0);
  });

  it("Spellblade's Tempo cuts Rune Strike and Arcane Lash cooldowns on kill", () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 22);
    const [mira] = actors as [AiActor];
    const rat = foe(state, 'monster.gloam_rat', 3, 1);
    mira.actor.cooldowns = {
      'ability.rune_strike': 6,
      'ability.arcane_lash': 10,
      'ability.runic_ward': 12,
    };
    const events: SimEventBody[] = [];
    killActor(state, rat, (e) => events.push(e), { cause: mira.def, killer: mira });
    expect(mira.actor.cooldowns).toEqual({
      'ability.rune_strike': 2,
      'ability.arcane_lash': 6,
      'ability.runic_ward': 12,
    });
    expect(events.filter((e) => e.type === 'cooldownCut')).toHaveLength(2);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Sunder the Ward deals area damage, applies Exposed and Burning, and weaves a self Ward', () => {
    const { state, actors } = setup([RUNEWARD_CFG('Mira', SPELLBLADE_THORNS_BUILD)], 23);
    const [mira] = actors as [AiActor];
    moveEntity(state, mira.id, 'd1', { x: 4, y: 2 });
    const brute = foe(state, 'monster.cavern_brute', 6, 2); // distance 2
    if (brute.stats !== undefined) brute.stats.base.statusResist = 0;

    const wits = attributeValue(mira, 'wits');
    const expectedDmg = 6 + Math.floor(wits * 0.4);
    const expectedWard = 4 + Math.floor(wits * 0.25);
    const hpBefore = brute.actor.hp;

    castNow(state, mira, 'ability.sunder_the_ward');
    expect(hpBefore - brute.actor.hp).toBe(expectedDmg);
    expect(hasStatus(brute, 'status.exposed')).toBe(true);
    expect(hasStatus(brute, 'status.burning')).toBe(true);
    expect(getStatus(mira, 'status.warded')?.shield).toBe(expectedWard);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('Runeward balance check: Aegis vs Spellblade vs Reaver (ETH-221)', () => {
  it('Aegis deals significantly less plain and burst damage than Spellblade (and less plain melee than Reaver), while mitigating much more damage', () => {
    const { state, actors } = setup(
      [
        RUNEWARD_CFG('Aegis', AEGIS_VOW_BUILD),
        RUNEWARD_CFG('Spellblade', SPELLBLADE_THORNS_BUILD),
        { name: 'Reaver', classId: 'class.reaver', raceId: 'race.human' },
      ],
      40,
    );
    const [aegis, spellblade, reaver] = actors as [AiActor, AiActor, AiActor];

    const aegisDummy = foe(state, 'monster.cavern_brute', 10, 1);
    aegisDummy.actor.hp = 200;
    const spellDummy = foe(state, 'monster.cavern_brute', 12, 1);
    spellDummy.actor.hp = 200;

    // Effective melee damage bonus: Aegis (3) < Spellblade with Carved Stave (3 + 3 = 6), and Aegis (3) < Reaver (hatchet +2, Brawn 12).
    const aegisMeleeBonus = applyConditional(statValue(state, aegis, 'damage'), conditionalFor(state, aegis, aegisDummy, 'damage'));
    const spellMeleeBonus = applyConditional(statValue(state, spellblade, 'damage'), conditionalFor(state, spellblade, spellDummy, 'damage'));
    const reaverMeleeBonus = statValue(state, reaver, 'damage');
    expect(aegisMeleeBonus).toBeLessThan(spellMeleeBonus);
    expect(aegisMeleeBonus).toBeLessThan(reaverMeleeBonus);

    // Plain melee swings over 3 hits + burst abilities: Spellblade deals far more damage than Aegis.
    if (aegis.stats !== undefined) aegis.stats.base.accuracy = 30;
    if (spellblade.stats !== undefined) spellblade.stats.base.accuracy = 30;

    moveEntity(state, aegis.id, 'd1', { x: 9, y: 1 });
    for (let i = 0; i < 3; i++) {
      performAction(state, aegis, { id: 'attack', dir: { x: 1, y: 0 } }, () => undefined);
    }
    const aegisDamageDealt = 200 - aegisDummy.actor.hp;

    moveEntity(state, spellblade.id, 'd1', { x: 11, y: 1 });
    spellblade.actor.mp = 40;
    runCast(state, spellblade, ABILITIES.get('ability.sunder_the_ward'), undefined, () => undefined);
    runCast(state, spellblade, ABILITIES.get('ability.rune_strike'), spellDummy, () => undefined);
    runCast(state, spellblade, ABILITIES.get('ability.arcane_lash'), spellDummy, () => undefined);
    const spellDamageDealt = 200 - spellDummy.actor.hp;
    expect(spellDamageDealt).toBeGreaterThan(aegisDamageDealt * 1.8);

    // Defensive mitigation: Aegis activates Runic Ward + Sanctuary Shell + Dampening Rune
    // vs unwarded Spellblade taking 5 landed hits from identical heavy-hitting brutes.
    const defRun = setup([RUNEWARD_CFG('Aegis', AEGIS_VOW_BUILD), RUNEWARD_CFG('Spellblade', SPELLBLADE_THORNS_BUILD)], 50);
    const [aegisDef, spellDef] = defRun.actors as [AiActor, AiActor];
    for (const hero of [aegisDef, spellDef]) {
      if (hero.stats !== undefined) hero.stats.base.hp = (hero.stats.base.hp ?? 0) + 40;
      hero.actor.hp = statValue(defRun.state, hero, 'hp');
    }
    moveEntity(defRun.state, aegisDef.id, 'd1', { x: 2, y: 1 });
    moveEntity(defRun.state, spellDef.id, 'd1', { x: 6, y: 1 });
    const bruteA = foe(defRun.state, 'monster.cavern_brute', 3, 1);
    const bruteB = foe(defRun.state, 'monster.cavern_brute', 7, 1);
    for (const b of [bruteA, bruteB]) {
      if (b.stats !== undefined) {
        b.stats.base.accuracy = 30;
        b.stats.base.damage = 9;
        b.stats.base.statusResist = 0;
      }
    }

    aegisDef.actor.mp = 30;
    runCast(defRun.state, aegisDef, ABILITIES.get('ability.runic_ward'), undefined, () => undefined);
    runCast(defRun.state, aegisDef, ABILITIES.get('ability.sanctuary_shell'), undefined, () => undefined);

    const aegisHpStart = aegisDef.actor.hp;
    const spellHpStart = spellDef.actor.hp;
    const aegisEvents: SimEventBody[] = [];
    const spellEvents: SimEventBody[] = [];
    for (let i = 0; i < 5; i++) {
      landStrike(defRun.state, bruteA, { id: 'attack', dir: { x: -1, y: 0 } }, (e) => aegisEvents.push(e), aegisEvents);
      landStrike(defRun.state, bruteB, { id: 'attack', dir: { x: -1, y: 0 } }, (e) => spellEvents.push(e), spellEvents);
    }
    const aegisHpLost = aegisHpStart - aegisDef.actor.hp;
    const spellHpLost = spellHpStart - spellDef.actor.hp;
    expect(hasStatus(bruteA, 'status.weakened')).toBe(true);
    expect(aegisHpLost).toBeLessThan(spellHpLost);
    expect(checkInvariants(defRun.state)).toEqual([]);
  });
});
