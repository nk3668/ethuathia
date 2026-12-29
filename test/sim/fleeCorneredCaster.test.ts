/**
 * A cornered flight turns on the caster (ETH-420): a hurt hero in a dead end rushed a weeping shade, the shade stepped
 * back, the hero fled through the gap, and round again. At the second rush of one flight it now stands and fights.
 */
import { describe, expect, it } from 'vitest';
import { BASELINE_RULES, checkInvariants, createRun, deserialize, FLEE_CALM_TURNS, FLEE_FUTILE_MEMORY, getEntity, serialize, spawnMonster, step } from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';
import { applyStatus } from '../../src/sim/stats/statuses';
import { FLEE_HOLD_TURNS } from '../../src/sim/combat/fleeConfig';
import { fleeThreats, updateThreatMemory } from '../../src/sim/combat/threat';
import { ACT_FLEE } from '../../src/sim/combat/rules';
import { ACT_RUSH_CASTER } from '../../src/sim/combat/roles';
import { runEffect } from '../../src/sim/stats/effects';
import { dropPartyMember, scene } from './resurrectionScene';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const W = 20;
const wall = '#'.repeat(W);
// A corridor one tile wide: the hero starts in its western dead end, the foe to its east.
const DEAD_END = [wall, `#@${'.'.repeat(W - 3)}#`, wall];

function setup(defId = 'monster.weeping_shade', at = 3): { state: RunState; hero: AiActor; foe: AiActor } {
  const state = createRun({ party: [HERO], floorText: DEAD_END, depth: 1, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as number) as AiActor;
  const foe = spawnMonster(state, defId, 'd1', { x: at, y: 1 }) as AiActor;
  hero.actor.hp = Math.round(hero.actor.hp * 0.3);
  return { state, hero, foe };
}

/** Steps `turns` times with both sides' HP held, so only the decisions differ, and collects what the hero chose. */
function play(state: RunState, hero: AiActor, foe: AiActor, turns: number): { actions: string[]; events: SimEvent[] } {
  const heroHp = hero.actor.hp;
  const foeHp = foe.actor.hp;
  const actions: string[] = [];
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) {
    hero.actor.hp = heroHp;
    foe.actor.hp = foeHp;
    events.push(...step(state, []));
    actions.push(hero.ai.memory.intent?.action ?? '-');
  }
  return { actions, events };
}

function flips(actions: readonly string[]): number {
  const pair = new Set(['act.flee', 'act.rush_caster']);
  return actions.filter((a, i) => i > 0 && a !== actions[i - 1] && pair.has(a) && pair.has(actions[i - 1] as string)).length;
}

/** Sets the hero's HP to a percentage of the maximum, rounded up. */
function setPercent(state: RunState, hero: AiActor, percent: number): void {
  hero.actor.hp = Math.ceil((statValue(state, hero, 'hp') * percent) / 100);
}

/** One `updateThreatMemory` as if the hero's last decision had been `action`. */
function decideAfter(state: RunState, hero: AiActor, action: string): void {
  const index = BASELINE_RULES.findIndex((r) => r.action.id === action);
  hero.ai.memory.intent = { rule: { set: 'baseline', index }, action, detail: '' };
  state.turn++;
  updateThreatMemory(state, hero);
}

/** The flight as it stands now: read through a call, so TypeScript forgets what the test last assigned. */
const flight = (hero: AiActor) => hero.ai.memory.fleeing;

describe('cornered flight from a caster (ETH-420)', () => {
  it('stands and fights a caster of equal speed instead of alternating flee and rush', () => {
    const { state, hero, foe } = setup();
    const { actions, events } = play(state, hero, foe, 120);
    expect(flips(actions)).toBeLessThanOrEqual(3);
    expect(actions).toContain('act.attack_adjacent');
    expect(hero.ai.memory.futile).toMatchObject({ foes: [foe.id], cornered: [foe.id] });
    // The rule working: no stuck event, and the trace gives the true reason.
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    const details = events.flatMap((e) => (e.type === 'ruleFired' && e.actor === hero.id ? [e.detail] : []));
    expect(details.some((d) => d.includes('no way to run from the weeping shade: standing to fight'))).toBe(true);
    expect(details.filter((d) => d.includes('faster'))).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps running after one rush, gives up at the second, and counts each flight afresh', () => {
    const { state, hero, foe } = setup();
    updateThreatMemory(state, hero);
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.fleeing?.rushed).toBe(1);
    expect(hero.ai.memory.futile).toBeUndefined();
    decideAfter(state, hero, 'act.flee');
    expect(hero.ai.memory.fleeing?.rushed).toBe(1);

    // A new flight: the last one's rush does not count, nor does a rush on the decision that starts it.
    hero.ai.memory.fleeing = null;
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.fleeing).not.toBeNull();
    expect(flight(hero)).not.toHaveProperty('rushed');
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.futile).toBeUndefined();
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.fleeing).toBeNull();
    expect(hero.ai.memory.futile).toEqual({ foes: [foe.id], until: state.turn + FLEE_FUTILE_MEMORY, cornered: [foe.id] });
  });

  it('waits for a caster to be in reach before giving up', () => {
    const { state, hero, foe } = setup();
    updateThreatMemory(state, hero);
    foe.pos = { x: 18, y: 1 };
    for (let i = 0; i < 3; i++) decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.fleeing?.rushed).toBe(2);
    expect(hero.ai.memory.futile).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
    foe.pos = { x: 3, y: 1 };
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.futile?.cornered).toEqual([foe.id]);
  });

  it('keeps running from another threat when it gives up on the caster', () => {
    const { state, hero, foe: shade } = setup();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 1 });
    if (hero.stats !== undefined) hero.stats.base.hp = 35;
    const actions: string[] = [];
    for (const hp of [10, 10, 10, 17]) {
      hero.actor.hp = hp;
      step(state, []);
      actions.push(hero.ai.memory.intent?.action ?? '-');
    }
    expect(actions).toEqual(['act.rush_caster', 'act.flee', 'act.rush_caster', 'act.flee']);
    expect(hero.ai.memory.futile?.foes).toEqual([shade.id]);
    expect(flight(hero)).not.toBeNull();
    expect(flight(hero)).not.toHaveProperty('rushed');
    expect(fleeThreats(state, hero).map((e) => e.id)).toEqual([rat.id]);
    expect(checkInvariants(state)).toEqual([]);
  });

  /** A hurt hero in a long corridor that has just given up on a shade while a rat keeps the flight going. */
  function keptFlight() {
    const long = '#'.repeat(40);
    const state = createRun({ party: [HERO], floorText: [long, `#@${'.'.repeat(37)}#`, long], depth: 1, monsters: false }, 1);
    const hero = getEntity(state, state.party[0] as number) as AiActor;
    const shade = spawnMonster(state, 'monster.weeping_shade', 'd1', { x: 3, y: 1 });
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 1 });
    if (hero.stats !== undefined) hero.stats.base.hp = 100;
    setPercent(state, hero, 30);
    updateThreatMemory(state, hero);
    const since = flight(hero)?.since;
    setPercent(state, hero, 50); // Between the start and release levels: a flight ended here would not start again.
    decideAfter(state, hero, 'act.rush_caster');
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.futile?.foes).toEqual([shade.id]);
    expect(flight(hero)).toEqual({ since, lastSeen: state.turn, held: 0 });
    return { state, hero, shade, rat };
  }

  it('ends a kept flight at the release level', () => {
    const { state, hero } = keptFlight();
    setPercent(state, hero, 60);
    decideAfter(state, hero, 'act.flee');
    expect(flight(hero)).toBeNull();
  });

  it('ends a kept flight on the decision that gives up, if HP is already back', () => {
    const { state, hero, shade, rat } = keptFlight();
    hero.ai.memory.futile = undefined;
    decideAfter(state, hero, 'act.rush_caster');
    expect(flight(hero)?.rushed).toBe(1);
    setPercent(state, hero, 60);
    decideAfter(state, hero, 'act.rush_caster');
    expect(flight(hero)).toBeNull();
    expect(hero.ai.memory.futile).toMatchObject({ foes: [shade.id] });
    expect(fleeThreats(state, hero).map((e) => e.id)).toContain(rat.id);
  });

  describe('holding under fire (ETH-444)', () => {
    it.each(['monster.bone_gnawer', 'monster.gloam_rat'])('turns to fight the shade and %s after two holds', (id) => {
      const { state, hero, foe: shade } = setup();
      const other = spawnMonster(state, id, 'd1', { x: 6, y: 1 }) as AiActor;
      setPercent(state, hero, 30);
      const { events, actions } = play(state, hero, shade, 30);
      const first = actions.indexOf('act.hold_position');
      expect(first).toBeGreaterThanOrEqual(0);
      expect(actions.slice(first, first + 3)).toEqual(['act.hold_position', 'act.hold_position', 'act.rush_caster']);
      expect(actions.slice(first + 2)).not.toContain('act.hold_position');
      expect(actions.slice(first)).not.toContain('act.flee');
      expect(flips(actions)).toBeLessThanOrEqual(3);
      expect(actions).toContain('act.attack_adjacent');
      expect(hero.ai.memory.futile?.foes).toEqual([shade.id, other.id]);
      expect(events.some((e) => e.type === 'stuck')).toBe(false);
      expect(events.some((e) => e.type === 'ruleFired' && e.actor === hero.id && e.detail.includes('no way to run from the weeping shade and the '))).toBe(true);
      expect(checkInvariants(state)).toEqual([]);
    });

    it.each(['out of reach', 'silenced'])('keeps the normal hold limit with the shade %s', (reason) => {
      const { state, hero, shade } = keptFlight();
      if (reason === 'silenced') expect(applyStatus(state, shade, 'status.silenced', 20, () => undefined, 1, false)).toBe(true);
      else shade.pos = { x: 38, y: 1 };
      for (let i = 0; i < FLEE_HOLD_TURNS; i++) decideAfter(state, hero, 'act.hold_position');
      expect(flight(hero)?.held).toBe(FLEE_HOLD_TURNS);
      decideAfter(state, hero, 'act.hold_position');
      expect(flight(hero)).toBeNull();
      expect(hero.ai.memory.futile?.foes).toEqual([shade.id]);
    });

    it('ends the flight without extending the shade’s deadline when the last other foe has died', () => {
      const { state, hero, rat } = keptFlight();
      const before = structuredClone(hero.ai.memory.futile);
      decideAfter(state, hero, 'act.hold_position');
      (rat as AiActor).actor.hp = 0;
      decideAfter(state, hero, 'act.hold_position');
      expect(flight(hero)).toBeNull();
      expect(hero.ai.memory.futile).toEqual(before);
    });

    it('includes a remembered threat across a save but still flees a new one', () => {
      const { state, hero, shade, rat } = keptFlight();
      setPercent(state, hero, 30);
      rat.pos = { x: 38, y: 1 };
      decideAfter(state, hero, 'act.hold_position');
      expect(flight(hero)?.held).toBe(1);
      const copy = deserialize(serialize(state));
      decideAfter(copy, getEntity(copy, hero.id) as AiActor, 'act.hold_position');
      decideAfter(state, hero, 'act.hold_position');
      expect(serialize(copy)).toBe(serialize(state));
      expect(flight(hero)).toBeNull();
      expect(hero.ai.memory.futile?.foes).toEqual([shade.id, rat.id]);
      const fresh = spawnMonster(state, 'monster.bone_gnawer', 'd1', { x: 5, y: 1 });
      decideAfter(state, hero, 'act.rush_caster');
      expect(flight(hero)).not.toBeNull();
      expect(fleeThreats(state, hero).map((e) => e.id)).toEqual([fresh.id]);
    });

    it('also gives up under fire from an ignored faster pursuer outside the cornered list', () => {
      const { state, hero, rat, shade } = keptFlight();
      shade.pos = { x: 38, y: 1 };
      const hound = spawnMonster(state, 'monster.wickhound', 'd1', { x: 4, y: 1 }, { templates: ['template.swift', 'template.hexspitting'] });
      hero.ai.memory.futile = { foes: [shade.id, hound.id], cornered: [shade.id], until: state.turn + FLEE_FUTILE_MEMORY };
      decideAfter(state, hero, 'act.hold_position');
      decideAfter(state, hero, 'act.hold_position');
      expect(flight(hero)).toBeNull();
      expect(hero.ai.memory.futile?.cornered).toEqual([shade.id, rat.id]);
    });
  });

  it('ends a kept flight when the other threat dies', () => {
    const { state, hero, rat } = keptFlight();
    (rat as AiActor).actor.hp = 0;
    for (let i = 0; i < FLEE_CALM_TURNS; i++) decideAfter(state, hero, 'act.flee');
    expect(flight(hero)).toBeNull();
  });

  it('ends a kept flight once the other threat has been out of sight for the calm period, the caster still in view', () => {
    const { state, hero, rat } = keptFlight();
    const lastSeen = state.turn;
    rat.pos = { x: 38, y: 1 };
    for (let i = 1; i < FLEE_CALM_TURNS; i++) decideAfter(state, hero, 'act.flee');
    expect(flight(hero)?.lastSeen).toBe(lastSeen);
    decideAfter(state, hero, 'act.flee');
    expect(flight(hero)).toBeNull();
  });

  it('does not count the ignored caster as a sighting when the other threat is only remembered', () => {
    const { state, hero, rat } = keptFlight();
    hero.ai.memory.futile = undefined;
    rat.pos = { x: 38, y: 1 };
    decideAfter(state, hero, 'act.rush_caster');
    const before = flight(hero)?.lastSeen;
    decideAfter(state, hero, 'act.rush_caster');
    expect(hero.ai.memory.futile).toBeDefined();
    expect(flight(hero)?.lastSeen).toBe(before);
  });

  const rush = (state: RunState, hero: AiActor) => ACT_RUSH_CASTER.resolve({ state, actor: hero }, {});

  it('does not rush the caster it gave up on while still running from another, and holds when there is no step', () => {
    const { state, hero, foe: shade } = setup();
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 1 });
    (shade as AiActor).ai.rules = [];
    setPercent(state, hero, 30);
    hero.ai.memory.futile = { foes: [shade.id], until: state.turn + FLEE_FUTILE_MEMORY, cornered: [shade.id] };
    const events: SimEvent[] = [];
    for (let i = 0; i < 10 && hero.ai.memory.intent === null; i++) events.push(...step(state, []));
    expect(hero.ai.memory.fleeing).not.toBeNull();
    expect(hero.ai.memory.intent?.action).toBe('act.hold_position');
    expect(rush(state, hero)).toEqual({ skipped: 'still running from others: not rushing the weeping shade' });
    const details = events.flatMap((e) => (e.type === 'ruleFired' && e.actor === hero.id ? [e.detail] : []));
    expect(details.join()).toContain('still running from others: not rushing the weeping shade');
  });

  it('rushes the caster again once the flight has ended', () => {
    const { state, hero } = keptFlight();
    expect(rush(state, hero)).toHaveProperty('skipped');
    setPercent(state, hero, 60);
    decideAfter(state, hero, 'act.flee');
    expect(flight(hero)).toBeNull();
    expect(rush(state, hero)).toHaveProperty('request');
  });

  it('stands to fight it while hurt with no flight on', () => {
    const { state, hero, foe: shade } = setup();
    setPercent(state, hero, 30);
    hero.ai.memory.futile = { foes: [shade.id], until: state.turn + FLEE_FUTILE_MEMORY, cornered: [shade.id] };
    expect(flight(hero)).toBeNull();
    expect(rush(state, hero)).toMatchObject({ goal: shade.pos });
  });

  it('still rushes a caster it has not given up on during a flight', () => {
    const { state, hero } = keptFlight();
    const lector = spawnMonster(state, 'monster.weeping_shade', 'd1', { x: 5, y: 1 });
    expect(flight(hero)).not.toBeNull();
    expect(rush(state, hero)).toMatchObject({ goal: lector.pos });
  });

  it('does not alternate with a second foe still being run from', () => {
    const { state, hero, foe: shade } = setup();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 1 });
    setPercent(state, hero, 30);
    const heroHp = hero.actor.hp;
    const shadeHp = shade.actor.hp;
    const ratHp = (rat as AiActor).actor.hp;
    const actions: string[] = [];
    for (let i = 0; i < 120; i++) {
      hero.actor.hp = heroHp;
      shade.actor.hp = shadeHp;
      (rat as AiActor).actor.hp = ratHp;
      step(state, []);
      actions.push(hero.ai.memory.intent?.action ?? '-');
    }
    expect(hero.ai.memory.futile?.foes).toContain(shade.id);
    expect(flips(actions)).toBeLessThanOrEqual(3);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('leaves a melee foe in the same dead end alone', () => {
    const { state, hero, foe } = setup('monster.pollen_mites');
    const { actions } = play(state, hero, foe, 60);
    expect(actions).not.toContain('act.rush_caster');
    expect(hero.ai.memory.futile).toBeUndefined();
  });

  it('counts nothing for a healthy hero rushing a caster', () => {
    const { state, hero, foe } = setup('monster.weeping_shade', 5);
    if (hero.stats !== undefined) hero.stats.base.hp = 100;
    hero.actor.hp = 100;
    const { actions } = play(state, hero, foe, 20);
    expect(actions.filter((a) => a === 'act.rush_caster').length).toBeGreaterThan(1);
    expect(hero.ai.memory.fleeing).toBeNull();
    expect(hero.ai.memory.futile).toBeUndefined();
  });

  it('still flees another threat while the caster is ignored', () => {
    const { state, hero, foe } = setup();
    hero.ai.memory.futile = { foes: [foe.id], until: state.turn + FLEE_FUTILE_MEMORY, cornered: [foe.id] };
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.fleeing).toBeNull();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 6, y: 1 });
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.fleeing).not.toBeNull();
    expect(fleeThreats(state, hero).map((e) => e.id)).toEqual([rat.id]);
  });

  it('gives each foe its own reason beside a faster pursuer, through a save and each expiry', () => {
    const { state, hero, foe: shade } = setup();
    const hound = spawnMonster(state, 'monster.wickhound', 'd1', { x: 4, y: 1 }, { templates: ['template.swift', 'template.hexspitting'] }) as AiActor;
    const houndUntil = state.turn + 100;
    hero.ai.memory.futile = { foes: [hound.id], until: houndUntil };
    updateThreatMemory(state, hero);
    decideAfter(state, hero, 'act.rush_caster');
    decideAfter(state, hero, 'act.rush_caster');
    const shadeUntil = state.turn + FLEE_FUTILE_MEMORY;
    expect(hero.ai.memory.futile).toEqual({ foes: [hound.id, shade.id], until: shadeUntil, cornered: [shade.id], expiryByFoe: { [hound.id]: houndUntil } });
    expect(ACT_FLEE.resolve({ state, actor: hero }, {})).toEqual({
      skipped: "no way to run from the weeping shade; can't outrun the swift hexspitting wickhound (faster, and still in range after running): standing to fight",
    });

    const copy = deserialize(serialize(state));
    expect((getEntity(copy, hero.id) as AiActor).ai.memory.futile).toEqual(hero.ai.memory.futile);
    expect(serialize(copy)).toBe(serialize(state));
    expect(checkInvariants(copy)).toEqual([]);

    state.turn = houndUntil;
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.futile).toEqual({ foes: [shade.id], until: shadeUntil, cornered: [shade.id] });
    state.turn = shadeUntil;
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.futile).toBeUndefined();
  });

  it('drops an expired caster from the cornered list while a later pursuer stays', () => {
    const { state, hero, foe: shade } = setup();
    const hound = spawnMonster(state, 'monster.wickhound', 'd1', { x: 4, y: 1 });
    hero.ai.memory.futile = { foes: [shade.id, hound.id], until: state.turn + 100, cornered: [shade.id], expiryByFoe: { [shade.id]: state.turn } };
    updateThreatMemory(state, hero);
    expect(hero.ai.memory.futile).toEqual({ foes: [hound.id], until: state.turn + 100 });
  });

  it('the invariant rejects a bad count or cornered list', () => {
    const { state, hero, foe } = setup();
    for (const rushed of [0, 3, 1.5]) {
      hero.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0, rushed };
      expect(checkInvariants(state).join()).toContain('fleeing.rushed');
    }
    hero.ai.memory.fleeing = null;
    for (const cornered of [[], [hero.id], [foe.id, foe.id]]) {
      hero.ai.memory.futile = { foes: [foe.id], until: state.turn + 1, cornered };
      expect(checkInvariants(state).join()).toContain('invalid futile cornered');
    }
  });

  it('is forgotten on revival', () => {
    const { state, lore, van } = scene();
    const shade = spawnMonster(state, 'monster.weeping_shade', 'd1', { x: 10, y: 2 });
    van.ai.memory.fleeing = { since: 0, lastSeen: 0, held: 0, rushed: 1 };
    van.ai.memory.futile = { foes: [shade.id], until: state.turn + 200, cornered: [shade.id] };
    dropPartyMember(state, van);
    runEffect({ state, emit: () => undefined, self: lore.id, other: van.id, source: 'test.revive', potency: 1 }, { kind: 'revive', hpShare: 0.5, to: 'other' });
    expect(van.ai.memory.fleeing).toBeNull();
    expect(van.ai.memory.futile).toBeUndefined();
  });
});
