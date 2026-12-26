/**
 * The boss flag and the Rally on bosses formation (ETH-238), on hand-built halls with fixed seeds: the flag and its
 * content checks, the tough-foe reason, the gather (hold back, gather, engage together), the give-up, being called off,
 * elites, sleepers, Fall back, possession, and that Stick together never rallies.
 */
import { describe, expect, it } from 'vitest';
import {
  FORMATION_RALLY,
  FORMATION_STICK_TOGETHER,
  HABIT_TREASURE_HUNTER,
  MONSTERS,
  RALLY_GIVE_UP_TURNS,
  RALLY_RADIUS,
  RALLY_STANDOFF,
  RANGE_BACK_LINE,
  ROLE_BERSERKER,
  ROLE_SCOUT,
  ROLE_SKIRMISHER,
  STANCE_DELVE,
  STANCE_FALL_BACK,
  tacticParamProblems,
  UPGRADES,
} from '../../src/content';
import { checkGame, checkInvariants, createGroundZone, createRun, getEntity, getMemory, getFloor, placeItem, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, Rule, RunState, SimEvent } from '../../src/sim';
import { WAIT_STUCK_TURNS } from '../../src/sim/ai/engine';
import { isBoss, isElite, isRallyFoe } from '../../src/sim/combat/boss';
import { updateRally } from '../../src/sim/combat/rally';
import { toughReason } from '../../src/sim/items/foodRules';
import { describe as describeEvent } from '../../src/ui/shell/text';

const BOSS = 'monster.foreman_dunmarrow';
const RAT = 'monster.gloam_rat';
const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const open = `#${'.'.repeat(WIDTH - 2)}#`;
const start = `#@${'.'.repeat(WIDTH - 3)}#`;
const HALL = [wall, open, open, start, open, open, wall];
// The same hall with a sealed pocket in the top-left corner.
const POCKET = [wall, `#.#${'.'.repeat(WIDTH - 4)}#`, `###${'.'.repeat(WIDTH - 4)}#`, start, open, open, wall];
// Small closed rooms for cornered-rally checks (11 tiles wide so a boss stepping to x=7 leaves no tile >= RALLY_STANDOFF).
const CW = 11;
const cWall = '#'.repeat(CW);
const cOpen = `#${'.'.repeat(CW - 2)}#`;
const cStart = `#@${'.'.repeat(CW - 3)}#`;
const CORNER_HALL = [cWall, cOpen, cOpen, cStart, cOpen, cOpen, cWall];
const CORNER_SPLIT_HALL = [cWall, cOpen, cOpen, cStart, ...Array.from({ length: 6 }, () => cOpen), cWall];
// Hall with stairs down at x=3 for Delve stance priority check.
const STAIRS_HALL = [wall, open, open, `#@${'.'}>${'.'.repeat(WIDTH - 5)}#`, open, open, wall];
// Narrow 3-tile corridor (rows y=1..3 open) wide enough to hold back for RALLY_GIVE_UP_TURNS without hitting the east wall.
const NW = RALLY_GIVE_UP_TURNS + 16;
const nWall = '#'.repeat(NW);
const nOpen = `#${'.'.repeat(NW - 2)}#`;
const nStart = `#@${'.'.repeat(NW - 3)}#`;
const NARROW_HALL = [nWall, nOpen, nStart, nOpen, nWall];

interface MemberSpec {
  name: string;
  classId?: string;
  tactics?: { role?: string; range?: string; focus?: string; habits?: string[] };
}

const mate = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });
const hold = (): Rule[] => [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];

interface Setup {
  state: RunState;
  members: AiActor[];
}

/** A three-member party on `floorText`, its map known, standing at `at` (x, y of each). */
function setup(
  at: [number, number][],
  tactics: { formation?: string; stance?: string },
  floorText = HALL,
  roster: MemberSpec[] = [mate('Mira'), mate('Bram'), mate('Ida')],
  extra: { depth?: number; startKnown?: ('potion' | 'jewelry')[] } = {},
): Setup {
  const party = roster.map((r) => ({
    name: r.name,
    classId: r.classId ?? 'class.vanguard',
    raceId: 'race.human',
    ...(r.tactics === undefined ? {} : { tactics: r.tactics }),
  }));
  const state = createRun({ party, floorText, depth: extra.depth ?? 1, monsters: false, tactics, ...(extra.startKnown === undefined ? {} : { startKnown: extra.startKnown }) }, 1);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const members = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  members.forEach((m, i) => {
    m.pos = { x: (at[i] as [number, number])[0], y: (at[i] as [number, number])[1] };
  });
  return { state, members };
}

/** A foe that holds still where it stands (used only for ETH-238 stationary baseline tests). */
function foeAt(state: RunState, def: string, x: number, y: number, templates?: string[]): ActorEntity {
  const foe = spawnMonster(state, def, 'd1', { x, y }, templates === undefined ? undefined : { templates }) as ActorEntity;
  foe.ai = { ...(foe.ai as NonNullable<ActorEntity['ai']>), rules: hold() };
  return foe;
}

/** A real monster using its own AI rules (no `act.wait` stub). */
function movingFoeAt(state: RunState, def: string, x: number, y: number, templates?: string[]): ActorEntity {
  return spawnMonster(state, def, 'd1', { x, y }, templates === undefined ? undefined : { templates }) as ActorEntity;
}

function run(state: RunState, turns: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) events.push(...step(state, []));
  return events;
}

const rallyEvents = (events: SimEvent[]) => events.filter((e): e is Extract<SimEvent, { type: 'bossRally' }> => e.type === 'bossRally');
const phases = (events: SimEvent[]) => rallyEvents(events).map((e) => e.phase);
const RALLY = { formation: FORMATION_RALLY.id };
// The lead is 4 tiles from the boss, the others strung out behind.
const SPOTS: [number, number][] = [[24, 3], [12, 3], [3, 3]];

describe('the boss flag', () => {
  it('marks the stratum mini-bosses and the slay contracts’ foes and nothing else, and validates', () => {
    const bosses = MONSTERS.all().filter((m) => m.boss === true).map((m) => m.id);
    expect(bosses.sort()).toEqual(['monster.brother_halite', 'monster.captain_morrowless', 'monster.elder_brightcap', 'monster.foreman_dunmarrow', 'monster.gran_hollowmoss', 'monster.kilnmaster_orsolt', 'monster.last_chandler', 'monster.nan_tallowmere', 'monster.old_ironbole', 'monster.orchard_queen', 'monster.provisioner', 'monster.reliquarian', 'monster.sump_matron', 'monster.tidemarshal', 'monster.unsworn_castellan', 'monster.vigil_keeper']);
    expect(MONSTERS.get('monster.ethan').boss).toBeUndefined();
    expect(checkGame().filter((p) => /boss/i.test(p))).toEqual([]);
  });

  it('isBoss, isElite and isRallyFoe read the flag and the templates', () => {
    const { state } = setup(SPOTS, RALLY);
    const boss = foeAt(state, BOSS, 30, 3);
    const elite = foeAt(state, RAT, 30, 1, ['template.frenzied']);
    const minor = foeAt(state, RAT, 30, 2, ['template.venomous']);
    const plain = foeAt(state, RAT, 30, 5);
    expect([isBoss(boss), isElite(boss), isRallyFoe(boss)]).toEqual([true, false, true]);
    expect([isBoss(elite), isElite(elite), isRallyFoe(elite)]).toEqual([false, true, true]);
    expect([isBoss(minor), isElite(minor), isRallyFoe(minor)]).toEqual([false, true, false]);
    expect(isRallyFoe(plain)).toBe(false);
  });

  it('is the first reason a foe is tough', () => {
    const { state, members } = setup(SPOTS, RALLY);
    const boss = foeAt(state, BOSS, 30, 3);
    expect(toughReason(state, members[0] as AiActor, boss)).toBe('a named foe');
  });
});

describe('the Rally on bosses option', () => {
  it('is a formation with Stick together’s numbers plus rally, unlocked by Campaign Ledgers', () => {
    expect(FORMATION_RALLY.params).toEqual({ leash: 8, close: 3, rally: 1 });
    expect(tacticParamProblems('formation', FORMATION_RALLY.params)).toEqual([]);
    expect(tacticParamProblems('formation', { leash: 8, close: 3, rally: 2 })).not.toEqual([]);
    expect(FORMATION_STICK_TOGETHER.params?.rally).toBeUndefined();
    const ledgers = UPGRADES.get('upgrade.campaign_ledgers');
    expect(ledgers.grants).toContainEqual({ kind: 'unlock', id: FORMATION_RALLY.id });
  });

  it('gives up before stuck detection would drop it', () => {
    expect(RALLY_GIVE_UP_TURNS).toBeLessThan(WAIT_STUCK_TURNS);
  });
});

describe('a rally on a boss', () => {
  it('holds back, gathers and engages together, once', () => {
    const { state, members } = setup(SPOTS, RALLY);
    const boss = foeAt(state, BOSS, 28, 3);
    const events = run(state, 80);
    const rally = rallyEvents(events);
    expect(phases(events)).toEqual(['gather', 'engaged']);
    expect(rally[0]).toMatchObject({ foe: boss.id, def: BOSS });
    const names = (id: number) => (id === boss.id ? 'Foreman Dunmarrow' : state.entities[id]?.adventurer?.name ?? String(id));
    expect(describeEvent(rally[0] as SimEvent, names).text).toMatch(/^Rallying on Foreman Dunmarrow: waiting for \w+\.$/);
    expect(describeEvent(rally[1] as SimEvent, names).text).toBe('The party is gathered: taking on Foreman Dunmarrow together.');
    // At the moment it engaged, everyone stood in place.
    const engagedAt = (rally[1] as SimEvent).turn;
    expect(engagedAt).toBeGreaterThan((rally[0] as SimEvent).turn);
    expect(checkInvariants(state)).toEqual([]);
    expect(members.every((m) => m.ai.memory.rally?.done.includes(boss.id) === true)).toBe(true);
  });

  it('keeps everyone out of the boss’s reach until it engages', () => {
    const { state, members } = setup(SPOTS, RALLY);
    foeAt(state, BOSS, 28, 3);
    const nearest: number[] = [];
    let engaged = false;
    for (let i = 0; i < 80 && !engaged; i++) {
      const events = step(state, []);
      engaged = phases(events).includes('engaged');
      if (!engaged) nearest.push(Math.min(...members.map((m) => Math.max(Math.abs(m.pos.x - 28), Math.abs(m.pos.y - 3)))));
    }
    expect(engaged).toBe(true);
    // The lead started 4 tiles away and walked back out; nobody was ever adjacent.
    expect(Math.min(...nearest)).toBeGreaterThan(1);
    expect(nearest.at(-1)).toBeGreaterThanOrEqual(RALLY_STANDOFF - RALLY_RADIUS);
  });

  it('names itself in the trace', () => {
    const { state, members } = setup(SPOTS, RALLY);
    foeAt(state, BOSS, 28, 3);
    const events = run(state, 12);
    const fired = events.filter((e) => e.type === 'ruleFired' && e.action === 'act.rally');
    expect(fired.length).toBeGreaterThan(0);
    expect(fired.some((e) => e.type === 'ruleFired' && e.detail.startsWith('Rally on bosses:'))).toBe(true);
    expect(members[0]?.ai.memory.intent?.action).toBeDefined();
  });

  it('does nothing under Stick together, the control', () => {
    const { state } = setup(SPOTS, {});
    foeAt(state, BOSS, 28, 3);
    const events = run(state, 40);
    expect(rallyEvents(events)).toEqual([]);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.rally')).toBe(false);
  });

  it('gives up after the turn limit when a member can’t get there', () => {
    const { state } = setup([[24, 3], [12, 3], [1, 1]], RALLY, POCKET);
    foeAt(state, BOSS, 28, 3);
    const events = run(state, RALLY_GIVE_UP_TURNS + 20);
    expect(phases(events)).toEqual(['gather', 'gaveUp']);
    const gave = rallyEvents(events)[1] as SimEvent;
    expect(gave.turn - (rallyEvents(events)[0] as SimEvent).turn).toBeLessThanOrEqual(RALLY_GIVE_UP_TURNS + 1);
    expect(rallyEvents(events)[1]).toMatchObject({ turns: RALLY_GIVE_UP_TURNS });
  });

  it('is called off when a member is attacked, and never starts in melee', () => {
    const { state, members } = setup(SPOTS, RALLY);
    foeAt(state, BOSS, 28, 3);
    const events = run(state, 3);
    expect(phases(events)).toEqual(['gather']);
    const straggler = members[2] as AiActor;
    foeAt(state, RAT, straggler.pos.x + 1, straggler.pos.y);
    const later = run(state, 4);
    expect(phases(later)).toEqual(['calledOff']);
    expect(rallyEvents(later)[0]).toMatchObject({ other: straggler.id });

    // A party already in melee never starts one.
    const fresh = setup(SPOTS, RALLY);
    foeAt(fresh.state, 'monster.vigil_keeper', (fresh.members[1] as AiActor).pos.x + 1, 3);
    foeAt(fresh.state, BOSS, 28, 3);
    expect(phases(run(fresh.state, 3))).toEqual([]);
  });

  it('rallies on a tier 2 elite but not on a tier 1 elite or a plain monster', () => {
    const minor = setup(SPOTS, RALLY);
    foeAt(minor.state, RAT, 28, 3, ['template.venomous']);
    expect(phases(run(minor.state, 20))).toEqual([]);

    const elite = setup(SPOTS, RALLY);
    const e = foeAt(elite.state, RAT, 28, 3, ['template.frenzied']);
    const events = run(elite.state, 80);
    expect(phases(events)[0]).toBe('gather');
    expect(rallyEvents(events)[0]).toMatchObject({ foe: e.id });
    expect(phases(events).length).toBeLessThanOrEqual(2);
    expect(checkInvariants(elite.state)).toEqual([]);

    const plain = setup(SPOTS, RALLY);
    foeAt(plain.state, RAT, 28, 3);
    expect(phases(run(plain.state, 20))).toEqual([]);
  });

  it('ignores a sleeping tier 2 elite', () => {
    const { state } = setup(SPOTS, RALLY);
    const e = foeAt(state, RAT, 28, 3, ['template.frenzied']);
    (e.monster as { asleep?: true }).asleep = true;
    expect(phases(run(state, 10))).toEqual([]);
  });

  it('never starts under the Fall back stance', () => {
    const { state } = setup(SPOTS, { ...RALLY, stance: STANCE_FALL_BACK.id });
    foeAt(state, BOSS, 28, 3);
    expect(phases(run(state, 10))).toEqual([]);
  });

  it('doesn’t wait for a possessed member', () => {
    const { state, members } = setup([[3, 3], [4, 3], [30, 5]], RALLY);
    const boss = foeAt(state, BOSS, 28, 3);
    (members[1] as AiActor).pos = { x: 20, y: 3 };
    const emitted: SimEvent[] = [];
    const emit = (e: object) => emitted.push({ ...(e as SimEvent), turn: state.turn } as SimEvent);
    // A rally is on with Ida far from the point and Bram not there yet: it waits. Possess Ida and Bram arrives: it engages without her.
    const lead = members[0] as AiActor;
    lead.ai.memory.rally = { done: [], hp: {}, boss: boss.id, since: state.turn, point: { x: 3, y: 3 } };
    (members[2] as AiActor).ai.possessed = undefined;
    updateRally(state, lead, emit);
    expect(emitted).toEqual([]);
    (members[2] as AiActor).ai.possessed = true;
    (members[1] as AiActor).pos = { x: 4, y: 3 };
    updateRally(state, lead, emit);
    expect(emitted.map((e) => (e.type === 'bossRally' ? e.phase : e.type))).toEqual(['engaged']);
  });
});

describe('rally standoff tracking, multi-boss adoption, and rule priority (ETH-274, real moving foes)', () => {
  it('tracks an advancing boss by shifting rally.point and engages cleanly without stalling', () => {
    const { state, members } = setup([[22, 3], [16, 3], [4, 3]], RALLY);
    const boss = movingFoeAt(state, BOSS, 30, 3);
    const points: number[] = [];
    const events: SimEvent[] = [];
    let engaged = false;
    for (let i = 0; i < 60 && !engaged; i++) {
      const turnEvents = step(state, []);
      events.push(...turnEvents);
      const pt = members[0]?.ai.memory.rally?.point;
      if (pt !== undefined && points.at(-1) !== pt.x) points.push(pt.x);
      engaged = phases(turnEvents).includes('engaged');
      if (!engaged) {
        expect(members.every((m) => Math.max(Math.abs(m.pos.x - boss.pos.x), Math.abs(m.pos.y - boss.pos.y)) > 1)).toBe(true);
      }
    }
    expect(phases(events)).toEqual(['gather', 'engaged']);
    expect(points.length).toBeGreaterThanOrEqual(2);
    expect(points.at(-1) as number).toBeLessThan(points[0] as number);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('engages without infinite backpedaling when an equal-speed boss is spotted inside RALLY_STANDOFF', () => {
    const { state } = setup([[25, 3], [23, 3], [15, 3]], RALLY);
    movingFoeAt(state, BOSS, 30, 3);
    const events = run(state, 40);
    expect(phases(events)).toEqual(['gather', 'engaged']);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('resolves as engaged when cornered mid-rally if tightly grouped, else calledOff with no attacker', () => {
    const tight = setup([[2, 3], [2, 4], [3, 3]], RALLY, CORNER_HALL);
    movingFoeAt(tight.state, BOSS, 9, 3);
    const tightEvents = run(tight.state, 20);
    expect(phases(tightEvents)).toEqual(['gather', 'engaged']);
    expect(checkInvariants(tight.state)).toEqual([]);

    const split = setup([[2, 3], [2, 4], [2, 9]], RALLY, CORNER_SPLIT_HALL);
    const boss = movingFoeAt(split.state, BOSS, 9, 3);
    const splitEvents = run(split.state, 20);
    expect(phases(splitEvents)).toEqual(['gather', 'calledOff']);
    const off = rallyEvents(splitEvents)[1];
    expect(off?.other).toBeUndefined();
    const names = (id: number) => (id === boss.id ? 'Foreman Dunmarrow' : split.state.entities[id]?.adventurer?.name ?? String(id));
    expect(describeEvent(off as SimEvent, names).text).toBe('Rally on Foreman Dunmarrow called off: nowhere left to hold back.');
    expect(checkInvariants(split.state)).toEqual([]);
  });

  it('adopts a peer active rally when two rally foes are visible simultaneously without splitting the party', () => {
    const { state, members } = setup([[22, 1], [22, 5], [10, 3]], RALLY);
    const boss = movingFoeAt(state, BOSS, 29, 1);
    movingFoeAt(state, RAT, 29, 5, ['template.frenzied']);
    const early = run(state, 2);
    const gathers = rallyEvents(early).filter((e) => e.phase === 'gather');
    expect(gathers).toHaveLength(1);
    expect(gathers[0]?.foe).toBe(boss.id);
    const active = members.map((m) => m.ai.memory.rally);
    expect(active.every((r) => r?.boss === boss.id)).toBe(true);
    expect(new Set(active.map((r) => r?.since)).size).toBe(1);
    expect(new Set(active.map((r) => `${r?.point?.x},${r?.point?.y}`)).size).toBe(1);
    const rest = run(state, 40);
    const all = phases([...early, ...rest]);
    expect(all.slice(0, 2)).toEqual(['gather', 'engaged']);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps Outrider (Skirmisher) from shooting or casting Aimed Shot while rallying', () => {
    const { state, members } = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [{ name: 'Mira', classId: 'class.outrider', tactics: { role: ROLE_SKIRMISHER.id, range: RANGE_BACK_LINE.id } }, mate('Bram'), mate('Ida')],
    );
    const outrider = members[0] as AiActor;
    outrider.inventory = { items: [], equipped: { mainHand: { def: 'item.shortbow', qty: 1 } } };
    movingFoeAt(state, BOSS, 30, 3);
    const events = run(state, 6);
    expect(phases(events)).toEqual(['gather']);
    const outriderFired = events.filter((e) => e.type === 'ruleFired' && e.actor === outrider.id);
    expect(outriderFired.some((e) => e.type === 'ruleFired' && e.action === 'act.rally')).toBe(true);
    expect(outriderFired.some((e) => e.type === 'ruleFired' && e.action === 'act.shoot')).toBe(false);
    expect(events.some((e) => e.type === 'abilityUsed' && e.actor === outrider.id)).toBe(false);
  });

  it('holds Mistcaller Ember Bolt while rallying, but allows Spring Rain healing on a wounded ally', () => {
    const healthy = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [{ name: 'Mira', classId: 'class.mistcaller' }, mate('Bram'), mate('Ida')],
    );
    const caster = healthy.members[0] as AiActor;
    movingFoeAt(healthy.state, BOSS, 30, 3);
    const healthyEvents = run(healthy.state, 6);
    expect(phases(healthyEvents)).toEqual(['gather']);
    expect(healthyEvents.some((e) => e.type === 'abilityUsed' && e.actor === caster.id && e.ability === 'ability.ember_bolt')).toBe(false);
    expect(healthyEvents.some((e) => e.type === 'ruleFired' && e.actor === caster.id && e.action === 'act.rally')).toBe(true);

    const hurt = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [{ name: 'Mira', classId: 'class.mistcaller' }, mate('Bram'), mate('Ida')],
    );
    const healer = hurt.members[0] as AiActor;
    const bram = hurt.members[1] as AiActor;
    bram.actor.hp = Math.floor(bram.actor.hp * 0.5);
    movingFoeAt(hurt.state, BOSS, 30, 3);
    const hurtEvents = run(hurt.state, 4);
    expect(hurtEvents.some((e) => e.type === 'abilityUsed' && e.actor === healer.id && e.ability === 'ability.spring_rain')).toBe(true);
    expect(hurtEvents.some((e) => e.type === 'abilityUsed' && e.actor === healer.id && e.ability === 'ability.ember_bolt')).toBe(false);
  });

  it('holds Runeward Runic Ward buff and Reaver Berserker charge while rallying', () => {
    const ward = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [{ name: 'Mira', classId: 'class.runeward' }, mate('Bram'), mate('Ida')],
    );
    const runeward = ward.members[0] as AiActor;
    runeward.actor.hp = Math.floor(runeward.actor.hp * 0.5);
    movingFoeAt(ward.state, BOSS, 30, 3);
    const wardEvents = run(ward.state, 6);
    expect(phases(wardEvents)).toEqual(['gather']);
    expect(wardEvents.some((e) => e.type === 'abilityUsed' && e.actor === runeward.id && e.ability === 'ability.runic_ward')).toBe(false);

    const rage = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [{ name: 'Mira', classId: 'class.reaver', tactics: { role: ROLE_BERSERKER.id } }, mate('Bram'), mate('Ida')],
    );
    const reaver = rage.members[0] as AiActor;
    movingFoeAt(rage.state, BOSS, 30, 3);
    const rageEvents = run(rage.state, 6);
    expect(phases(rageEvents)).toEqual(['gather']);
    const reaverFired = rageEvents.filter((e) => e.type === 'ruleFired' && e.actor === reaver.id);
    expect(reaverFired.some((e) => e.type === 'ruleFired' && e.action === 'act.rally')).toBe(true);
    expect(reaverFired.some((e) => e.type === 'ruleFired' && e.action === 'act.charge')).toBe(false);
  });

  it('does not rush a caster rally foe in bolt range while gathering', () => {
    const { state } = setup([[25, 3], [23, 3], [12, 3]], RALLY);
    movingFoeAt(state, 'monster.tarn_spitter', 30, 3, ['template.frenzied']);
    const events = run(state, 5);
    expect(phases(events)[0]).toBe('gather');
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.rush_caster')).toBe(false);
    expect(events.some((e) => e.type === 'ruleFired' && e.action === 'act.rally')).toBe(true);
  });

  it('still runs urgent survival rules (harmful zones and healing potions) ahead of act.rally', () => {
    const zoned = setup([[24, 3], [22, 3], [10, 3]], RALLY);
    const miraZ = zoned.members[0] as AiActor;
    movingFoeAt(zoned.state, BOSS, 30, 3);
    const zoneLog: unknown[] = [];
    createGroundZone(
      zoned.state,
      {
        floor: 'd1',
        pos: { x: 24, y: 3 },
        radius: 0,
        turns: 5,
        name: 'Acid Pool',
        source: 'test.acid',
        faction: 'monster',
        owner: miraZ.id,
        affects: 'both',
        effects: [{ kind: 'damage', amount: 2 }],
      },
      (e) => zoneLog.push(e),
    );
    const zoneEvents = run(zoned.state, 3);
    expect(zoneEvents.some((e) => e.type === 'ruleFired' && e.actor === miraZ.id && e.action === 'act.leave_zone')).toBe(true);

    const pot = setup([[24, 3], [22, 3], [10, 3]], RALLY, HALL, undefined, { startKnown: ['potion'] });
    const miraP = pot.members[0] as AiActor;
    miraP.actor.hp = Math.max(1, Math.floor(miraP.actor.hp * 0.25));
    miraP.actor.cooldowns = { 'ability.second_wind': 10 };
    miraP.inventory = { items: [{ def: 'item.mending_draught', qty: 1 }] };
    movingFoeAt(pot.state, BOSS, 30, 3);
    const potEvents = run(pot.state, 3);
    expect(potEvents.some((e) => e.type === 'used' && e.actor === miraP.id && e.item === 'item.mending_draught')).toBe(true);
  });

  it('makes stragglers with Scout, Delve, or Treasure hunter yield and join the rally', () => {
    const scout = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [mate('Mira'), mate('Bram'), { name: 'Ida', tactics: { role: ROLE_SCOUT.id } }],
    );
    // Keep columns beyond x=32 unexplored so Scout would otherwise explore if it weren't rallying.
    const memScout = getMemory(scout.state, 'd1').terrain.cells;
    for (let y = 0; y < HALL.length; y++) {
      for (let x = 33; x < WIDTH; x++) memScout[y * WIDTH + x] = 0;
    }
    movingFoeAt(scout.state, BOSS, 30, 3);
    const scoutEvents = run(scout.state, 6);
    const idaScout = (scout.members[2] as AiActor).id;
    expect(scoutEvents.some((e) => e.type === 'ruleFired' && e.actor === idaScout && e.action === 'act.rally')).toBe(true);
    expect(scoutEvents.some((e) => e.type === 'ruleFired' && e.actor === idaScout && e.action === 'act.scout_ahead')).toBe(false);

    const delve = setup([[24, 3], [22, 3], [10, 3]], { ...RALLY, stance: STANCE_DELVE.id }, STAIRS_HALL, undefined, { depth: 2 });
    movingFoeAt(delve.state, BOSS, 30, 3);
    const delveEvents = run(delve.state, 6);
    const idaDelve = (delve.members[2] as AiActor).id;
    expect(delveEvents.some((e) => e.type === 'ruleFired' && e.actor === idaDelve && e.action === 'act.rally')).toBe(true);
    expect(delveEvents.some((e) => e.type === 'ruleFired' && e.actor === idaDelve && e.action === 'act.descend')).toBe(false);

    const loot = setup(
      [[24, 3], [22, 3], [10, 3]],
      RALLY,
      HALL,
      [mate('Mira'), mate('Bram'), { name: 'Ida', tactics: { habits: [HABIT_TREASURE_HUNTER.id] } }],
    );
    placeItem(loot.state, 'd1', { x: 6, y: 3 }, { def: 'item.mending_draught', qty: 1 });
    movingFoeAt(loot.state, BOSS, 30, 3);
    const lootEvents = run(loot.state, 6);
    const idaLoot = (loot.members[2] as AiActor).id;
    expect(lootEvents.some((e) => e.type === 'ruleFired' && e.actor === idaLoot && e.action === 'act.rally')).toBe(true);
    expect(lootEvents.some((e) => e.type === 'ruleFired' && e.actor === idaLoot && e.action === 'act.pick_up')).toBe(false);
  });

  it('routes members on opposite sides around the foe melee ring and keeps blocked members out of melee', () => {
    // Reviewer repro: two Vanguards at (10,3) and (19,3), real Foreman Dunmarrow at (17,3) in 40x7 HALL, seed 1.
    const firstTurn = setup([[10, 3], [19, 3]], RALLY, HALL, [mate('Mira'), mate('Bram')]);
    const bossFirst = movingFoeAt(firstTurn.state, BOSS, 17, 3);
    const bramFirst = firstTurn.members[1] as AiActor;
    const t1Events = step(firstTurn.state, []);
    expect(t1Events.some((e) => e.type === 'ruleFired' && e.actor === bramFirst.id && e.action === 'act.rally')).toBe(true);
    expect(Math.max(Math.abs(bramFirst.pos.x - bossFirst.pos.x), Math.abs(bramFirst.pos.y - bossFirst.pos.y))).toBeGreaterThan(1);
    expect(bramFirst.pos).not.toEqual({ x: 18, y: 3 });
    expect(bramFirst.pos.y).not.toBe(3);
    expect(checkInvariants(firstTurn.state)).toEqual([]);

    // Full route-around & gather in HALL when the east member skirts past a moving Gran Hollowmoss via row 1 or 5.
    const around = setup([[10, 3], [19, 3]], RALLY, HALL, [mate('Mira'), mate('Bram')]);
    const bossAround = movingFoeAt(around.state, 'monster.gran_hollowmoss', 17, 3);
    const bramAround = around.members[1] as AiActor;
    const aroundEvents: SimEvent[] = [];
    const bramRows: number[] = [];
    let engaged = false;
    for (let i = 0; i < 40 && !engaged; i++) {
      const turnEvents = step(around.state, []);
      aroundEvents.push(...turnEvents);
      bramRows.push(bramAround.pos.y);
      engaged = phases(turnEvents).includes('engaged');
      if (!engaged) {
        expect(around.members.every((m) => Math.max(Math.abs(m.pos.x - bossAround.pos.x), Math.abs(m.pos.y - bossAround.pos.y)) > 1)).toBe(true);
      }
    }
    expect(phases(aroundEvents)).toEqual(['gather', 'engaged']);
    expect(bramRows.some((y) => y === 1 || y === 5)).toBe(true);
    expect(checkInvariants(around.state)).toEqual([]);

    // Narrow 3-row corridor where Dunmarrow's melee ring leaves no safe route past it: hold back instead of stepping into melee.
    const blocked = setup([[3, 2], [12, 2]], RALLY, NARROW_HALL, [mate('Mira'), mate('Bram')]);
    const bossBlocked = movingFoeAt(blocked.state, BOSS, 10, 2);
    const bramBlocked = blocked.members[1] as AiActor;
    const blockedEvents: SimEvent[] = [];
    const bramXs: number[] = [];
    let finished = false;
    for (let i = 0; i < RALLY_GIVE_UP_TURNS + 2 && !finished; i++) {
      const turnEvents = step(blocked.state, []);
      blockedEvents.push(...turnEvents);
      bramXs.push(bramBlocked.pos.x);
      finished = phases(turnEvents).some((p) => p === 'gaveUp' || p === 'calledOff' || p === 'engaged');
      if (!finished) {
        expect(Math.max(Math.abs(bramBlocked.pos.x - bossBlocked.pos.x), Math.abs(bramBlocked.pos.y - bossBlocked.pos.y))).toBeGreaterThan(1);
      }
    }
    expect(phases(blockedEvents)).toEqual(['gather', 'gaveUp']);
    expect(Math.max(...bramXs)).toBeGreaterThan(12);
    expect(checkInvariants(blocked.state)).toEqual([]);
  });

  it('reconciles conflicting active rallies by earliest since then lowest foe id in either decision order', () => {
    const seedConflict = (miraSince: number, bramSince: number, swapPoints = false) => {
      const { state, members } = setup([[10, 3], [5, 3]], RALLY, HALL, [mate('Mira'), mate('Bram')]);
      const boss = movingFoeAt(state, BOSS, 17, 3);
      const rat = movingFoeAt(state, RAT, 2, 3, ['template.frenzied']);
      state.turn = 10;
      const mira = members[0] as AiActor;
      const bram = members[1] as AiActor;
      const bossPt = { x: 10, y: 3 };
      const ratPt = { x: 9, y: 3 };
      mira.ai.memory.rally = {
        done: [],
        hp: { [mira.id]: mira.actor.hp, [bram.id]: bram.actor.hp },
        boss: swapPoints ? rat.id : boss.id,
        since: miraSince,
        point: swapPoints ? ratPt : bossPt,
      };
      bram.ai.memory.rally = {
        done: [],
        hp: { [mira.id]: mira.actor.hp, [bram.id]: bram.actor.hp },
        boss: swapPoints ? boss.id : rat.id,
        since: bramSince,
        point: swapPoints ? bossPt : ratPt,
      };
      expect(checkInvariants(state)).toEqual([]);
      return { state, mira, bram, boss, rat, bossPt, ratPt };
    };

    const runOrder = (order: 'miraFirst' | 'bramFirst', miraSince: number, bramSince: number, swapPoints = false) => {
      const { state, mira, bram, boss, rat, bossPt, ratPt } = seedConflict(miraSince, bramSince, swapPoints);
      const emitted: SimEvent[] = [];
      const emit = (e: object) => emitted.push({ ...(e as SimEvent), turn: state.turn } as SimEvent);
      if (order === 'miraFirst') {
        updateRally(state, mira, emit);
        updateRally(state, bram, emit);
      } else {
        updateRally(state, bram, emit);
        updateRally(state, mira, emit);
      }
      return { mira, bram, boss, rat, bossPt, ratPt, emitted };
    };

    // Earlier `since` (2 vs 3) wins regardless of which member updates first.
    for (const order of ['miraFirst', 'bramFirst'] as const) {
      const res = runOrder(order, 2, 3);
      expect(res.emitted).toEqual([]);
      expect(res.mira.ai.memory.rally).toMatchObject({ boss: res.boss.id, since: 2, point: res.bossPt });
      expect(res.bram.ai.memory.rally).toMatchObject({ boss: res.boss.id, since: 2, point: res.bossPt });
      expect(res.mira.ai.memory.rally?.done).not.toContain(res.rat.id);
      expect(res.bram.ai.memory.rally?.done).not.toContain(res.rat.id);
    }

    // Equal-turn tie (`since: 2` vs `since: 2`): lowest foe ID wins in both decision orders, even when Mira holds the higher foe ID.
    for (const order of ['miraFirst', 'bramFirst'] as const) {
      const res = runOrder(order, 2, 2, true);
      const lowestId = Math.min(res.boss.id, res.rat.id);
      const winningPoint = lowestId === res.boss.id ? res.bossPt : res.ratPt;
      expect(res.emitted).toEqual([]);
      expect(res.mira.ai.memory.rally).toMatchObject({ boss: lowestId, since: 2, point: winningPoint });
      expect(res.bram.ai.memory.rally).toMatchObject({ boss: lowestId, since: 2, point: winningPoint });
    }
  });
});
