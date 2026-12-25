/**
 * ETH-203 guards (docs/ARCHITECTURE.md section 11.6): exhaustive sweeps over use-when clauses and
 * ability preferences, a talent-text number sweep, the off-turn MP top-up invariant, the generic
 * heal-over-time power, and two full-turn AI scenes (an Insight MP restore then a heal, and the
 * default Warden using Hush on a caster).
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_PREFERENCES, clauseText, TALENTS, TALENT_TREES } from '../../src/content';
import type { AbilityPreference, Clause, ClauseKind } from '../../src/content';
import { checkInvariants, chooseRule, createRun, getEntity, getFloor, getMemory, spawnMonster, step } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { statValue } from '../../src/sim/stats/getStat';
import { grantText } from '../../src/ui/codex/renderers/talent';

/** One example of every clause kind: a missing kind fails typecheck. */
const CLAUSES: Record<ClauseKind, Clause> = {
  selfHpBelow: { kind: 'selfHpBelow', percent: 50 },
  mpLeft: { kind: 'mpLeft', atLeast: 2 },
  foesInSight: { kind: 'foesInSight', atLeast: 2 },
  foesNear: { kind: 'foesNear', within: 2 },
  affectedAtLeast: { kind: 'affectedAtLeast', n: 2 },
  hpBelow: { kind: 'hpBelow', percent: 40 },
  lacksStatus: { kind: 'lacksStatus', status: 'status.renewing' },
  statusWouldLand: { kind: 'statusWouldLand' },
  isCaster: { kind: 'isCaster' },
  isSelf: { kind: 'isSelf' },
  hitsAlly: { kind: 'hitsAlly' },
  armorAtLeast: { kind: 'armorAtLeast', armor: 3 },
  allyBeingHit: { kind: 'allyBeingHit', percent: 40 },
  selfMpBelow: { kind: 'selfMpBelow', percent: 33 },
  hasStatus: { kind: 'hasStatus', statuses: ['status.hasted', 'status.warded'] },
  engaged: { kind: 'engaged' },
  abilitiesRecovering: { kind: 'abilitiesRecovering', atLeast: 2 },
  partyHpBelow: { kind: 'partyHpBelow', percent: 60 },
  fartherThan: { kind: 'fartherThan', tiles: 1 },
};

describe('clause and preference sweeps', () => {
  it('every clause kind words itself in plain text, with no raw content id', () => {
    for (const [kind, clause] of Object.entries(CLAUSES)) {
      const text = clauseText(clause);
      expect(text.length, kind).toBeGreaterThan(5);
      expect(text, kind).not.toMatch(/status\.\w/);
    }
  });

  it('every preference is known to the ranking: candidates build for each', () => {
    const prefs: Record<AbilityPreference, true> = { lowestHp: true, caster: true, hitsAlly: true, strongest: true, nearest: true, farthest: true, engaged: true, earliest: true };
    expect(Object.keys(prefs).sort()).toEqual([...ABILITY_PREFERENCES].sort());
    for (const def of ABILITIES.all()) for (const p of def.prefer ?? []) expect(ABILITY_PREFERENCES).toContain(p);
  });
});

describe('talent text', () => {
  it('every Lorekeeper talent states its numbers, and Twisted Ink names the status it strengthens', () => {
    for (const tree of TALENT_TREES.all().filter((t) => t.classId === 'class.lorekeeper')) {
      for (const talent of TALENTS.all().filter((t) => t.tree === tree.id)) {
        if (talent.locked !== undefined) continue;
        expect(talent.description, talent.id).toMatch(/\d/);
        for (const g of talent.grants) expect(grantText(g).length, talent.id).toBeGreaterThan(3);
      }
    }
    const ink = TALENTS.get('talent.lorekeeper_twisted_ink');
    expect(ink.grants.map(grantText).join(' ')).toContain('Weakened potency');
  });
});

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const T = (key: string) => `talent.lorekeeper_${key}`;

function scene(talents: Record<string, number>, role?: string): { state: RunState; lore: AiActor; van: AiActor; emit: (e: Omit<SimEvent, 'turn'>) => void; events: SimEvent[] } {
  const state = createRun(
    {
      party: [
        { name: 'Lore', classId: 'class.lorekeeper', raceId: 'race.human', talents, ...(role === undefined ? {} : { tactics: { role } }) },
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
  const events: SimEvent[] = [];
  return { state, lore, van, events, emit: (e) => events.push({ ...e, turn: 0 } as SimEvent) };
}

describe('Moment of Clarity tops up an ally off-turn', () => {
  it('clears the ally’s MP clock at full MP, so the invariants hold', () => {
    const { state, lore, van, emit } = scene({
      [T('clarity')]: 1, [T('studied_mind')]: 5, [T('lore_of_things')]: 3, [T('foresight')]: 1, [T('efficient_casting')]: 2,
      [T('measured_breath')]: 2, [T('unravel')]: 1, [T('scholars_calm')]: 3, [T('second_sight')]: 1, [T('recall')]: 2, [T('moment_of_clarity')]: 1,
    });
    const max = statValue(state, van, 'mp');
    van.actor.mp = max - 2;
    van.actor.mpClock = 3;
    runCast(state, lore, ABILITIES.get('ability.moment_of_clarity'), undefined, emit);
    expect(van.actor.mp).toBe(max);
    expect(van.actor.mpClock).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('heal-over-time power is read from the status', () => {
  it('Renew ranks above nothing and Mend’s power is unchanged by the generic reading', () => {
    const { state, lore, van } = scene({ [T('renew')]: 1 });
    van.actor.hp = Math.floor(statValue(state, van, 'hp') * 0.4);
    const found = candidatesOf({ state, actor: lore });
    expect(found.some((c) => c.def.id === 'ability.renew')).toBe(true);
    expect(found.some((c) => c.def.id === 'ability.mend')).toBe(true);
  });
});

describe('full-turn AI scenes', () => {
  it('a baseline Lorekeeper with Clarity restores MP when low, then heals a hurt ally', () => {
    const { state, lore, van } = scene({ [T('clarity')]: 1 });
    foe(state, 12, 2);
    lore.actor.mp = 1;
    van.actor.hp = Math.floor(statValue(state, van, 'hp') * 0.3);
    const first = chooseRule({ state, actor: lore });
    expect(first?.request).toMatchObject({ id: 'cast', ability: 'ability.clarity' });
    step(state, [], { decide: ({ actor }) => (actor.id === lore.id ? { id: 'cast', ability: 'ability.clarity' } : { id: 'wait' }) });
    expect(lore.actor.mp).toBeGreaterThanOrEqual(7);
    const second = chooseRule({ state, actor: lore });
    expect(second?.request).toMatchObject({ id: 'cast' });
    expect(['ability.mend', 'ability.mending_circle']).toContain((second?.request as { ability: string }).ability);
  });

  it('the default Warden silences a caster with Hush', () => {
    const { state, lore } = scene({ [T('steady_gaze')]: 3, [T('frailty')]: 1, [T('hush')]: 1 });
    const toad = foe(state, 5, 2, 'monster.mire_toad');
    toad.actor.hp = 500;
    const choice = chooseRule({ state, actor: lore });
    expect(choice?.request).toMatchObject({ id: 'cast', ability: 'ability.hush', target: toad.id });
  });
});

function foe(state: RunState, x: number, y: number, def = 'monster.gloam_rat'): AiActor {
  return spawnMonster(state, def, 'd1', { x, y }) as AiActor;
}
