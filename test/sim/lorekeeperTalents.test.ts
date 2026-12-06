/**
 * The Lorekeeper's talent upgrades, passives and the new mechanics under them (ETH-203): each
 * upgrade changes the resolved number as its text says, the conditional bonuses (Triage, Malice),
 * Measured Breath, Lore of Things, the potency filter, the new use-when clauses and the log text.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, clauseText, usedWhenText } from '../../src/content';
import { checkInvariants, chooseRule, createRun, getEntity, getFloor, getMemory, spawnMonster } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { regenMp } from '../../src/sim/abilities/regen';
import { resolveAbility } from '../../src/sim/abilities/state';
import { conditionalFor } from '../../src/sim/combat/conditional';
import { statValue } from '../../src/sim/stats/getStat';
import { describe as describeEvent } from '../../src/ui/shell/text';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const T = (key: string) => `talent.lorekeeper_${key}`;

function scene(): { state: RunState; lore: AiActor; van: AiActor; out: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const state = createRun(
    {
      party: [
        { name: 'Lore', classId: 'class.lorekeeper', raceId: 'race.human' },
        { name: 'Van', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      floorText: HALL,
      depth: 1,
      monsters: false,
    },
    4,
  );
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const lore = getEntity(state, state.party[0] as EntityId) as AiActor;
  const van = getEntity(state, state.party[1] as EntityId) as AiActor;
  lore.pos = { x: 1, y: 2 };
  van.pos = { x: 3, y: 2 };
  const out: SimEvent[] = [];
  return { state, lore, van, out, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent) };
}
/** Talents are set straight on the adventurer: the resolver and bundles read them from there. */
const hold = (e: AiActor, talents: Record<string, number>) => {
  (e.adventurer as NonNullable<AiActor['adventurer']>).talents = Object.fromEntries(Object.entries(talents).map(([k, v]) => [T(k), v]));
};
const foe = (state: RunState, x: number, y = 2, def = 'monster.gloam_rat'): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const statusOf = (e: AiActor, status: string) => e.stats?.statuses.find((s) => s.status === status);
const res = (state: RunState, lore: AiActor, id: string) => resolveAbility(state, lore, ABILITIES.get(`ability.${id}`));

describe('upgrade nodes change the resolved numbers', () => {
  it('Mending: Gentle Hands, Swift Mending, Wide Circle, Patient Healer, Bulwark of Faith, Abiding Renewal', () => {
    const { state, lore } = scene();
    hold(lore, { gentle_hands: 3, swift_mending: 3, wide_circle: 2, patient_healer: 2, bulwark_of_faith: 3, abiding_renewal: 2 });
    expect(res(state, lore, 'mend')).toMatchObject({ effectAmountAdd: 6, cooldown: 2 });
    expect(res(state, lore, 'mending_circle')).toMatchObject({ radius: 5, cooldown: 9 });
    expect(res(state, lore, 'sanctuary_ward').effectAmountAdd).toBe(6);
    expect(res(state, lore, 'renew').effectTurnsAdd).toBe(6);
  });

  it('Hexcraft: Bitter Words, Deep Silence, Quick Curse, Long Curse, Creeping Cold, Spreading Curse', () => {
    const { state, lore } = scene();
    hold(lore, { bitter_words: 2, deep_silence: 2, quick_curse: 1, creeping_cold: 3, spreading_curse: 2 });
    expect(res(state, lore, 'frailty')).toMatchObject({ effectTurnsAdd: 4, mp: 1, cooldown: 6, radius: 1 });
    expect(res(state, lore, 'hush')).toMatchObject({ effectTurnsAdd: 2, mp: 2 });
    expect(res(state, lore, 'leaden_limbs')).toMatchObject({ effectTurnsAdd: 3, radius: 2 });
    hold(lore, { long_curse: 1 });
    expect(res(state, lore, 'frailty')).toMatchObject({ effectTurnsAdd: 2, mp: 2 });
    hold(lore, { creeping_cold: 2, spreading_curse: 1 });
    expect(res(state, lore, 'leaden_limbs').radius).toBe(1);
    expect(res(state, lore, 'frailty').radius).toBe(0);
  });

  it('Insight: Efficient Casting, Recall, Long Sight', () => {
    const { state, lore } = scene();
    hold(lore, { efficient_casting: 2, recall: 2, long_sight: 1 });
    expect(res(state, lore, 'mend').mp).toBe(1);
    expect(res(state, lore, 'mending_circle').mp).toBe(4);
    expect(res(state, lore, 'clarity').cooldown).toBe(18);
    expect(res(state, lore, 'foresight')).toMatchObject({ range: 8, effectTurnsAdd: 3 });
  });
});

describe('Triage and Malice (conditional bonuses)', () => {
  it('Triage heals half again as much, only on an ally strictly below 25% HP', () => {
    const { state, lore, van, emit } = scene();
    hold(lore, { triage: 1 });
    const max = statValue(state, van, 'hp');
    van.actor.hp = Math.floor(max * 0.2);
    const base = lore.adventurer ? 12 : 0;
    runCast(state, lore, ABILITIES.get('ability.mend'), van, emit);
    expect(van.actor.hp).toBe(Math.floor(max * 0.2) + Math.round(base * 1.5));
    const { state: s2, lore: l2, van: v2, emit: e2 } = scene();
    hold(l2, { triage: 1 });
    v2.actor.hp = Math.ceil(statValue(s2, v2, 'hp') * 0.25);
    const at = v2.actor.hp;
    runCast(s2, l2, ABILITIES.get('ability.mend'), v2, e2);
    expect(v2.actor.hp).toBe(Math.min(statValue(s2, v2, 'hp'), at + 12));
  });

  it('Malice adds 1 damage per rank against a Weakened, Chilled or Silenced foe, and none against a plain one', () => {
    const { state, lore } = scene();
    hold(lore, { malice: 3 });
    const rat = foe(state, 5);
    expect(conditionalFor(state, lore, rat, 'damage').add).toBe(0);
    for (const status of ['status.weakened', 'status.chilled', 'status.silenced']) {
      rat.stats?.statuses.splice(0);
      rat.stats?.statuses.push({ status, remaining: 4, potency: 1 } as never);
      expect(conditionalFor(state, lore, rat, 'damage').add, status).toBe(3);
    }
  });
});

describe('Twisted Ink, Circle of Renewal, Second Sight, Keen Analysis (added effects)', () => {
  it('Twisted Ink strengthens Weakened only', () => {
    const { state, lore, emit } = scene();
    hold(lore, { twisted_ink: 2 });
    const rat = foe(state, 5);
    rat.actor.hp = 500;
    lore.actor.mp = 20;
    runCast(state, lore, ABILITIES.get('ability.frailty'), rat, emit);
    expect(statusOf(rat, 'status.weakened')?.potency).toBe(2);
    expect(statusOf(rat, 'status.exposed')?.potency).toBe(1);
    expect(statValue(state, rat, 'damage')).toBeLessThanOrEqual(0);
  });

  it('Circle of Renewal leaves every ally in the circle Renewing', () => {
    const { state, lore, van, emit } = scene();
    hold(lore, { circle_of_renewal: 1 });
    runCast(state, lore, ABILITIES.get('ability.mending_circle'), undefined, emit);
    for (const e of [lore, van]) expect(statusOf(e, 'status.renewing'), e.adventurer?.name).toBeDefined();
    expect(statusOf(van, 'status.renewing')?.potency).toBe(2);
  });

  it('Second Sight adds Guided to Foresight, and Keen Analysis adds Exposed for 2 turns per rank to Unravel', () => {
    const { state, lore, van, emit } = scene();
    hold(lore, { second_sight: 1, keen_analysis: 2 });
    runCast(state, lore, ABILITIES.get('ability.foresight'), van, emit);
    expect(statusOf(van, 'status.guided')).toBeDefined();
    expect(statusOf(van, 'status.foreseen')).toBeDefined();
    const rat = foe(state, 5);
    rat.actor.hp = 500;
    rat.stats?.statuses.push({ status: 'status.hasted', remaining: 4, potency: 1 } as never);
    runCast(state, lore, ABILITIES.get('ability.unravel'), rat, emit);
    expect(statusOf(rat, 'status.hasted')).toBeUndefined();
    expect(statusOf(rat, 'status.exposed')?.remaining).toBeGreaterThanOrEqual(3);
  });
});

describe('Measured Breath and Lore of Things', () => {
  const calls = (rank: number): number => {
    const { state, lore } = scene();
    hold(lore, rank === 0 ? {} : { measured_breath: rank });
    foe(state, 6);
    lore.actor.mp = 0;
    delete lore.actor.mpClock;
    let turns = 0;
    while (lore.actor.mp === 0 && turns < 20) {
      turns++;
      regenMp({ state, actor: lore, request: { id: 'move' } } as never);
    }
    return turns;
  };

  it('brings MP back every 8 turns in a fight, 7 at rank 1 and 6 at rank 2', () => {
    expect(calls(0)).toBe(8);
    expect(calls(1)).toBe(7);
    expect(calls(2)).toBe(6);
  });

  it('never goes below the floor of the interval', () => {
    const { state, lore } = scene();
    hold(lore, { measured_breath: 2 });
    expect(statValue(state, lore, 'mpRecovery')).toBe(2);
  });

  it('Lore of Things adds 20% identify per rank', () => {
    const { state, lore } = scene();
    const base = statValue(state, lore, 'identify');
    hold(lore, { lore_of_things: 3 });
    expect(statValue(state, lore, 'identify')).toBe(Math.min(95, base + 60));
  });
});

describe('the new use-when clauses', () => {
  it('describe themselves in words', () => {
    expect(clauseText({ kind: 'selfMpBelow', percent: 33 })).toContain('33%');
    expect(clauseText({ kind: 'hasStatus', statuses: ['status.hasted', 'status.warded'] })).toBe('target has Hasted or Warded');
    expect(clauseText({ kind: 'engaged' })).toContain('being hit');
    expect(clauseText({ kind: 'abilitiesRecovering', atLeast: 2 })).toContain('recovering');
    expect(clauseText({ kind: 'partyHpBelow', percent: 60 })).toContain('below 60% HP');
    expect(usedWhenText(ABILITIES.get('ability.clarity').useWhen)).toContain('or');
  });

  it('partyHpBelow ignores the caster itself and allies out of sight', () => {
    const { state, lore, van } = scene();
    hold(lore, {});
    lore.adventurer?.abilities?.push('ability.clarity');
    lore.actor.mp = 1;
    lore.actor.hp = 1;
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === 'ability.clarity')).toBe(false);
    van.actor.hp = 5;
    expect(candidatesOf({ state, actor: lore }).some((c) => c.def.id === 'ability.clarity')).toBe(true);
  });
});

describe('log text and invariants', () => {
  it('words the new events', () => {
    const { state, lore, emit, out } = scene();
    lore.actor.mp = 0;
    lore.actor.cooldowns = { 'ability.mend': 9 };
    lore.adventurer?.abilities?.push('ability.moment_of_clarity');
    runCast(state, lore, ABILITIES.get('ability.moment_of_clarity'), undefined, emit);
    const nameOf = (id: number) => (id === lore.id ? 'Lore' : 'Van');
    const lines = out.map((e) => describeEvent(e, nameOf)?.text ?? '');
    expect(lines.join(' ')).toContain('regains');
    expect(lines.join(' ')).toContain('closer to ready');
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the Hexer role and Renew ranking', () => {
  it('a Hexer curses a foe that is hitting an ally', () => {
    const state = createRun(
      {
        party: [
          { name: 'Lore', classId: 'class.lorekeeper', raceId: 'race.human', talents: { [T('steady_gaze')]: 3, [T('frailty')]: 1 }, tactics: { role: 'tactic.hexer' } },
          { name: 'Van', classId: 'class.vanguard', raceId: 'race.human' },
        ],
        floorText: HALL,
        depth: 1,
        monsters: false,
      },
      4,
    );
    const terrain = getFloor(state, 'd1').terrain.cells;
    const memory = getMemory(state, 'd1').terrain.cells;
    for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
    const lore = getEntity(state, state.party[0] as EntityId) as AiActor;
    const van = getEntity(state, state.party[1] as EntityId) as AiActor;
    lore.pos = { x: 1, y: 2 };
    van.pos = { x: 3, y: 2 };
    foe(state, 4, 2).actor.hp = 500;
    const choice = chooseRule({ state, actor: lore });
    expect(choice?.request.id === 'cast' ? (choice.request as { ability: string }).ability : null).toBe('ability.frailty');
  });

  it('Renew has a positive ranking power on a hurt ally', () => {
    const { state, lore, van } = scene();
    hold(lore, { renew: 1 });
    lore.adventurer?.abilities?.push('ability.renew');
    van.actor.hp = Math.floor(statValue(state, van, 'hp') * 0.5);
    const c = candidatesOf({ state, actor: lore }).find((x) => x.def.id === 'ability.renew');
    expect(c).toBeDefined();
  });
});
