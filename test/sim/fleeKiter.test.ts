/**
 * A flight that cannot shake a faster ranged kiter gives up (ETH-320): a hurt hero running from a Swift Hexspitting foe
 * used to alternate flee and rush for thousands of turns; now the flight ends after `FLEE_FUTILE_TURNS`, one `stuck`
 * event says why, and the hero fights.
 */
import { describe, expect, it } from 'vitest';
import { checkInvariants, createRun, deserialize, FLEE_FUTILE_MEMORY, FLEE_FUTILE_TURNS, getEntity, serialize, spawnMonster, step } from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const W = 70;
const wall = '#'.repeat(W);
// A hall three tiles tall with a dead end at each side: the hero starts in the middle, the foe to its east.
const HALL = [wall, `#${'.'.repeat(W - 2)}#`, `#${'.'.repeat(30)}@${'.'.repeat(W - 33)}#`, `#${'.'.repeat(W - 2)}#`, wall];
const KITER = { templates: ['template.swift', 'template.hexspitting'] };

type Stuck = Extract<SimEvent, { type: 'stuck' }>;

function setup(templates: readonly string[] = KITER.templates, defId = 'monster.pollen_mites'): { state: RunState; hero: AiActor; foe: AiActor } {
  const state = createRun({ party: [HERO], floorText: HALL, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  const foe = spawnMonster(state, defId, 'd1', { x: 36, y: 2 }, { templates: [...templates] }) as AiActor;
  hero.actor.hp = Math.round(hero.actor.hp * 0.3);
  return { state, hero, foe };
}

describe('futile flight (ETH-320)', () => {
  it('gives up running from a faster ranged foe, says so once, and fights', () => {
    const { state, hero, foe } = setup();
    const stuck: Stuck[] = [];
    const intents: string[] = [];
    const wounded = hero.actor.hp;
    for (let i = 0; i < 400 && hero.actor.hp > 0 && foe.actor.hp > 0; i++) {
      // The hex would kill a hero this hurt in a few turns; hold HP so the test sees only the decisions.
      hero.actor.hp = wounded;
      for (const e of step(state, [])) if (e.type === 'stuck') stuck.push(e);
      intents.push(hero.ai.memory.intent?.action ?? '-');
    }
    const giveUps = stuck.filter((s) => s.detail.includes("can't shake it"));
    expect(giveUps).toHaveLength(1);
    expect((giveUps[0] as Stuck).detail).toContain('pollen-mites');
    expect(hero.ai.memory.futile?.foes).toContain(foe.id);
    // The flight lasted about FLEE_FUTILE_TURNS decisions, not for ever: nothing flees after the give-up while it lasts.
    const flights = intents.filter((a) => a === 'act.flee').length;
    expect(flights).toBeLessThanOrEqual(FLEE_FUTILE_TURNS + 2);
    expect(flights).toBeGreaterThan(0);
    // Flee and rush no longer alternate.
    let flips = 0;
    for (let i = 1; i < intents.length; i++) if (intents[i] !== intents[i - 1] && (intents[i] === 'act.flee' || intents[i - 1] === 'act.flee')) flips++;
    expect(flips).toBeLessThan(10);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps fleeing a slower ranged foe: no give-up', () => {
    const { state, hero } = setup([], 'monster.tarn_spitter');
    const stuck: Stuck[] = [];
    const wounded = hero.actor.hp;
    for (let i = 0; i < 200; i++) {
      hero.actor.hp = wounded;
      for (const e of step(state, [])) if (e.type === 'stuck') stuck.push(e);
    }
    expect(hero.ai.memory.futile).toBeUndefined();
    expect(stuck.filter((s) => s.detail.includes("can't shake it"))).toHaveLength(0);
  });

  it('resets the count when the pursuer is out of reach, and ignores the kiter only until the memory runs out', () => {
    const { state, hero, foe } = setup();
    const wounded = hero.actor.hp;
    for (let i = 0; i < 6; i++) {
      hero.actor.hp = wounded;
      step(state, []);
    }
    expect(hero.ai.memory.fleeing?.chased ?? 0).toBeGreaterThan(0);
    foe.pos = { x: 68, y: 1 };
    hero.pos = { x: 1, y: 3 };
    step(state, []);
    expect(hero.ai.memory.fleeing?.chased).toBeUndefined();
    hero.ai.memory.futile = { foes: [foe.id], until: state.turn + 1 };
    step(state, []);
    step(state, []);
    expect(hero.ai.memory.futile).toBeUndefined();
  });

  it('still flees other threats while a kiter is ignored', () => {
    const { state, hero, foe } = setup();
    hero.ai.memory.futile = { foes: [foe.id], until: state.turn + FLEE_FUTILE_MEMORY };
    hero.actor.hp = 5;
    foe.pos = { x: 36, y: 2 };
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 33, y: 2 }) as AiActor;
    step(state, []);
    step(state, []);
    expect(hero.ai.memory.fleeing).not.toBeNull();
    expect(rat.actor.hp).toBeGreaterThan(0);
  });

  it('the invariant rejects a bad chased count or futile record', () => {
    const { state, hero } = setup();
    hero.ai.memory.futile = { foes: [], until: state.turn };
    expect(checkInvariants(state).join()).toContain('invalid futile');
    delete hero.ai.memory.futile;
    hero.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0, chased: -1 };
    expect(checkInvariants(state).join()).toContain('fleeing.chased');
  });

  it('round-trips through a save, with the fields set and without them (old saves have none)', () => {
    const { state, hero, foe } = setup();
    const plain = deserialize(serialize(state));
    expect((getEntity(plain, hero.id) as AiActor).ai.memory.futile).toBeUndefined();
    expect(checkInvariants(plain)).toEqual([]);
    hero.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0, chased: 5 };
    hero.ai.memory.futile = { foes: [foe.id], until: state.turn + FLEE_FUTILE_MEMORY, say: 'the foe' };
    const copy = deserialize(serialize(state));
    expect((getEntity(copy, hero.id) as AiActor).ai.memory.futile).toEqual(hero.ai.memory.futile);
    expect((getEntity(copy, hero.id) as AiActor).ai.memory.fleeing?.chased).toBe(5);
    expect(checkInvariants(copy)).toEqual([]);
    expect(serialize(copy)).toBe(serialize(state));
  });
});
