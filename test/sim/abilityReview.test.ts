/**
 * Review follow-ups to the ability engine (ETH-212): the target preferences that read a foe or ally
 * (`lowestHp`, `strongest`, `nearest`), controls and shoves that wake a monster, the Silenced-style
 * status name in a use-when trace, point-blank on a ranged ability strike, the resolved cooldown cap,
 * and ranking sources by the numbers a caster really has. Hand-built hall, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { defineAbility, defineTalent, defineTalentTree } from '../../src/content';
import type { AbilityPreference } from '../../src/content';
import {
  bestByTag,
  checkInvariants,
  chooseRule,
  createRun,
  equippedIn,
  getEntity,
  getFloor,
  getMemory,
  sourcesByTag,
  spawnMonster,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { affectedSet } from '../../src/sim/abilities/targets';
import { runCast } from '../../src/sim/abilities/cast';
import { cooldownCap, resolveAbility } from '../../src/sim/abilities/state';
import { judgeClause } from '../../src/sim/abilities/useWhen';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const base = { tags: [] as string[], hint: 'Test.', description: 'Test.' };
const RAT = 'monster.gloam_rat';

const enemyBolt = (id: string, prefer: AbilityPreference[]) =>
  defineAbility({
    ...base, id: `ability.review_${id}`, name: `Review ${id}`, abilityTags: ['damage'], target: 'enemy', range: 12, cooldown: 2, mp: 1,
    effects: [{ effect: { kind: 'damage', amount: 2, to: 'other' } }], useWhen: [[{ kind: 'foesInSight' }]], prefer,
  });
const STRONGEST = enemyBolt('strongest', ['strongest']);
const NEAREST = enemyBolt('nearest', ['nearest']);
const LOWEST = enemyBolt('lowest', ['lowestHp']);

const hero = (name: string, abilities: string[], extra: Partial<AdventurerConfig> = {}): AdventurerConfig => ({
  name, classId: 'class.vanguard', raceId: 'race.human', abilities, ...extra,
});

function setup(party: AdventurerConfig[]): { state: RunState; heroes: AiActor[] } {
  const state = createRun({ party, floorText: HALL, depth: 1, monsters: false, habitSlots: 1 }, 1);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const heroes = state.party.map((id, i) => {
    const h = getEntity(state, id as EntityId) as AiActor;
    h.pos = { x: 1 + i, y: 1 };
    h.actor.mp = 5;
    return h;
  });
  return { state, heroes };
}
const foe = (state: RunState, x: number, y = 1): AiActor => spawnMonster(state, RAT, 'd1', { x, y }) as AiActor;
const targetOf = (state: RunState, actor: AiActor): number | undefined => (chooseRule({ state, actor })?.request as { target?: number } | undefined)?.target;

describe('target preferences that measure the target', () => {
  it('strongest picks the foe with the most HP, whatever the Focus would say', () => {
    const { state, heroes } = setup([hero('Mira', [STRONGEST.id])]);
    const [mira] = heroes as [AiActor];
    const weak = foe(state, 3);
    const strong = foe(state, 9);
    weak.actor.hp = 2;
    strong.actor.hp = 30;
    expect(targetOf(state, mira)).toBe(strong.id);
  });

  it('nearest picks the closest foe, and lowestHp the one with the lowest share of HP left', () => {
    const near = setup([hero('Mira', [NEAREST.id])]);
    const [mira] = near.heroes as [AiActor];
    const close = foe(near.state, 4);
    const far = foe(near.state, 9);
    close.actor.hp = 30;
    far.actor.hp = 1;
    expect(targetOf(near.state, mira)).toBe(close.id);
    const low = setup([hero('Mira', [LOWEST.id])]);
    const [cole] = low.heroes as [AiActor];
    const a = foe(low.state, 4);
    const b = foe(low.state, 9);
    a.actor.hp = 30;
    b.actor.hp = 1;
    expect(targetOf(low.state, cole)).toBe(b.id);
  });
});

describe('controls and shoves wake monsters', () => {
  const STUN = defineAbility({
    ...base, id: 'ability.review_stun', name: 'Review Stun', abilityTags: ['control'], target: 'enemy', range: 6, cooldown: 4,
    effects: [{ effect: { kind: 'applyStatus', status: 'status.stunned', turns: 1, to: 'other' } }],
  });
  const SHOVE = defineAbility({
    ...base, id: 'ability.review_shove', name: 'Review Shove', abilityTags: ['control'], target: 'enemy', range: 3, cooldown: 4,
    effects: [{ effect: { kind: 'pushBack', tiles: 1, to: 'other' } }],
  });

  it.each([STUN, SHOVE])('alerts the monster $name hits, though it does no damage', (ability) => {
    const { state, heroes } = setup([hero('Mira', [ability.id])]);
    const [mira] = heroes as [AiActor];
    const rat = foe(state, 3);
    expect(rat.monster?.alert).toBeUndefined();
    runCast(state, mira, ability, rat, () => undefined);
    expect(rat.monster?.alert).toMatchObject({ pos: { x: mira.pos.x, y: mira.pos.y } });
  });
});

describe('use-when trace', () => {
  it('names a missing status by its name, not its id', () => {
    const ability = defineAbility({
      ...base, id: 'ability.review_lacks', name: 'Review Lacks', abilityTags: ['buff'], target: 'self', cooldown: 4,
      effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3 } }],
    });
    const { state, heroes } = setup([hero('Mira', [ability.id])]);
    const [mira] = heroes as [AiActor];
    const res = resolveAbility(state, mira, ability);
    const judged = judgeClause({ state, caster: mira, def: ability, res, affected: affectedSet(state, mira, ability, res) }, { kind: 'lacksStatus', status: 'status.hasted' });
    expect(judged.ok).toBe(true);
    expect(judged.detail).toBe('1 without Hasted');
  });
});

describe('a ranged ability strike at point-blank', () => {
  const VOLLEY = defineAbility({
    ...base, id: 'ability.review_volley', name: 'Review Volley', abilityTags: ['damage'], target: 'enemy', range: 'weapon', cooldown: 1,
    strike: { weapon: 'ranged' }, effects: [],
  });

  it('is less accurate against an adjacent foe than against one a few tiles away', () => {
    let near = 0;
    let far = 0;
    for (let seed = 1; seed <= 300; seed++) {
      for (const gap of [1, 3]) {
        const state = createRun({ party: [hero('Lore', [VOLLEY.id], { classId: 'class.lorekeeper' })], floorText: HALL, depth: 1, monsters: false }, seed);
        const caster = getEntity(state, state.party[0] as EntityId) as ActorEntity;
        expect(equippedIn(caster, 'mainHand')?.def).toBe('item.sling');
        caster.pos = { x: 2, y: 1 };
        const rat = spawnMonster(state, RAT, 'd1', { x: 2 + gap, y: 1 }) as ActorEntity;
        rat.actor.hp = 1000;
        const events: SimEvent[] = [];
        runCast(state, caster, VOLLEY, rat, (e) => events.push({ ...e, turn: 0 } as SimEvent));
        const hit = events.some((e) => e.type === 'attacked' && e.actor === caster.id);
        if (hit && gap === 1) near += 1;
        if (hit && gap === 3) far += 1;
      }
    }
    // 65% against 75% to hit: about 30 hits apart in 300 shots each.
    expect(far - near).toBeGreaterThan(12);
  });
});

describe('the resolved cooldown cap and the ranking of sources', () => {
  const TREE = defineTalentTree({ id: 'talent_tree.review_vanguard', name: 'Review', description: 'Test tree.', tags: [], classId: 'class.vanguard', order: 0 });
  const HEAL_COSTLY = defineAbility({
    ...base, id: 'ability.review_heal_costly', name: 'Review Costly Heal', abilityTags: ['heal'], target: 'self', cooldown: 4, mp: 3,
    effects: [{ effect: { kind: 'heal', amount: 6 } }], useWhen: [[{ kind: 'selfHpBelow', percent: 90 }]],
  });
  const HEAL_PLAIN = defineAbility({
    ...base, id: 'ability.review_heal_plain', name: 'Review Plain Heal', abilityTags: ['heal'], target: 'self', cooldown: 4, mp: 2,
    effects: [{ effect: { kind: 'heal', amount: 6 } }], useWhen: [[{ kind: 'selfHpBelow', percent: 90 }]],
  });
  const CHEAPER = defineTalent({
    id: 'talent.review_cheaper', name: 'Review Cheaper', description: 'Makes the costly heal cheaper.', hint: 'Test.', tags: [], tree: TREE.id, kind: 'upgrade', row: 1, column: 0, maxRank: 1,
    grants: [{ kind: 'abilityMod', abilities: [HEAL_COSTLY.id], mpAdd: -2 }],
  });
  const LONGER = defineTalent({
    id: 'talent.review_longer', name: 'Review Longer', description: 'Lengthens the plain heal cooldown.', hint: 'Test.', tags: [], tree: TREE.id, kind: 'upgrade', row: 1, column: 1, maxRank: 1,
    grants: [{ kind: 'abilityMod', abilities: [HEAL_PLAIN.id], cooldownAdd: 3 }],
  });

  it('ranks equal-power abilities by the MP and cooldown the caster really has', () => {
    const { state, heroes } = setup([hero('Mira', [HEAL_COSTLY.id, HEAL_PLAIN.id], { talents: { [CHEAPER.id]: 1 } })]);
    const [mira] = heroes as [AiActor];
    mira.actor.hp = 5;
    // Costly Heal now costs 1 MP against the plain heal's 2, though its own def says 3.
    expect(resolveAbility(state, mira, HEAL_COSTLY).mp).toBe(1);
    const sources = sourcesByTag({ state, actor: mira }, 'heal').flatMap((s) => (s.kind === 'ability' ? [s.def.id] : []));
    expect(sources).toEqual([HEAL_COSTLY.id, HEAL_PLAIN.id]);
    const best = bestByTag({ state, actor: mira }, 'heal');
    expect(best?.kind === 'ability' ? best.def.id : null).toBe(HEAL_COSTLY.id);
  });

  it('caps a running cooldown at the larger of the def and the resolved one, and the invariant uses the cap', () => {
    const { state, heroes } = setup([hero('Mira', [HEAL_PLAIN.id], { talents: { [LONGER.id]: 1 } })]);
    const [mira] = heroes as [AiActor];
    expect(resolveAbility(state, mira, HEAL_PLAIN).cooldown).toBe(7);
    expect(cooldownCap(state, mira, HEAL_PLAIN)).toBe(7);
    mira.actor.cooldowns = { [HEAL_PLAIN.id]: 7 };
    expect(checkInvariants(state)).toEqual([]);
    mira.actor.cooldowns = { [HEAL_PLAIN.id]: 8 };
    expect(checkInvariants(state).join('\n')).toContain('cooldown 8');
    // A shortened ability keeps the def's own length as the cap, so a cooldown already running is never "too long".
    const shorter = setup([hero('Bram', [HEAL_PLAIN.id])]);
    const [bram] = shorter.heroes as [AiActor];
    expect(cooldownCap(shorter.state, bram, HEAL_PLAIN)).toBe(4);
  });
});
