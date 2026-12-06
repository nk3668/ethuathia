/**
 * ETH-218: the self would-fall trigger. A holder with a `selfWouldFall` ability that would be taken
 * to 0 HP stays at 1 instead, once a floor (`oncePerFloor`) or on a cooldown, and may gain a status.
 * It catches any lethal damage (a blow, a spell, a burning tick), works while Stunned, comes after a
 * Ward and a Guard's redirect, and goes before an ally's Last Bastion. Test-only abilities.
 */
import { describe, expect, it } from 'vitest';
import { ABILITY_KIND, abilityProblems, defineAbility } from '../../src/content';
import type { AbilityDef, AbilityTrigger } from '../../src/content';
import { applyStatus, checkInvariants, createRun, deserialize, getEntity, getFloor, getMemory, serialize, spawnMonster } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { fireTrigger, runEffect } from '../../src/sim/stats/effects';
import { strike } from '../../src/sim/combat/strike';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const base = { tags: [] as string[], hint: 'Test.', description: 'Test.', abilityTags: ['buff' as const] };
const UNY = defineAbility({
  ...base,
  id: 'ability.t218_unyielding',
  name: 'T218 Unyielding',
  trigger: 'selfWouldFall',
  intercept: { leaveAt: 1 },
  oncePerFloor: true,
  cooldown: 1,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'self' } }],
});
const RAGE = defineAbility({
  ...base,
  id: 'ability.t218_rage',
  name: 'T218 Rage',
  trigger: 'selfWouldFall',
  intercept: { leaveAt: 1 },
  cooldown: 80,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'self' } }],
});
/** Mira's ability when the test wants her to catch nobody. */
const QUIET = defineAbility({
  ...base,
  id: 'ability.t218_quiet',
  name: 'T218 Quiet',
  trigger: 'kill',
  cooldown: 9,
  effects: [{ effect: { kind: 'heal', amount: 1 } }],
});
const BASTION = defineAbility({
  ...base,
  id: 'ability.t218_bastion',
  name: 'T218 Bastion',
  trigger: 'allyWouldFall',
  radius: 3,
  intercept: { leaveAt: 1 },
  cooldown: 50,
  effects: [{ effect: { kind: 'applyStatus', status: 'status.hasted', turns: 3, to: 'other' } }],
});

const W = 20;
const wall = '#'.repeat(W);
const ROWS = [wall, `#@${'.'.repeat(W - 3)}#`, `#${'.'.repeat(W - 2)}#`, wall];
const none = () => undefined;

function build(bram: string[], mira: string[] = []): { state: RunState; bram: AiActor; mira: AiActor; out: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const state = createRun(
    {
      party: [
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human', abilities: bram },
        { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', abilities: mira.length === 0 ? [QUIET.id] : mira },
      ],
      floorText: ROWS,
      depth: 1,
      monsters: false,
    },
    4,
  );
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const [b, m] = state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor];
  b.pos = { x: 1, y: 1 };
  m.pos = { x: 2, y: 2 };
  const out: SimEvent[] = [];
  return { state, bram: b, mira: m, out, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent) };
}

const lethal = (s: RunState, victim: AiActor, emit: (e: Omit<SimEvent, 'turn'>) => void, source = 'test') =>
  runEffect({ state: s, emit, self: victim.id, source, potency: 1 }, { kind: 'damage', amount: 999 });
const fired = (out: SimEvent[]) => out.filter((e) => e.type === 'abilityTriggered').map((e) => (e.type === 'abilityTriggered' ? e.ability : ''));

describe('selfWouldFall', () => {
  it('leaves the holder at 1 HP, applies its status and logs it', () => {
    const { state, bram, out, emit } = build([RAGE.id]);
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(fired(out)).toEqual([RAGE.id]);
    expect(bram.stats?.statuses.map((s) => s.status)).toContain('status.hasted');
    expect(bram.actor.cooldowns?.[RAGE.id]).toBe(80);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('with a cooldown it does not fire again until the cooldown is over', () => {
    const { state, bram, out, emit } = build([RAGE.id]);
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(0);
    expect(fired(out)).toEqual([RAGE.id]);
    // Back on its feet and recovered: it fires again, with no floor limit.
    const next = build([RAGE.id]);
    next.bram.actor.hp = 5;
    lethal(next.state, next.bram, next.emit);
    Reflect.deleteProperty(next.bram.actor.cooldowns ?? {}, RAGE.id);
    next.bram.actor.hp = 5;
    lethal(next.state, next.bram, next.emit);
    expect(next.bram.actor.hp).toBe(1);
  });

  it('once a floor: used up on that floor whatever the cooldown, fresh on the next floor', () => {
    const { state, bram, out, emit } = build([UNY.id]);
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(bram.actor.floorUses).toEqual({ [UNY.id]: ['d1'] });
    expect(checkInvariants(state)).toEqual([]);

    bram.actor.cooldowns = {};
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(0);
    expect(fired(out)).toEqual([UNY.id]);

    const next = build([UNY.id]);
    next.bram.actor.hp = 5;
    lethal(next.state, next.bram, next.emit);
    next.bram.actor.cooldowns = {};
    next.bram.floor = 'd2';
    next.bram.actor.hp = 5;
    lethal(next.state, next.bram, next.emit);
    expect(next.bram.actor.hp).toBe(1);
    expect(next.bram.actor.floorUses).toEqual({ [UNY.id]: ['d1', 'd2'] });
  });

  it('catches a blow, and a burning tick', () => {
    const { state, bram, out, emit } = build([RAGE.id]);
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 }) as AiActor;
    if (rat.stats !== undefined) rat.stats.base.damage = 500;
    bram.actor.hp = 1;
    for (let i = 0; i < 40 && fired(out).length === 0; i++) strike(state, rat, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(fired(out)).toEqual([RAGE.id]);

    const burn = build([RAGE.id]);
    applyStatus(burn.state, burn.bram, 'status.burning', 5, none);
    burn.bram.actor.hp = 1;
    fireTrigger(burn.state, burn.bram, 'trigger.turn_start', burn.emit);
    expect(burn.bram.actor.hp).toBe(1);
    expect(fired(burn.out)).toEqual([RAGE.id]);
  });

  it('works while Stunned or Silenced', () => {
    for (const status of ['status.stunned', 'status.silenced']) {
      const { state, bram, out, emit } = build([RAGE.id]);
      applyStatus(state, bram, status, 5, none);
      bram.actor.hp = 5;
      lethal(state, bram, emit);
      expect(bram.actor.hp, status).toBe(1);
      expect(fired(out)).toEqual([RAGE.id]);
    }
  });

  it('never raises HP: at 1 HP and leaveAt 1 the blow is cut to nothing', () => {
    const { state, bram, emit } = build([RAGE.id]);
    bram.actor.hp = 1;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
  });

  it('a Ward absorbs first; a blow it fully stops spends nothing', () => {
    const { state, bram, out, emit } = build([RAGE.id]);
    runEffect({ state, emit, self: bram.id, source: 'test', potency: 1 }, { kind: 'ward', amount: 5000, turns: 8 });
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(5);
    expect(fired(out)).toEqual([]);
  });

  it('a Guard takes the redirected blow and its own save, not the guarded ally', () => {
    const { state, bram, mira, out, emit } = build([UNY.id], [RAGE.id]);
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 }) as AiActor;
    if (rat.stats !== undefined) rat.stats.base.damage = 500;
    mira.pos = { x: 1, y: 2 };
    applyStatus(state, bram, 'status.guarded', 9, none, 1, false, mira);
    bram.actor.hp = 3;
    mira.actor.hp = 3;
    for (let i = 0; i < 40 && fired(out).length === 0; i++) strike(state, rat, bram, emit);
    expect(fired(out)).toEqual([RAGE.id]);
    expect(mira.actor.hp).toBe(1);
    expect(bram.actor.hp).toBe(3);
    expect(bram.actor.floorUses).toBeUndefined();
  });

  it("goes before an ally's Last Bastion, which is not spent and works on the next blow", () => {
    const { state, bram, mira, out, emit } = build([UNY.id], [BASTION.id]);
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(fired(out)).toEqual([UNY.id]);
    expect(mira.actor.cooldowns?.[BASTION.id]).toBeUndefined();

    bram.actor.cooldowns = {};
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(fired(out)).toEqual([UNY.id, BASTION.id]);
  });

  it("Last Bastion still catches the holder when the holder's own save is on cooldown", () => {
    const { state, bram, out, emit } = build([RAGE.id], [BASTION.id]);
    bram.actor.cooldowns = { [RAGE.id]: 40 };
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(fired(out)).toEqual([BASTION.id]);
  });
});

describe('selfWouldFall content', () => {
  const partial = (patch: Partial<AbilityDef>) => ({ ...base, id: 'ability.t218_x', name: 'X', cooldown: 5, effects: [{ effect: { kind: 'heal', amount: 1 } }], ...patch }) as AbilityDef;

  it('is valid with an intercept and no radius', () => {
    expect(abilityProblems(UNY)).toEqual([]);
    expect(ABILITY_KIND.check?.([UNY, RAGE])).toEqual([]);
  });

  it('rejects a missing intercept, a radius, and oncePerFloor on other kinds', () => {
    expect(abilityProblems(partial({ trigger: 'selfWouldFall' }))).toContain('selfWouldFall needs intercept');
    expect(abilityProblems(partial({ trigger: 'selfWouldFall', intercept: { leaveAt: 1 }, radius: 2 }))).toContain('only allyWouldFall has a radius');
    expect(abilityProblems(partial({ trigger: 'kill', oncePerFloor: true }))).toContain('oncePerFloor is only for allyWouldFall and selfWouldFall');
    expect(abilityProblems(partial({ target: 'self', useWhen: [[{ kind: 'isSelf' }]], oncePerFloor: true }))).toContain(
      'oncePerFloor is only for allyWouldFall and selfWouldFall',
    );
  });

  it('accepts an intercept-only selfWouldFall ability with empty effects and persists floorUses across save/load', () => {
    const bare = defineAbility({
      ...base,
      id: 'ability.t218_bare_iny',
      name: 'T218 Bare Save',
      trigger: 'selfWouldFall',
      intercept: { leaveAt: 1 },
      oncePerFloor: true,
      cooldown: 1,
      effects: [],
    });
    expect(abilityProblems(bare)).toEqual([]);
    const { state, bram, out, emit } = build([bare.id]);
    bram.actor.hp = 5;
    lethal(state, bram, emit);
    expect(bram.actor.hp).toBe(1);
    expect(fired(out)).toEqual([bare.id]);
    expect(bram.actor.floorUses).toEqual({ [bare.id]: ['d1'] });
    const roundTrip = deserialize(serialize(state));
    expect(getEntity(roundTrip, bram.id).actor?.floorUses).toEqual({ [bare.id]: ['d1'] });
    expect(checkInvariants(roundTrip)).toEqual([]);
  });

  it('the floor-use invariant flags an empty floorUses map as well as an invalid ability', () => {
    const { state, bram } = build([RAGE.id]);
    bram.actor.floorUses = {};
    expect(checkInvariants(state).join('\n')).toContain('empty floorUses');
    bram.actor.floorUses = { [RAGE.id]: ['d1'] };
    expect(checkInvariants(state).join('\n')).toContain('floor uses');
  });
});

describe('every ability trigger has a firing test (section 11.6)', () => {
  // A new trigger kind fails to compile here until it names the test that fires it.
  const FIRING_TESTS: Record<AbilityTrigger, string> = {
    kill: 'test/sim/abilityEdges.test.ts (Tithe) and test/sim/abilities.test.ts',
    allyWouldFall: 'test/sim/abilityEdges.test.ts (Bastion) and this file',
    selfWouldFall: 'this file',
  };
  it('names a test for each', () => {
    for (const [trigger, where] of Object.entries(FIRING_TESTS)) expect(where, trigger).not.toBe('');
  });
});
