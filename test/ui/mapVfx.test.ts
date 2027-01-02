import { describe, expect, it } from 'vitest';
import {
  ABILITY_AIMED_SHOT,
  ABILITY_BLOOD_TITHE,
  ABILITY_VANGUARD_TAUNT,
  CONTRACT_RECOVER_RELIC,
  ITEM_EMBER_RELIQUARY,
  ITEM_THUNDERPOD,
  STATUS_HASTED,
  STATUS_STUNNED,
} from '../../src/content';
import { defaultPicks } from '../../src/sim';
import type { ActorView, SimEvent, Snapshot } from '../../src/sim';
import { computeEdgePips, drawActorMicroBars } from '../../src/ui/map/edgePips';
import {
  emptyVfxState,
  extractVfxFromEvents,
  MAX_CALLOUTS,
} from '../../src/ui/map/vfx';
import type { ActorPosCache, TileRectFn } from '../../src/ui/map/vfx';
import type { LoggedEvent } from '../../src/ui/stores/simStore';
import { fixtureDomains } from './fixtures';

function makeSnap(overrides: Partial<Snapshot> = {}): Snapshot {
  const domains = fixtureDomains();
  return {
    turn: 10,
    seed: 1,
    habitSlots: 1,
    floor: {
      id: 'f1',
      depth: 1,
      width: 30,
      height: 30,
      terrain: new Uint8Array(900),
      visible: new Uint8Array(900).fill(1),
      features: [],
      actors: [
        { id: 1, def: 'actor.adventurer', pos: { x: 2, y: 2 }, faction: 'party', name: 'Mira', hp: 30, maxHp: 30 },
        { id: 10, def: 'monster.gloam_rat', pos: { x: 6, y: 2 }, faction: 'monster', name: 'Gloam rat', hp: 12, maxHp: 12 },
      ],
      explored: { seen: 20, total: 100, fraction: 0.2 },
    },
    party: [
      {
        id: 1,
        name: 'Mira',
        classId: 'class.vanguard',
        raceId: 'race.human',
        floor: 'f1',
        pos: { x: 2, y: 2 },
        alive: true,
        hp: 30,
        maxHp: 30,
        mp: 10,
        maxMp: 10,
        intent: null,
        tactics: defaultPicks('class.vanguard'),
        abilities: [],
        talents: {},
        possessed: false,
        awaitingInput: false,
      },
    ],
    domains,
    ...overrides,
  };
}

function logEvents(list: SimEvent[], startSeq = 1): LoggedEvent[] {
  return list.map((event, i) => ({ seq: startSeq + i, event }));
}

const EDGE_PALETTE = {
  text: '#e3e8ee',
  accent: '#e8a33d',
  danger: '#e3706b',
  good: '#6fbf73',
  mp: '#5a96db',
  renown: '#e6c35c',
  background: '#0e1116',
  panel: '#151a21',
  borderStrong: '#3a4656',
} as const;

describe('extractVfxFromEvents (ETH-223)', () => {
  it('emits damage, party damage, talent-bonus accent, and skips zero-damage Ward blows', () => {
    const snap = makeSnap();
    const cache: ActorPosCache = new Map();
    const events = logEvents([
      {
        type: 'attacked',
        turn: 10,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 10,
        targetDef: 'monster.gloam_rat',
        damage: 9,
        hp: 3,
        maxHp: 12,
        floor: 'f1',
        pos: { x: 6, y: 2 },
        bonuses: [{ source: 'talent.vanguard.heavy_hand', stat: 'damage', amount: 3 }],
      },
      {
        type: 'shieldAbsorbed',
        turn: 10,
        actor: 1,
        status: 'status.warded',
        amount: 5,
        remaining: 7,
        source: 'monster.gloam_rat',
      },
      {
        type: 'attacked',
        turn: 10,
        actor: 10,
        actorDef: 'monster.gloam_rat',
        target: 1,
        targetDef: 'actor.adventurer',
        damage: 0,
        hp: 30,
        maxHp: 30,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      {
        type: 'attacked',
        turn: 10,
        actor: 10,
        actorDef: 'monster.gloam_rat',
        target: 1,
        targetDef: 'actor.adventurer',
        damage: 4,
        hp: 26,
        maxHp: 30,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
    ]);

    const next = extractVfxFromEvents(emptyVfxState(), events, 1, snap, cache, 1000, 1);
    expect(next.callouts.map((c) => [c.text, c.tone])).toEqual([
      ['-9✦', 'accent'],
      ['⛨ -5', 'ward'],
      ['-4', 'partyDamage'],
    ]);
    // ⛨ -5 and -4 both land on Mira (2,2), so they stagger slots 0 and 1.
    expect(next.callouts[1]?.slot).toBe(0);
    expect(next.callouts[2]?.slot).toBe(1);
  });

  it('shows a self-inflicted slow only when visible at the time of application', () => {
    const snap = makeSnap();
    const applied = { type: 'statusApplied', turn: 10, actor: 10, status: 'status.hobbled', turns: 3, potency: 1, mode: 'new', selfApplied: true } as const;
    const hidden = extractVfxFromEvents(emptyVfxState(), logEvents([{ ...applied, visible: false }]), 1, snap, new Map(), 500, 1);
    expect(hidden.callouts).toEqual([]);
    const visible = extractVfxFromEvents(emptyVfxState(), logEvents([applied]), 1, snap, new Map(), 500, 1);
    expect(visible.callouts.map((c) => c.text)).toEqual(['+Hobbled']);
  });

  it('shows no callout for a buff put on out of sight, however it came (ETH-345)', () => {
    const snap = makeSnap();
    const helpful = ['status.stoked', 'status.veiled', 'status.guttering', 'status.warded'];
    const hidden = helpful.map((status) => ({
      type: 'statusApplied' as const, turn: 10, actor: 10, status, turns: 3, potency: 1, mode: 'new' as const, visible: false as const,
      ...(status === 'status.warded' ? { shield: 5 } : {}),
    }));
    expect(extractVfxFromEvents(emptyVfxState(), logEvents(hidden), 1, snap, new Map(), 500, 1).callouts).toEqual([]);
    const sighted = { type: 'statusSighted' as const, turn: 10, actor: 10, status: 'status.stoked' };
    expect(extractVfxFromEvents(emptyVfxState(), logEvents([sighted]), 1, snap, new Map(), 500, 1).callouts).toEqual([]);
  });

  it('draws no ray, pulse or callout for unseen abilityUsed or abilityTriggered (ETH-422)', () => {
    const snap = makeSnap();
    const hidden = [
      { type: 'abilityUsed' as const, turn: 10, actor: 10, actorDef: 'monster.gloam_rat', ability: ABILITY_AIMED_SHOT.id, targets: [1], floor: 'f1', pos: { x: 6, y: 2 }, visible: false as const },
      { type: 'abilityUsed' as const, turn: 10, actor: 10, actorDef: 'monster.gloam_rat', ability: ABILITY_VANGUARD_TAUNT.id, targets: [1], floor: 'f1', pos: { x: 6, y: 2 }, visible: false as const },
      { type: 'abilityTriggered' as const, turn: 10, actor: 10, actorDef: 'monster.gloam_rat', ability: ABILITY_BLOOD_TITHE.id, floor: 'f1', pos: { x: 6, y: 2 }, visible: false as const },
    ];
    const next = extractVfxFromEvents(emptyVfxState(), logEvents(hidden), 1, snap, new Map(), 500, 1);
    expect(next.callouts).toEqual([]);
    expect(next.rays).toEqual([]);
    expect(next.pulses).toEqual([]);
  });

  it('shows no callout for unseen statusResisted or shieldAbsorbed even when the monster is sighted in the same batch (ETH-465)', () => {
    const snap = makeSnap();
    const hidden: SimEvent[] = [
      { type: 'statusResisted', turn: 10, actor: 10, status: STATUS_STUNNED.id, by: 'status.steadied', visible: false },
      { type: 'statusResisted', turn: 10, actor: 10, status: STATUS_STUNNED.id, chance: 40, visible: false },
      { type: 'shieldAbsorbed', turn: 10, actor: 10, status: 'status.warded', amount: 5, remaining: 4, source: 'trap.dart_slit', visible: false },
      { type: 'shieldAbsorbed', turn: 10, actor: 10, status: 'status.warded', amount: 4, remaining: 0, source: 'trap.dart_slit', visible: false },
    ];
    const next = extractVfxFromEvents(emptyVfxState(), logEvents(hidden), 1, snap, new Map(), 500, 1);
    expect(next.callouts).toEqual([]);
    expect(next.rays).toEqual([]);
    expect(next.pulses).toEqual([]);
  });

  it('hides every other visible:false event in vfxExtract while preserving chronological position tracking (ETH-465)', () => {
    const snap = makeSnap();
    const hidden: SimEvent[] = [
      { type: 'damaged', turn: 10, actor: 10, amount: 4, source: 'status.burning', visible: false },
      { type: 'damaged', turn: 10, actor: 99, amount: 7, source: 'status.poisoned', lethal: true, visible: false },
      { type: 'died', turn: 10, actor: 99, def: 'monster.gloam_rat', name: 'Gloam rat', cause: 'status.poisoned', killer: null, floor: 'f1', pos: { x: 8, y: 4 } },
      { type: 'healed', turn: 10, actor: 10, amount: 3, source: 'status.regenerating', visible: false },
      { type: 'turnLost', turn: 10, actor: 10, status: STATUS_STUNNED.id, visible: false },
      { type: 'pulled', turn: 10, actor: 10, actorDef: 'monster.gloam_rat', by: 77, from: { x: 4, y: 2 }, to: { x: 6, y: 2 }, tiles: 2, floor: 'f1', source: 'ability.test', visible: false },
    ];
    const hiddenResult = extractVfxFromEvents(emptyVfxState(), logEvents(hidden), 1, snap, new Map(), 500, 1);
    expect(hiddenResult.callouts).toEqual([]);
    expect(hiddenResult.rays).toEqual([]);
    expect(hiddenResult.pulses).toEqual([]);

    // An unseen pull still advances livePos so a later visible ranged attack in the same batch originates at `to`.
    const pullThenShoot: SimEvent[] = [
      { type: 'pulled', turn: 10, actor: 10, actorDef: 'monster.gloam_rat', by: 77, from: { x: 4, y: 2 }, to: { x: 6, y: 2 }, tiles: 2, floor: 'f1', source: 'ability.test', visible: false },
      { type: 'attacked', turn: 10, actor: 10, actorDef: 'monster.gloam_rat', target: 1, targetDef: 'actor.adventurer', damage: 3, hp: 27, maxHp: 30, floor: 'f1', pos: { x: 2, y: 2 }, ranged: true },
    ];
    const afterPull = extractVfxFromEvents(emptyVfxState(), logEvents(pullThenShoot), 1, snap, new Map(), 500, 1);
    expect(afterPull.rays).toHaveLength(1);
    expect(afterPull.rays[0]?.kind).toBe('hostileBolt');
    expect(afterPull.rays[0]?.from).toEqual({ x: 6, y: 2 });
    expect(afterPull.rays[0]?.to).toEqual({ x: 2, y: 2 });
  });

  it('keeps callouts and pull rays unchanged for in-sight monsters and party members (ETH-465)', () => {
    const snap = makeSnap();
    const visible: SimEvent[] = [
      { type: 'statusResisted', turn: 10, actor: 10, status: STATUS_STUNNED.id, by: 'status.steadied' },
      { type: 'statusResisted', turn: 10, actor: 10, status: STATUS_STUNNED.id, chance: 40 },
      { type: 'shieldAbsorbed', turn: 10, actor: 10, status: 'status.warded', amount: 5, remaining: 4, source: 'actor.adventurer' },
      { type: 'shieldAbsorbed', turn: 10, actor: 10, status: 'status.warded', amount: 4, remaining: 0, source: 'actor.adventurer' },
      { type: 'damaged', turn: 10, actor: 10, amount: 4, source: 'status.burning' },
      { type: 'healed', turn: 10, actor: 10, amount: 3, source: 'status.regenerating' },
      { type: 'turnLost', turn: 10, actor: 10, status: STATUS_STUNNED.id },
      { type: 'pulled', turn: 10, actor: 10, actorDef: 'monster.gloam_rat', by: 1, byDef: 'actor.adventurer', from: { x: 8, y: 2 }, to: { x: 6, y: 2 }, tiles: 2, floor: 'f1', source: 'ability.test' },
      { type: 'statusResisted', turn: 10, actor: 1, status: STATUS_STUNNED.id, chance: 35 },
      { type: 'shieldAbsorbed', turn: 10, actor: 1, status: 'status.warded', amount: 6, remaining: 2, source: 'monster.gloam_rat' },
      { type: 'damaged', turn: 10, actor: 1, amount: 3, source: 'status.burning' },
      { type: 'healed', turn: 10, actor: 1, amount: 5, source: 'item.potion' },
      { type: 'turnLost', turn: 10, actor: 1, status: STATUS_STUNNED.id },
    ];
    const next = extractVfxFromEvents(emptyVfxState(), logEvents(visible), 1, snap, new Map(), 500, 1);
    expect(next.callouts.map((c) => [c.text, c.tone])).toEqual([
      ['IMMUNE', 'muted'],
      ['RESIST', 'muted'],
      ['⛨ -5', 'ward'],
      ['⛨ SHATTER', 'warn'],
      ['-4', 'damage'],
      ['+3', 'heal'],
      ['STUNNED', 'warn'],
      ['RESIST', 'muted'],
      ['⛨ -6', 'ward'],
      ['-3', 'partyDamage'],
      ['+5', 'heal'],
      ['STUNNED', 'warn'],
    ]);
    expect(next.rays).toHaveLength(1);
    expect(next.rays[0]).toMatchObject({ kind: 'push', from: { x: 8, y: 2 }, to: { x: 6, y: 2 } });
  });

  it('handles ward gain/shatter, guard, miss, status new vs refresh, resist/immune, stun, level up, and passive triggers', () => {
    const snap = makeSnap();
    const cache: ActorPosCache = new Map();
    const events = logEvents([
      { type: 'statusApplied', turn: 10, actor: 1, status: 'status.warded', turns: 4, potency: 1, mode: 'new', shield: 14 },
      { type: 'shieldAbsorbed', turn: 10, actor: 1, status: 'status.warded', amount: 14, remaining: 0, source: 'monster.gloam_rat' },
      {
        type: 'guarded',
        turn: 10,
        actor: 1,
        actorDef: 'actor.adventurer',
        protected: 2,
        protectedDef: 'actor.adventurer',
        attacker: 10,
        attackerDef: 'monster.gloam_rat',
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      { type: 'missed', turn: 10, actor: 1, actorDef: 'actor.adventurer', target: 10, targetDef: 'monster.gloam_rat', ranged: true },
      { type: 'statusApplied', turn: 10, actor: 1, status: STATUS_HASTED.id, turns: 3, potency: 1, mode: 'new' },
      { type: 'statusApplied', turn: 10, actor: 1, status: STATUS_HASTED.id, turns: 3, potency: 1, mode: 'refreshed' },
      { type: 'statusApplied', turn: 10, actor: 10, status: STATUS_STUNNED.id, turns: 2, potency: 1, mode: 'new' },
      { type: 'statusResisted', turn: 10, actor: 10, status: STATUS_STUNNED.id, by: 'status.steadied' },
      { type: 'statusResisted', turn: 10, actor: 1, status: STATUS_STUNNED.id, chance: 40 },
      { type: 'turnLost', turn: 10, actor: 10, status: STATUS_STUNNED.id },
      { type: 'leveledUp', turn: 10, actor: 1, name: 'Mira', classId: 'class.vanguard', level: 3, gains: { brawn: 1 }, floor: 'f1', pos: { x: 2, y: 2 } },
      { type: 'abilityTriggered', turn: 10, actor: 1, actorDef: 'actor.adventurer', ability: ABILITY_BLOOD_TITHE.id, floor: 'f1', pos: { x: 2, y: 2 } },
    ]);

    const next = extractVfxFromEvents(emptyVfxState(), events, 1, snap, cache, 500, 1);
    expect(next.callouts.map((c) => [c.text, c.tone])).toEqual([
      ['⛨ +14', 'ward'],
      ['⛨ SHATTER', 'warn'],
      ['⛨ GUARD', 'accent'],
      ['MISS', 'muted'],
      ['+Hasted', 'heal'],
      ['+Stunned', 'partyDamage'],
      ['IMMUNE', 'muted'],
      ['RESIST', 'muted'],
      ['STUNNED', 'warn'],
      ['★ LV 3', 'gold'],
      [`⚡ ${ABILITY_BLOOD_TITHE.name}`, 'accent'],
    ]);
    expect(next.rays).toHaveLength(1);
    expect(next.rays[0]?.kind).toBe('arrow');
  });

  it('resolves same-batch damaged + died monster positions and emits rays/pulses while skipping invisible zones', () => {
    // Monster #99 is already reaped from snap.floor.actors, but appears in the same event batch via `died`.
    const snap = makeSnap();
    const cache: ActorPosCache = new Map();
    const events = logEvents([
      { type: 'damaged', turn: 10, actor: 99, amount: 11, source: ITEM_THUNDERPOD.id },
      { type: 'died', turn: 10, actor: 99, def: 'monster.gloam_rat', name: 'Gloam rat', cause: ITEM_THUNDERPOD.id, killer: 1, floor: 'f1', pos: { x: 8, y: 4 } },
      { type: 'thrown', turn: 10, actor: 1, actorDef: 'actor.adventurer', target: 99, targetDef: 'monster.gloam_rat', item: ITEM_THUNDERPOD.id, floor: 'f1', pos: { x: 8, y: 4 } },
      { type: 'abilityUsed', turn: 10, actor: 1, actorDef: 'actor.adventurer', ability: ABILITY_AIMED_SHOT.id, targets: [10], floor: 'f1', pos: { x: 2, y: 2 } },
      { type: 'abilityUsed', turn: 10, actor: 1, actorDef: 'actor.adventurer', ability: ABILITY_VANGUARD_TAUNT.id, targets: [10], floor: 'f1', pos: { x: 2, y: 2 } },
      { type: 'pushedBack', turn: 10, actor: 10, actorDef: 'monster.gloam_rat', from: { x: 6, y: 2 }, to: { x: 7, y: 2 }, tiles: 1, floor: 'f1', source: 'ability.test' },
      {
        type: 'zoneCreated',
        turn: 10,
        zoneId: 1,
        name: 'Rune Ward',
        source: 'ability.test',
        faction: 'party',
        affects: 'allies',
        disposition: 'helpful',
        radius: 2,
        turns: 3,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      {
        type: 'zoneCreated',
        turn: 10,
        zoneId: 2,
        name: 'Hidden Miasma',
        source: 'ability.test',
        faction: 'monster',
        affects: 'allies',
        disposition: 'harmful',
        radius: 1,
        turns: 3,
        floor: 'f1',
        pos: { x: 18, y: 18 },
        visible: false,
      },
    ]);

    const next = extractVfxFromEvents(emptyVfxState(), events, 1, snap, cache, 200, 1);
    expect(next.callouts.map((c) => [c.text, c.pos])).toEqual([['-11', { x: 8, y: 4 }]]);
    expect(next.rays.map((r) => r.kind)).toEqual(['thrown', 'spell', 'spell', 'push']);
    expect(next.pulses).toHaveLength(2);
    expect(next.pulses.map((p) => p.disposition)).toEqual(['harmful', 'helpful']);
  });

  it('caps active callouts at MAX_CALLOUTS and suppresses everything at Max speed', () => {
    const snap = makeSnap();
    const cache: ActorPosCache = new Map();
    const many = logEvents(
      Array.from({ length: 30 }, (_, i) => ({
        type: 'healed' as const,
        turn: 10,
        actor: 1,
        amount: i + 1,
        source: 'item.potion',
      })),
    );
    const capped = extractVfxFromEvents(emptyVfxState(), many, 1, snap, cache, 100, 2);
    expect(capped.callouts).toHaveLength(MAX_CALLOUTS);
    expect(capped.callouts[0]?.text).toBe('+7');
    expect(capped.callouts.at(-1)?.text).toBe('+30');

    const cleared = extractVfxFromEvents(capped, many, 1, snap, cache, 200, 'max');
    expect(cleared.callouts).toHaveLength(0);
    expect(cleared.rays).toHaveLength(0);
    expect(cleared.pulses).toHaveLength(0);
  });

  it('enforces fog visibility, takes ray origins from visible snapshot start positions, and keeps static reduced-motion callouts', () => {
    const snap = makeSnap();
    // Fogged tile (20, 20) and unseen archer #77 (not in snap.floor.actors)
    snap.floor.visible[20 * snap.floor.width + 20] = 0;
    const cache: ActorPosCache = new Map();
    const events = logEvents([
      // DoT tick on unseen actor #77 -> no callout
      { type: 'damaged', turn: 10, actor: 77, amount: 5, source: 'status.poisoned' },
      // Ranged attack from unseen archer #77 onto visible Mira (2,2) -> damage callout on Mira, NO ray from fog
      {
        type: 'attacked',
        turn: 10,
        actor: 77,
        actorDef: 'monster.ash_archer',
        target: 1,
        targetDef: 'actor.adventurer',
        damage: 4,
        hp: 26,
        maxHp: 30,
        floor: 'f1',
        pos: { x: 2, y: 2 },
        ranged: true,
      },
      // Ranged attack on fogged tile (20,20) -> skipped completely
      {
        type: 'attacked',
        turn: 10,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 77,
        targetDef: 'monster.ash_archer',
        damage: 7,
        hp: 5,
        maxHp: 12,
        floor: 'f1',
        pos: { x: 20, y: 20 },
        ranged: true,
      },
      // Visible Mira shoots ranged at Rat (6,2) BEFORE moving from (2,2) -> (1,2) in the same batch
      {
        type: 'attacked',
        turn: 10,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 10,
        targetDef: 'monster.gloam_rat',
        damage: 6,
        hp: 6,
        maxHp: 12,
        floor: 'f1',
        pos: { x: 6, y: 2 },
        ranged: true,
      },
      {
        type: 'moved',
        turn: 10,
        actor: 1,
        from: { x: 2, y: 2 },
        to: { x: 1, y: 2 },
      },
    ]);
    // Update snapshot to reflect Mira's end-of-batch position (1, 2)
    const p0 = snap.party[0];
    const a0 = snap.floor.actors[0];
    if (p0 === undefined || a0 === undefined) throw new Error('Expected party and actor fixture');
    snap.party[0] = { ...p0, pos: { x: 1, y: 2 } };
    snap.floor.actors[0] = { ...a0, pos: { x: 1, y: 2 } };

    const next = extractVfxFromEvents(emptyVfxState(), events, 1, snap, cache, 300, 1);
    expect(next.callouts.map((c) => [c.text, c.pos])).toEqual([
      ['-4', { x: 2, y: 2 }],
      ['-6', { x: 6, y: 2 }],
    ]);
    expect(next.rays).toHaveLength(1);
    expect(next.rays[0]?.from).toEqual({ x: 2, y: 2 });
    expect(next.rays[0]?.to).toEqual({ x: 6, y: 2 });

    // Reduced motion keeps callouts but suppresses rays and pulses.
    const rm = extractVfxFromEvents(
      emptyVfxState(),
      logEvents([
        { type: 'missed', turn: 11, actor: 1, actorDef: 'actor.adventurer', target: 10, targetDef: 'monster.gloam_rat', ranged: true },
        { type: 'abilityUsed', turn: 11, actor: 1, actorDef: 'actor.adventurer', ability: ABILITY_VANGUARD_TAUNT.id, targets: [10], floor: 'f1', pos: { x: 1, y: 2 } },
      ]),
      1,
      snap,
      cache,
      400,
      1,
      { reducedMotion: true },
    );
    expect(rm.callouts.map((c) => c.text)).toEqual(['MISS']);
    expect(rm.rays).toHaveLength(0);
    expect(rm.pulses).toHaveLength(0);
  });
});

describe('computeEdgePips (ETH-223)', () => {
  it('creates directional pips for off-screen allies (with low-HP !), stairs, and relics, skipping on-screen targets', () => {
    const snap = makeSnap();
    snap.party.push(
      {
        id: 2,
        name: 'Soren',
        classId: 'class.lorekeeper',
        raceId: 'race.human',
        floor: 'f1',
        pos: { x: 25, y: 2 },
        alive: true,
        hp: 20,
        maxHp: 20,
        mp: 10,
        maxMp: 10,
        intent: null,
        tactics: defaultPicks('class.lorekeeper'),
        abilities: [],
        talents: {},
        possessed: false,
        awaitingInput: false,
      },
      {
        id: 3,
        name: 'Bram',
        classId: 'class.reaver',
        raceId: 'race.human',
        floor: 'f1',
        pos: { x: 2, y: 28 },
        alive: true,
        hp: 4,
        maxHp: 20,
        mp: 0,
        maxMp: 0,
        intent: null,
        tactics: defaultPicks('class.reaver'),
        abilities: [],
        talents: {},
        possessed: false,
        awaitingInput: false,
      },
    );
    snap.floor.features = [
      { pos: { x: -4, y: 2 }, def: 'feature.stairs_up', feature: { kind: 'stairs', dir: 'up' } },
      { pos: { x: 25, y: 25 }, def: 'feature.stairs_down', feature: { kind: 'stairs', dir: 'down' } },
    ];
    snap.domains.quests.contracts = [
      { contract: CONTRACT_RECOVER_RELIC.id, current: 0, target: 1, complete: false, reward: { renown: 100 } },
    ];
    snap.domains.items.floor = [
      { pos: { x: 1, y: -3 }, def: ITEM_EMBER_RELIQUARY.id, qty: 1, visible: false },
    ];
    snap.domains.run.leaving = true;

    const tileRect: TileRectFn = (pos) => ({ x: pos.x * 20, y: pos.y * 20, w: 20, h: 20 });
    const pips = computeEdgePips(snap, tileRect, { width: 300, height: 240 }, EDGE_PALETTE);

    // Party 1 (2,2) is at px (40,40) -> on-screen, excluded.
    expect(pips.find((p) => p.label === '1')).toBeUndefined();

    const ally2 = pips.find((p) => p.label === '2');
    expect(ally2).toBeDefined();
    expect(ally2?.x).toBeGreaterThan(250);

    const ally3 = pips.find((p) => p.label === '3!');
    expect(ally3).toBeDefined();
    expect(ally3?.urgent).toBe(true);
    expect(ally3?.color).toBe(EDGE_PALETTE.danger);

    const stairsUp = pips.find((p) => p.kind === 'stairsUp');
    expect(stairsUp?.label).toBe('<');
    expect(stairsUp?.color).toBe(EDGE_PALETTE.accent);

    const stairsDown = pips.find((p) => p.kind === 'stairsDown');
    expect(stairsDown?.label).toBe('>');

    const relic = pips.find((p) => p.kind === 'relic');
    expect(relic?.label).toBe('&');
    expect(relic?.color).toBe(EDGE_PALETTE.renown);
  });

  it('treats actors with status arrays cleanly in snapshot fixtures', () => {
    const actor: ActorView = {
      id: 10,
      def: 'monster.gloam_rat',
      pos: { x: 6, y: 2 },
      faction: 'monster',
      name: 'Gloam rat',
      hp: 8,
      maxHp: 12,
      statuses: [{ status: 'status.warded', remaining: 2, potency: 1, shield: 5 }],
    };
    expect(actor.statuses?.[0]?.shield).toBe(5);
  });

  it('skips unidentified (typeUnknown) non-contract relic floor items in computeEdgePips', () => {
    const snap = makeSnap();
    snap.domains.items.floor = [
      { pos: { x: 25, y: 2 }, def: ITEM_EMBER_RELIQUARY.id, qty: 1, visible: true, typeUnknown: true },
    ];
    const tileRect: TileRectFn = (pos) => ({ x: pos.x * 20, y: pos.y * 20, w: 20, h: 20 });
    const pips = computeEdgePips(snap, tileRect, { width: 300, height: 240 }, EDGE_PALETTE);
    expect(pips.find((p) => p.kind === 'relic')).toBeUndefined();

    // Known relic without typeUnknown still shows a relic pip.
    snap.domains.items.floor = [{ pos: { x: 25, y: 2 }, def: ITEM_EMBER_RELIQUARY.id, qty: 1, visible: true }];
    const pipsKnown = computeEdgePips(snap, tileRect, { width: 300, height: 240 }, EDGE_PALETTE);
    expect(pipsKnown.find((p) => p.kind === 'relic')).toBeDefined();
  });

  it('draws full-HP micro bar at 100% width with Ward overlaid on the right end', () => {
    const snap = makeSnap();
    const mStats = snap.domains.stats.members[1];
    if (mStats === undefined) throw new Error('Expected member stats fixture');
    snap.domains.stats.members[1] = {
      ...mStats,
      statuses: [{ status: 'status.warded', remaining: 2, potency: 1, shield: 15 }],
    };
    const rects: { style: string; x: number; y: number; w: number; h: number }[] = [];
    const ctx = {
      fillStyle: '',
      save: () => undefined,
      restore: () => undefined,
      fillRect: (x: number, y: number, w: number, h: number) => {
        rects.push({ style: String(ctx.fillStyle), x, y, w, h });
      },
    } as unknown as CanvasRenderingContext2D;

    const tileRect: TileRectFn = (pos) => ({ x: pos.x * 20, y: pos.y * 20, w: 20, h: 20 });
    drawActorMicroBars(ctx, snap, tileRect, EDGE_PALETTE);

    // barW = 18 at x = 41. Full HP (30/30) fills all 18px; Ward (15/30 = 9px) overlays right half.
    const hpBar = rects.find((r) => r.style === EDGE_PALETTE.good);
    const wardBar = rects.find((r) => r.style === EDGE_PALETTE.mp);
    expect(hpBar).toMatchObject({ x: 41, w: 18 });
    expect(wardBar).toMatchObject({ x: 50, w: 9 });
  });
});
