/** ETH-259: a lethally hit sleeper alerts its group before the kill is settled. */
import { describe, expect, it } from 'vitest';
import { defineAbility } from '../../src/content';
import { createRun, getEntity, isAsleep, makeNoise, moveEntity, spawnMonster } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';

const wall = '#'.repeat(40);
const HALL = [wall, `#@${'.'.repeat(37)}#`, `#${'.'.repeat(38)}#`, wall];
const spell = (amount: number, area = false) => defineAbility({
  id: `ability.test_wake_${amount}_${area}`,  name: 'Test bolt', description: 'Test.', hint: 'Test.', tags: [], abilityTags: ['damage'],
  target: 'enemy', range: 6, cooldown: 0, ...(area ? { radius: 2 } : {}),
  effects: [{ effect: { kind: 'damage', amount, to: 'other' } }, { effect: { kind: 'damage', amount: 1, to: 'other' } }],
});

const LETHAL = spell(999);
const NONLETHAL = spell(1);
const AREA = spell(999, true);

function encounter(sighted = true) {
  const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], floorText: HALL, depth: 1, monsters: false }, 1);
  const [casterId] = state.party;
  if (casterId === undefined) throw new Error('Expected a caster');
  const caster = getEntity(state, casterId) as ActorEntity;
  const sleeper = (x: number, y: number, groupId: number) => {
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x, y }, undefined, { asleep: true, groupId }) as ActorEntity;
    if (rat.monster === undefined) throw new Error('Expected a monster');
    rat.monster.sighted = sighted;
    return rat;
  };
  const victim = sleeper(4, 1, 1);
  const mate = sleeper(5, 1, 1);
  const unrelated = sleeper(6, 1, 2);
  return { state, caster, victim, mate, unrelated };
}

function cast(state: RunState, caster: ActorEntity, victim: ActorEntity, amount: number, area = false): SimEvent[] {
  const events: SimEvent[] = [];
  runCast(state, caster, (area ? AREA : amount === 999 ? LETHAL : NONLETHAL), victim, (event) => events.push({ ...event, turn: state.turn } as SimEvent));
  return events;
}

describe('spell damage on sleeping groups', () => {
  it.each([true, false])('wakes and alerts packmates on a lethal=%s hit even when noise fails', (lethal) => {
    const { state, caster, victim, mate, unrelated } = encounter();
    const noiseOnly = structuredClone(state);
    makeNoise(noiseOnly, 'd1', victim.pos, () => undefined, getEntity(noiseOnly, caster.id));
    expect(isAsleep(getEntity(noiseOnly, mate.id))).toBe(true);
    expect(isAsleep(getEntity(noiseOnly, unrelated.id))).toBe(true);
    if (!lethal) victim.actor.hp = 100;
    const events = cast(state, caster, victim, lethal ? 999 : 1);
    expect(isAsleep(mate)).toBe(false);
    expect(mate.monster?.alert?.pos).toEqual(caster.pos);
    expect(isAsleep(unrelated)).toBe(true);
    expect(events.filter((e) => e.type === 'monsterWoke')).toMatchObject([
      lethal ? { monster: mate.id, cause: 'ally', kin: 0, by: caster.id } : { monster: victim.id, cause: 'damage', kin: 1, by: caster.id },
    ]);
    const kills = events.filter((e) => e.type === 'killed');
    if (lethal) expect(kills).toMatchObject([{ killer: caster.id, victim: victim.id }]);
    else expect(kills).toEqual([]);
  });

  it('keeps an unseen group wake private', () => {
    const { state, caster, victim, mate } = encounter(false);
    const events = cast(state, caster, victim, 999);
    expect(isAsleep(mate)).toBe(false);
    expect(events.filter((e) => e.type === 'monsterWoke')).toEqual([]);
  });

  it('settles each area victim once and emits one group wake for multiple effects', () => {
    const { state, caster, victim, mate, unrelated } = encounter();
    // Leave a living packmate outside the radius to report the wake (ETH-264).
    moveEntity(state, mate.id, 'd1', { x: 7, y: 1 });
    moveEntity(state, unrelated.id, 'd1', { x: 8, y: 1 });
    const other = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 2 }, undefined, { groupId: 1 }) as ActorEntity;
    const events = cast(state, caster, victim, 999, true);
    expect(isAsleep(mate)).toBe(false);
    expect(events.filter((e) => e.type === 'monsterWoke')).toMatchObject([
      { monster: mate.id, cause: 'ally', kin: 0, by: caster.id },
    ]);
    expect(events.filter((e) => e.type === 'killed')).toMatchObject([
      { killer: caster.id, victim: victim.id }, { killer: caster.id, victim: other.id },
    ]);
  });

  it('settles all sleepers in a lethal splash without reporting a dead packmate waking', () => {
    const { state, caster, victim, mate, unrelated } = encounter();
    const events = cast(state, caster, victim, 999, true);
    expect(events.filter((e) => e.type === 'monsterWoke')).toEqual([]);
    expect(events.filter((e) => e.type === 'killed')).toMatchObject(
      [victim, mate, unrelated].map((rat) => ({ killer: caster.id, victim: rat.id })),
    );
  });
});
