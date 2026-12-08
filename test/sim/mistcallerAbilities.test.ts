/**
 * ETH-204: Mistcaller's 12 talent-tree abilities and key upgrades across Wellspring, Pyre, and
 * Undertow on fixed seeds: use-when conditions (true & false), cast effects, turnsStatuses,
 * addZoneEffects, conditional modifiers (Fuel the Blaze), and Stoked potency scaling.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ABILITY_EMBER_BOLT,
  ABILITY_MISTCALLER_CHILL_MIST,
  ABILITY_MISTCALLER_FIREBURST,
  ABILITY_MISTCALLER_FONT_OF_LIFE,
  ABILITY_MISTCALLER_GRASPING_TIDE,
  ABILITY_MISTCALLER_INFERNO,
  ABILITY_MISTCALLER_KINDLE,
  ABILITY_MISTCALLER_PURIFY,
  ABILITY_MISTCALLER_RIPTIDE,
  ABILITY_MISTCALLER_SEARING_BRAND,
  ABILITY_MISTCALLER_TIDE_OF_RENEWAL,
  ABILITY_MISTCALLER_WATER_SHIELD,
  ABILITY_MISTCALLER_WELLSPRING,
  ABILITY_SPRING_RAIN,
  CLASS_MISTCALLER,
  TALENTS,
} from '../../src/content';
import { checkInvariants, createRun, getEntity, getFloor, getMemory, moveEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { candidatesOf } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { scaledEffect } from '../../src/sim/abilities/numbers';
import { resolveAbility } from '../../src/sim/abilities/state';
import { zonesOnFloor } from '../../src/sim/combat/zones';
import { statValue } from '../../src/sim/stats/getStat';

const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [
  wall,
  `#${'.'.repeat(WIDTH - 2)}#`,
  `#${'.'.repeat(WIDTH - 2)}#`,
  `#@${'.'.repeat(WIDTH - 3)}#`,
  `#${'.'.repeat(WIDTH - 2)}#`,
  `#${'.'.repeat(WIDTH - 2)}#`,
  `#${'.'.repeat(WIDTH - 2)}#`,
  wall,
];
const RAT = 'monster.gloam_rat';
const T = (key: string) => `talent.mistcaller_${key}`;

function scene(seed = 1, count = 2): { state: RunState; mis: AiActor; allies: AiActor[]; out: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const party = [
    { name: 'Mis', classId: 'class.mistcaller', raceId: 'race.human' },
    ...Array.from({ length: count - 1 }, (_, i) => ({ name: `Ally${i + 1}`, classId: 'class.vanguard', raceId: 'race.human' })),
  ];
  const state = createRun({ party, floorText: HALL, depth: 1, monsters: false }, seed);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const mis = getEntity(state, state.party[0] as EntityId) as AiActor;
  mis.pos = { x: 2, y: 2 };
  const allies = state.party.slice(1).map((id, i) => {
    const a = getEntity(state, id as EntityId) as AiActor;
    a.pos = { x: 3 + i, y: 2 };
    return a;
  });
  const out: SimEvent[] = [];
  return { state, mis, allies, out, emit: (e) => out.push({ ...e, turn: 0 } as SimEvent) };
}

const hold = (e: AiActor, talents: Record<string, number>) => {
  const mapped = Object.fromEntries(Object.entries(talents).map(([k, v]) => [T(k), v]));
  const adv = e.adventurer as NonNullable<AiActor['adventurer']>;
  adv.talents = mapped;
  const granted = Object.keys(mapped).flatMap((id) =>
    TALENTS.get(id)
      .grants.filter((g): g is { kind: 'ability'; ability: string } => g.kind === 'ability')
      .map((g) => g.ability),
  );
  adv.abilities = [...(CLASS_MISTCALLER.abilities ?? []), ...granted];
};
const foe = (state: RunState, x: number, y = 2, def = RAT): AiActor => spawnMonster(state, def, 'd1', { x, y }) as AiActor;
const maxHp = (state: RunState, e: ActorEntity) => statValue(state, e, 'hp');
const hurt = (state: RunState, e: ActorEntity, percent: number) => {
  e.actor.hp = Math.floor((maxHp(state, e) * percent) / 100);
};
const statusOf = (e: ActorEntity, status: string) => e.stats?.statuses.find((s) => s.status === status);
const addStatus = (e: ActorEntity, status: string, remaining = 5, potency = 1) =>
  e.stats?.statuses.push({ status, remaining, potency } as never);
const options = (state: RunState, actor: AiActor, abilityId: string) => candidatesOf({ state, actor }).filter((c) => c.def.id === abilityId);

describe('Wellspring tree abilities & upgrades (ETH-204)', () => {
  it('Purify targets only allies with Poisoned/Burning/Bleeding/Chilled, removes them, and heals 3 HP', () => {
    const { state, mis, allies, emit } = scene(1, 2);
    const ally = allies[0] as AiActor;
    hold(mis, { purify: 1 });
    expect(options(state, mis, ABILITY_MISTCALLER_PURIFY.id)).toHaveLength(0);

    addStatus(ally, 'status.poisoned', 4);
    addStatus(ally, 'status.bleeding', 4);
    addStatus(ally, 'status.regenerating', 4);
    hurt(state, ally, 60);
    const before = ally.actor.hp;

    expect(options(state, mis, ABILITY_MISTCALLER_PURIFY.id)).toHaveLength(1);
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_PURIFY.id), ally, emit);
    expect(statusOf(ally, 'status.poisoned')).toBeUndefined();
    expect(statusOf(ally, 'status.bleeding')).toBeUndefined();
    expect(statusOf(ally, 'status.regenerating')).toBeDefined();
    expect(ally.actor.hp).toBe(before + 3);
  });

  it('Clear Water, Gentle Current, and Lasting Rain upgrade Spring Rain', () => {
    const { state, mis, allies, emit } = scene(1, 2);
    const ally = allies[0] as AiActor;
    hold(mis, { clear_water: 2, gentle_current: 2, lasting_rain: 2 });
    const res = resolveAbility(state, mis, ABILITIES.get(ABILITY_SPRING_RAIN.id));
    expect(res).toMatchObject({ cooldown: 4, statusPotencyAdd: 2, effectTurnsAdd: 4 });
    runCast(state, mis, ABILITIES.get(ABILITY_SPRING_RAIN.id), ally, emit);
    expect(statusOf(ally, 'status.renewing')).toMatchObject({ remaining: 10, potency: 4 });
  });

  it('Tide of Renewal + Rising Tide + Overflowing and Font of Life heal the party', () => {
    const { state, mis, allies, emit } = scene(1, 3);
    const [a1, a2] = allies as [AiActor, AiActor];
    hold(mis, { tide_of_renewal: 1, rising_tide: 2, overflowing: 2, font_of_life: 1 });
    hurt(state, a1, 70);
    expect(options(state, mis, ABILITY_MISTCALLER_TIDE_OF_RENEWAL.id)).toHaveLength(0);

    hurt(state, a2, 70);
    expect(options(state, mis, ABILITY_MISTCALLER_TIDE_OF_RENEWAL.id)).toHaveLength(1);
    expect(resolveAbility(state, mis, ABILITIES.get(ABILITY_MISTCALLER_TIDE_OF_RENEWAL.id))).toMatchObject({ radius: 5, statusPotencyAdd: 2 });
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_TIDE_OF_RENEWAL.id), undefined, emit);
    expect(statusOf(a1, 'status.renewing')?.potency).toBe(4);
    expect(statusOf(a2, 'status.renewing')?.potency).toBe(4);

    // Font of Life triggers at 2 allies < 30% HP (or 3 < 50%), reaches allies across full sight (distance 6, and 8 with Keen-eyed), heals 16 at Wits 13, and refreshes Renewing.
    moveEntity(state, a2.id, 'd1', { x: 8, y: 2 });
    hurt(state, a1, 25);
    hurt(state, a2, 25);
    expect(options(state, mis, ABILITY_MISTCALLER_FONT_OF_LIFE.id)).toHaveLength(1);
    const a1Before = a1.actor.hp;
    const a2Before = a2.actor.hp;
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_FONT_OF_LIFE.id), undefined, emit);
    expect(a1.actor.hp).toBe(Math.min(maxHp(state, a1), a1Before + 16));
    expect(a2.actor.hp).toBe(Math.min(maxHp(state, a2), a2Before + 16));
  });

  it('Wellspring places a ground zone, Deep Spring extends it to 16 turns, and Cleansing Spring integrates with scaledEffect and removes 1 harmful status per turn', () => {
    const { state, mis, allies, emit } = scene(1, 2);
    const ally = allies[0] as AiActor;
    hold(mis, { wellspring: 1, deep_spring: 1 });
    hurt(state, mis, 70);
    hurt(state, ally, 70);
    expect(options(state, mis, ABILITY_MISTCALLER_WELLSPRING.id).length).toBeGreaterThan(0);

    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_WELLSPRING.id), undefined, emit, { x: 2, y: 2 });
    const deepZones = zonesOnFloor(state, 'd1');
    expect(deepZones).toHaveLength(1);
    expect(deepZones[0]).toMatchObject({ name: 'Wellspring', turnsLeft: 16 });

    // Swap Deep Spring for Cleansing Spring on a fresh scene and tick once.
    const s2 = scene(2, 2);
    const a2 = s2.allies[0] as AiActor;
    hold(s2.mis, { purify: 1, clear_water: 3, still_waters: 5, wellspring: 1, cleansing_spring: 1 });
    const wsDef = ABILITIES.get(ABILITY_MISTCALLER_WELLSPRING.id);
    const wsRes = resolveAbility(s2.state, s2.mis, wsDef);
    const scaledZone = scaledEffect(s2.state, s2.mis, wsDef.effects[0] as never, 0, wsRes);
    expect(scaledZone.kind === 'createZone' && scaledZone.effects).toEqual([
      { kind: 'heal', amount: 2 },
      { kind: 'removeStatus', which: 'harmful', max: 1 },
    ]);
    hurt(s2.state, s2.mis, 70);
    hurt(s2.state, a2, 70);
    addStatus(a2, 'status.poisoned', 5);
    addStatus(a2, 'status.burning', 5);
    const hpBefore = a2.actor.hp;
    runCast(s2.state, s2.mis, ABILITIES.get(ABILITY_MISTCALLER_WELLSPRING.id), undefined, s2.emit, { x: 3, y: 2 });
    // Creation pulse heals 2 HP and washes away 1 harmful status (Poisoned, oldest first), leaving Burning.
    expect(statusOf(a2, 'status.poisoned')).toBeUndefined();
    expect(statusOf(a2, 'status.burning')).toBeDefined();

    // Next turn's pulse removes the remaining harmful status (Burning).
    step(s2.state, [], { decide: () => ({ id: 'wait' }) });
    expect(a2.actor.hp).toBeGreaterThanOrEqual(hpBefore - 2 + 2);
    expect(statusOf(a2, 'status.burning')).toBeUndefined();
    expect(checkInvariants(s2.state)).toEqual([]);
  });
});

describe('Pyre tree abilities & upgrades (ETH-204)', () => {
  it('Kindle, Stoked, Quick Kindling, Ember Focus, and Fuel the Blaze work together', () => {
    const { state, mis, out, emit } = scene(3, 1);
    const target = foe(state, 6, 2, 'monster.basalt_giant');
    hold(mis, { kindle: 1, stoked: 3, ember_focus: 2, quick_kindling: 1, fuel_the_blaze: 1 });

    expect(resolveAbility(state, mis, ABILITIES.get(ABILITY_MISTCALLER_KINDLE.id))).toMatchObject({ mp: 2, cooldown: 4 });
    expect(options(state, mis, ABILITY_MISTCALLER_KINDLE.id)).toHaveLength(1);

    // Without Burning, Fuel the Blaze adds 0 to Ember Bolt (only Ember Focus +2 + base 2..4 + floor(13*0.25)=3 => 7..9).
    const beforeCold = target.actor.hp;
    runCast(state, mis, ABILITIES.get(ABILITY_EMBER_BOLT.id), target, emit);
    const coldDmg = beforeCold - target.actor.hp;
    expect(coldDmg).toBeGreaterThanOrEqual(7);
    expect(coldDmg).toBeLessThanOrEqual(9);

    // Cast Kindle: Burning potency 1 + 3*0.5 = 2.5 -> 5 dmg/turn! And Kindle stops offering once target is Burning.
    mis.actor.cooldowns = {};
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_KINDLE.id), target, emit);
    expect(statusOf(target, 'status.burning')).toMatchObject({ remaining: 4, potency: 2.5 });
    // Burning is 2 a turn at potency 1, so Stoked rank 3 ticks for 5.
    let tick: SimEvent | undefined;
    for (let i = 0; i < 40 && tick === undefined; i++) {
      tick = step(state, [], { decide: () => ({ id: 'wait' }) }).find((e) => e.type === 'damaged' && e.actor === target.id && e.source === 'status.burning');
    }
    expect(tick).toMatchObject({ amount: 5 });
    expect(options(state, mis, ABILITY_MISTCALLER_KINDLE.id)).toHaveLength(0);

    // Against Burning foe, Fuel the Blaze adds +3 damage to Ember Bolt (10..12 total) and emits bonusApplied.
    target.actor.hp = maxHp(state, target);
    const beforeHot = target.actor.hp;
    mis.actor.cooldowns = {};
    mis.actor.mp = 10;
    runCast(state, mis, ABILITIES.get(ABILITY_EMBER_BOLT.id), target, emit);
    const hotDmg = beforeHot - target.actor.hp;
    expect(hotDmg).toBeGreaterThanOrEqual(10);
    expect(hotDmg).toBeLessThanOrEqual(12);
    expect(out.some((e) => e.type === 'bonusApplied' && e.source === T('fuel_the_blaze'))).toBe(true);
  });

  it('Fireburst + Wildfire, Searing Brand + Lingering Embers + Terror of Flame (scoped turnsStatuses), and Inferno', () => {
    const { state, mis, allies, emit } = scene(4, 2);
    const ally = allies[0] as AiActor;
    moveEntity(state, ally.id, 'd1', { x: 5, y: 2 });
    const f1 = foe(state, 6, 2, 'monster.bone_gnawer');
    const f2 = foe(state, 7, 2, 'monster.bone_gnawer');
    const f3 = foe(state, 8, 2, 'monster.bone_gnawer');
    f1.pos = { x: 6, y: 2 };
    f2.pos = { x: 7, y: 2 };
    f3.pos = { x: 8, y: 2 };

    hold(mis, { fireburst: 1, wildfire: 2, searing_brand: 1, lingering_embers: 2, terror_of_flame: 1, inferno: 1 });

    // Wildfire rank 2: -4 cd, +1 radius -> radius 2, cooldown 10. Respects mpLeft: 3 (needs >= 9 MP).
    expect(resolveAbility(state, mis, ABILITIES.get(ABILITY_MISTCALLER_FIREBURST.id))).toMatchObject({ radius: 2, cooldown: 10 });
    mis.actor.mp = 8;
    expect(options(state, mis, ABILITY_MISTCALLER_FIREBURST.id)).toHaveLength(0);
    mis.actor.mp = 13;
    expect(options(state, mis, ABILITY_MISTCALLER_FIREBURST.id).length).toBeGreaterThan(0);

    // Searing Brand only triggers when a foe is hitting an ally below 50% HP and Fear would land (skips Resolved foes even when not Burning).
    expect(options(state, mis, ABILITY_MISTCALLER_SEARING_BRAND.id)).toHaveLength(0);
    hurt(state, ally, 40);
    expect(options(state, mis, ABILITY_MISTCALLER_SEARING_BRAND.id).map((c) => c.primary?.id)).toContain(f1.id);
    addStatus(f1, 'status.resolved', 6);
    expect(options(state, mis, ABILITY_MISTCALLER_SEARING_BRAND.id).map((c) => c.primary?.id)).not.toContain(f1.id);
    if (f1.stats !== undefined) f1.stats.statuses = [];

    // Scoped turnsStatuses check: Lingering Embers (+2) lengthens Burning (2+2=4) without touching Feared; Terror of Flame (+1) lengthens Feared (3+1=4) without touching Burning.
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_SEARING_BRAND.id), f1, emit);
    expect(statusOf(f1, 'status.feared')?.remaining).toBe(4);
    expect(statusOf(f1, 'status.burning')?.remaining).toBe(4);

    // Inferno requires 3+ affected foes (f1, f2, f3 centered on f2 at radius 2) and deals 8 + floor(13*0.5) = 14 damage + 6t Burning (4 + 2).
    mis.actor.mp = 20;
    expect(options(state, mis, ABILITY_MISTCALLER_INFERNO.id).map((c) => c.primary?.id)).toContain(f2.id);
    const f3Before = f3.actor.hp;
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_INFERNO.id), f2, emit);
    expect(f3.actor.hp).toBe(Math.max(0, f3Before - 14));
    if (f3.actor.hp > 0) expect(statusOf(f3, 'status.burning')?.remaining).toBe(6);
  });
});

describe('Undertow tree abilities & upgrades (ETH-204)', () => {
  it('Grasping Tide + Undertow Pull + Drowning Grip respects Root immunity, MP reserve, and adjacent foes', () => {
    const { state, mis, emit } = scene(5, 1);
    const f1 = foe(state, 5, 2, 'monster.bone_gnawer');
    hold(mis, { grasping_tide: 1, undertow_pull: 2, drowning_grip: 1 });
    expect(options(state, mis, ABILITY_MISTCALLER_GRASPING_TIDE.id)).toHaveLength(1);

    // Sure-footed (Root-immune) skips Grasping Tide even with Drowning Grip adding Chilled.
    addStatus(f1, 'status.sure_footed', 5);
    expect(options(state, mis, ABILITY_MISTCALLER_GRASPING_TIDE.id)).toHaveLength(0);
    if (f1.stats !== undefined) f1.stats.statuses = [];

    // Keeps 3 MP reserve for Spring Rain (3 MP cost + 3 reserve = 6 MP needed).
    mis.actor.mp = 5;
    expect(options(state, mis, ABILITY_MISTCALLER_GRASPING_TIDE.id)).toHaveLength(0);
    mis.actor.mp = 13;

    // Undertow Pull (+2 turns) is scoped to status.rooted so Drowning Grip's status.chilled stays at 3 turns.
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_GRASPING_TIDE.id), f1, emit);
    expect(statusOf(f1, 'status.rooted')?.remaining).toBe(5);
    expect(statusOf(f1, 'status.chilled')?.remaining).toBe(3);

    // Adjacent foe blocks Grasping Tide's useWhen.
    foe(state, 3, 2);
    mis.actor.cooldowns = {};
    expect(options(state, mis, ABILITY_MISTCALLER_GRASPING_TIDE.id)).toHaveLength(0);
  });

  it('Water Shield + Bracing Cold + Stillwater + Shield of Ice also leaves the ally Fortified', () => {
    const { state, mis, allies, emit } = scene(6, 3);
    const [ally, other] = allies as [AiActor, AiActor];
    hold(mis, { water_shield: 1, bracing_cold: 2, stillwater: 3, shield_of_ice: 1 });
    expect(resolveAbility(state, mis, ABILITIES.get(ABILITY_MISTCALLER_WATER_SHIELD.id))).toMatchObject({ cooldown: 12, effectAmountAdd: 4 });

    hurt(state, ally, 50);
    expect(options(state, mis, ABILITY_MISTCALLER_WATER_SHIELD.id)).toHaveLength(0);
    foe(state, 3, 3);
    expect(options(state, mis, ABILITY_MISTCALLER_WATER_SHIELD.id)).toHaveLength(1);

    const baseArmor = statValue(state, ally, 'armor');
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_WATER_SHIELD.id), ally, emit);
    // Ward: 4 + floor(13/3) + 4 = 12 shield; Shield of Ice leaves the ally Fortified (+1 armor) for the Ward's 8 turns.
    expect(statusOf(ally, 'status.warded')).toMatchObject({ remaining: 8, shield: 12 });
    expect(statusOf(ally, 'status.fortified')).toMatchObject({ remaining: 8 });
    expect(statValue(state, ally, 'armor')).toBe(baseArmor + 1);

    // Without the node, the same cast leaves no Fortified.
    const s2 = scene(6, 3);
    hold(s2.mis, { water_shield: 1 });
    runCast(s2.state, s2.mis, ABILITIES.get(ABILITY_MISTCALLER_WATER_SHIELD.id), s2.allies[0] as AiActor, s2.emit);
    expect(statusOf(s2.allies[0] as AiActor, 'status.fortified')).toBeUndefined();
    expect(statusOf(other, 'status.fortified')).toBeUndefined();
  });

  it('Chill Mist + Spreading Mist (with mpLeft reserve) and Riptide push back and chill crowds', () => {
    const { state, mis, emit } = scene(7, 1);
    mis.pos = { x: 2, y: 3 };
    const f1 = foe(state, 5, 3, 'monster.bone_gnawer');
    const f2 = foe(state, 4, 4, 'monster.bone_gnawer');
    const f3 = foe(state, 3, 3, 'monster.bone_gnawer');
    hold(mis, {
      grasping_tide: 1,
      riverborn: 3,
      undertow_pull: 2,
      water_shield: 1,
      bracing_cold: 2,
      tidecaller: 3,
      chill_mist: 1,
      cold_blood: 5,
      drowning_grip: 1,
      spreading_mist: 2,
      riptide: 1,
    });

    expect(resolveAbility(state, mis, ABILITIES.get(ABILITY_MISTCALLER_CHILL_MIST.id))).toMatchObject({ radius: 2, effectTurnsAdd: 2 });
    mis.actor.mp = 7;
    expect(options(state, mis, ABILITY_MISTCALLER_CHILL_MIST.id)).toHaveLength(0);
    mis.actor.mp = 13;
    expect(options(state, mis, ABILITY_MISTCALLER_CHILL_MIST.id).length).toBeGreaterThan(0);

    // Riptide triggers at 3+ foes within 3 tiles, pushes them back 2 tiles, and chills for 4 turns.
    expect(options(state, mis, ABILITY_MISTCALLER_RIPTIDE.id)).toHaveLength(1);
    runCast(state, mis, ABILITIES.get(ABILITY_MISTCALLER_RIPTIDE.id), undefined, emit);
    expect(f1.pos.x).toBe(7);
    expect(f2.pos.x).toBe(6);
    expect(f3.pos.x).toBe(5);
    expect(statusOf(f1, 'status.chilled')?.remaining).toBe(4);
    expect(statusOf(f3, 'status.chilled')?.remaining).toBe(4);
    expect(checkInvariants(state)).toEqual([]);
  });
});
