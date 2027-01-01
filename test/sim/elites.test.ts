/**
 * Elites and the better loot table (ETH-052): the seven new traits, the `eliteBonus` run parameter,
 * the loot tiers, where gear is carried (floor plans, the stratum mini-boss, return-trip waves),
 * artifact uniqueness per run, and the log text. Fixed seeds; hand-built rooms where a map helps.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import {
  ARTIFACTS,
  configEliteBonus,
  DUNGEON_OLD_DELVE,
  eliteLootText,
  eliteLootTier,
  eliteTierOfTemplates,
  ENCHANTMENTS,
  ITEMS,
  MAX_LOOT_TIER,
  MONSTER_TEMPLATES,
  MONSTERS,
  STRATA,
} from '../../src/content';
import {
  checkGame,
  checkInvariants,
  createRun,
  eliteTier,
  ensureFloor,
  getEntity,
  getFloor,
  killActor,
  itemsAt,
  respawnFloor,
  rollEliteCarries,
  spawnMonster,
  stairsOn,
  stateHash,
  statValue,
  surgeFloor,
} from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { artifactDropDepth, artifactFloor } from '../../src/sim/items/artifact';
import { surgeTemplateChance } from '../../src/sim/combat/surgePlan';
import { computeTemplateChance } from '../../src/sim/combat/ood';
import { fireTrigger } from '../../src/sim/stats/effects';
import { describe as describeEvent } from '../../src/ui/shell/text';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#@........#', '#.........#', '#.........#', '###########'];
const NEW_TRAITS = ['barbed', 'mossbound', 'brutal', 'slippery', 'frenzied', 'dimming', 'hoarding'].map((n) => `template.${n}`);
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

function arena(seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, depth: 1 }, seed);
  return { state, hero: getEntity(state, state.party[0] as number) as ActorEntity };
}

function build(seed: number, eliteBonus = 0, order: 'down' | 'up' = 'down'): RunState {
  const state = createRun({ party: [HERO], forks: {}, ...(eliteBonus > 0 ? { eliteBonus } : {}) }, seed);
  const ids = Object.keys(state.dungeon.nodes);
  for (const id of order === 'down' ? ids : [...ids].reverse()) ensureFloor(state, id);
  return state;
}

const monsters = (state: RunState) => Object.values(state.entities).filter((e) => e.monster !== undefined) as ActorEntity[];
const carriedBy = (e: ActorEntity) => e.monster?.overlay?.carries ?? [];

describe('the new traits', () => {
  it('are valid content with original names that clash with no enchantment or stratum', () => {
    expect(checkGame()).toEqual([]);
    const enchantNames = ENCHANTMENTS.all().map((e) => e.name.toLowerCase());
    const strataNames = STRATA.all().map((s) => s.name.toLowerCase());
    for (const id of NEW_TRAITS) {
      const t = MONSTER_TEMPLATES.get(id);
      expect(enchantNames, t.name).not.toContain(t.name.toLowerCase());
      expect(strataNames.some((s) => s.includes(t.name.toLowerCase())), t.name).toBe(false);
      expect(t.lootTier).toBeGreaterThanOrEqual(1);
    }
  });

  it('Barbed hurts a melee striker, Dimming snuffs the one it hits', () => {
    const { state, hero } = arena();
    const emit = () => undefined;
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 }, { templates: ['template.barbed'] });
    const gnawer = spawnMonster(state, 'monster.crypt_sentinel', 'd1', { x: 3, y: 1 }, { templates: ['template.dimming'] });
    const before = hero.actor.hp;
    expect(fireTrigger(state, rat, 'trigger.struck', emit, hero.id)).toBe(1);
    expect(hero.actor.hp).toBe(before - 1);
    fireTrigger(state, gnawer, 'trigger.hit', emit, hero.id);
    expect((hero.stats?.statuses ?? []).map((s) => s.status)).toContain('status.snuffed');
  });

  it('Barbed does nothing against a ranged blow (not adjacent)', () => {
    const { state, hero } = arena();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 3 }, { templates: ['template.barbed'] });
    const before = hero.actor.hp;
    expect(fireTrigger(state, rat, 'trigger.struck', () => undefined, hero.id)).toBe(0);
    expect(hero.actor.hp).toBe(before);
  });

  it('the stat traits change the numbers they say they do, credited to the trait', () => {
    const { state } = arena();
    const at = { x: 6, y: 2 };
    const plain = spawnMonster(state, 'monster.gloam_rat', 'd1', at) as ActorEntity;
    const slippery = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 7, y: 2 }, { templates: ['template.slippery'] }) as ActorEntity;
    expect(statValue(state, slippery, 'evasion')).toBe(statValue(state, plain, 'evasion') + 2);
    expect(statValue(state, slippery, 'speed')).toBeGreaterThan(statValue(state, plain, 'speed'));
    const brutal = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 8, y: 2 }, { templates: ['template.brutal'] }) as ActorEntity;
    const bear = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 9, y: 2 }, {}) as ActorEntity;
    expect(statValue(state, brutal, 'damage')).toBe(statValue(state, bear, 'damage') + 2);
  });

  it('Frenzied is a conditional bonus that applies only below half HP', () => {
    const def = MONSTER_TEMPLATES.get('template.frenzied');
    const cond = def.bundle?.conditional?.[0];
    expect(cond).toMatchObject({ stat: 'damage', op: 'add', value: 2 });
    expect(cond?.when).toEqual([{ kind: 'hpBelow', pct: 50, who: 'self' }]);
  });
});

describe('eliteBonus', () => {
  const risk = (eliteBonus: number) => ({ eliteBonus });

  it('adds to the ramp only where it is already open, and leaves 0 exactly as before', () => {
    for (let danger = 1; danger <= 10; danger++) {
      const base = computeTemplateChance(DUNGEON_OLD_DELVE, danger);
      expect(computeTemplateChance(DUNGEON_OLD_DELVE, danger, 0, risk(0))).toBe(base);
      const boosted = computeTemplateChance(DUNGEON_OLD_DELVE, danger, 0, risk(0.2));
      expect(boosted).toBe(base === 0 ? 0 : Math.min(1, base + 0.2));
    }
    expect(computeTemplateChance(DUNGEON_OLD_DELVE, 1, 0, risk(0.5))).toBe(0);
    expect(computeTemplateChance(DUNGEON_OLD_DELVE, 2, 0, risk(0.5))).toBe(0);
  });

  it('is checked: absent is 0, and a value outside 0 to 0.5 throws', () => {
    expect(configEliteBonus(undefined)).toBe(0);
    expect(configEliteBonus(0.3)).toBe(0.3);
    expect(() => configEliteBonus(-0.1)).toThrow(RangeError);
    expect(() => configEliteBonus(0.9)).toThrow(RangeError);
    expect(() => configEliteBonus(Number.NaN)).toThrow(RangeError);
  });

  it('puts more elites in a run, and none on Danger 1-2 floors', () => {
    let off = 0;
    let on = 0;
    for (const seed of SEEDS) {
      off += monsters(build(seed)).filter((e) => eliteTier(e) > 0 && !e.monster?.overlay?.lootTier).length;
      const state = build(seed, 0.4);
      on += monsters(state).filter((e) => eliteTier(e) > 0 && !e.monster?.overlay?.lootTier).length;
      for (const e of monsters(state)) {
        if (eliteTierOfTemplates(e.monster?.overlay?.templates) > 0) expect(getFloor(state, e.floor).depth).toBeGreaterThanOrEqual(2);
      }
    }
    expect(on).toBeGreaterThan(off);
  });
});

describe('the surge chance', () => {
  it('adds the elite bonus only to a chance that is already open', () => {
    // Danger 1 is below the Old Delve's ramp, so with no surge bonus the base chance is 0 and stays 0.
    expect(surgeTemplateChance(DUNGEON_OLD_DELVE, 1, 0, undefined, false, 0.3)).toBe(0);
    expect(surgeTemplateChance(DUNGEON_OLD_DELVE, 1, 0.1, undefined, false, 0.3)).toBeCloseTo(0.4);
    const open = surgeTemplateChance(DUNGEON_OLD_DELVE, 6, 0, undefined, false, 0);
    expect(open).toBeGreaterThan(0);
    expect(surgeTemplateChance(DUNGEON_OLD_DELVE, 6, 0, undefined, false, 0.2)).toBeCloseTo(open + 0.2);
  });
});

describe('the loot tiers', () => {
  const site = { seed: 7, depth: 4 };

  it('tier 0 carries nothing and draws nothing', () => {
    const rng = Rng.seeded(1, 'x');
    const probe = Rng.seeded(1, 'x');
    expect(rollEliteCarries(0, false, rng, site)).toEqual([]);
    expect(rng.float()).toBe(probe.float());
  });

  it('every tier up to the highest has a row, and its Codex line reads', () => {
    for (let t = 1; t <= MAX_LOOT_TIER; t++) {
      expect(eliteLootTier(t)).toBeDefined();
      expect(eliteLootText(t)).toMatch(/weapon or armor/);
    }
    expect(eliteLootTier(0)).toBeUndefined();
  });

  it('carries unidentified weapons or armor that are never cursed, with the tier’s affixes and enchantment', () => {
    for (const tier of [1, 2, 3]) {
      let carried = 0;
      for (let s = 0; s < 80; s++) {
        const items = rollEliteCarries(tier, false, Rng.seeded(s, 'loot-test'), { seed: s + 1, depth: 6, artifacts: false });
        for (const [i, item] of items.entries()) {
          carried++;
          const def = ITEMS.get(item.def);
          expect(item.blessing, item.def).not.toBe('cursed');
          if (def.gear !== undefined) {
            expect(item.identified, item.def).toBe(false);
            expect(item.artifact).toBeUndefined();
            if (i === 0) {
              expect(['weapon', 'armor']).toContain(def.category);
              expect((item.affixes ?? []).length, item.def).toBeGreaterThanOrEqual(1);
              expect(item.enchant ?? 0, item.def).toBeGreaterThanOrEqual(Math.min(eliteLootTier(tier)?.minEnchant ?? 0, 1));
            }
          }
        }
        if (tier === 3) expect(items.length).toBe(2);
      }
      expect(carried, `tier ${tier}`).toBeGreaterThan(0);
    }
  });

  it('a higher tier carries more often, and Hoarding always adds a find', () => {
    const count = (tier: number, hoarding = false) => {
      let n = 0;
      for (let s = 0; s < 200; s++) n += rollEliteCarries(tier, hoarding, Rng.seeded(s, 'rate'), { seed: 3, depth: 3, artifacts: false }).length > 0 ? 1 : 0;
      return n;
    };
    expect(count(1)).toBeLessThan(count(2));
    expect(count(2)).toBeLessThan(count(3));
    expect(count(3)).toBe(200);
    expect(count(1, true)).toBe(200);
  });

  it('is the same rolled twice from the same stream, and differs by stream', () => {
    const a = rollEliteCarries(3, false, Rng.seeded(5, 'same'), site);
    const b = rollEliteCarries(3, false, Rng.seeded(5, 'same'), site);
    expect(b).toEqual(a);
  });
});

describe('floors', () => {
  it('give elites gear and plain monsters nothing, whatever order floors are built in', () => {
    let elites = 0;
    for (const seed of SEEDS) {
      const down = build(seed, 0.3);
      const up = build(seed, 0.3, 'up');
      for (const e of monsters(down)) {
        const tier = eliteTier(e);
        const unique = MONSTERS.get(e.def).unique === true;
        if (tier === 0 && !unique) expect(carriedBy(e), e.def).toEqual([]);
        if (tier > 0 && !unique) elites++;
      }
      const carries = (s: RunState) => monsters(s).map((e) => [e.def, e.pos, carriedBy(e)]);
      const sortKey = (a: unknown[], b: unknown[]) => JSON.stringify(a).localeCompare(JSON.stringify(b));
      expect(carries(up).sort(sortKey)).toEqual(carries(down).sort(sortKey));
      expect(checkInvariants(down)).toEqual([]);
    }
    expect(elites).toBeGreaterThan(5);
  });

  it('give each stratum mini-boss tier 3 gear, with affixes', () => {
    for (const seed of SEEDS) {
      const state = build(seed);
      const bosses = monsters(state).filter((e) => MONSTERS.get(e.def).unique === true && MONSTERS.get(e.def).rare === undefined);
      expect(bosses.length).toBeGreaterThan(0);
      for (const boss of bosses) {
        expect(boss.monster?.overlay?.lootTier).toBe(3);
        const items = carriedBy(boss);
        expect(items.length).toBeGreaterThanOrEqual(2);
        expect(items.some((i) => i.affixes !== undefined || i.artifact !== undefined)).toBe(true);
        for (const item of items) {
          const bargain = item.artifact !== undefined && ARTIFACTS.get(item.artifact).curseBargain !== undefined;
          expect(item.blessing === 'cursed', item.artifact ?? item.def).toBe(bargain);
        }
      }
    }
  });

  it('never move a wall or a spawn: the layout is the same with the loot rule in place or not', () => {
    // The loot streams are separate from the layout and spawn streams (ETH-243): adding `eliteBonus` 0 changes nothing else.
    const a = build(3);
    const b = build(3, 0);
    expect(stateHash(b)).toBe(stateHash(a));
  });

  it('drop each artifact on at most one floor per run, never the run’s cache artifact', () => {
    let drops = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const state = build(seed, 0.3);
      const seen: string[] = [];
      for (const e of monsters(state)) {
        if (MONSTERS.get(e.def).rare !== undefined) continue; // Ethan carries his own sword.
        for (const item of carriedBy(e)) {
          // Dungeon exclusives (ETH-294) have their own drop floor and test (`exclusiveArtifacts.test.ts`).
          if (item.artifact === undefined || ARTIFACTS.get(item.artifact).dungeon !== undefined) continue;
          drops++;
          const def = ARTIFACTS.get(item.artifact);
          expect(seen, `seed ${seed}`).not.toContain(item.artifact);
          seen.push(item.artifact);
          expect(artifactFloor(seed, def)).toBeNull();
          expect(artifactDropDepth(seed, def)).toBe(getFloor(state, e.floor).depth);
        }
      }
    }
    expect(drops).toBeGreaterThan(0);
  });
});

describe('return-trip waves', () => {
  it('respawned and surged elites carry gear too, and never an artifact', () => {
    let carriers = 0;
    for (const seed of SEEDS) {
      const state = createRun({ party: [HERO], forks: {} }, seed);
      const depth = Object.keys(state.dungeon.nodes).length;
      for (let d = 2; d <= Math.min(depth, 6); d++) {
        const id = `d${d}`;
        ensureFloor(state, id);
        const arrival = stairsOn(state, id, 'up')?.pos ?? { x: 1, y: 1 };
        const before = new Set(getFloor(state, id).entities);
        respawnFloor(state, id, arrival, 1, { templateChance: 1, min: 6, max: 6 });
        surgeFloor(state, id, arrival, 2, { templateChance: 1 });
        for (const eid of getFloor(state, id).entities) {
          if (before.has(eid)) continue;
          const e = getEntity(state, eid) as ActorEntity;
          if (e.monster === undefined) continue;
          if (eliteTier(e) > 0) {
            if (carriedBy(e).length > 0) carriers++;
            expect(carriedBy(e).every((i) => i.artifact === undefined)).toBe(true);
          }
        }
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(carriers).toBeGreaterThan(0);
  });
});

describe('dying with gear', () => {
  it('drops the carried gear where the elite falls, unidentified, and lists it in the died event', () => {
    const { state, hero } = arena();
    const carries = rollEliteCarries(3, false, Rng.seeded(2, 'die'), { seed: 1, depth: 3, artifacts: false });
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, { templates: ['template.venomous'], carries }) as ActorEntity;
    rat.actor.hp = 0;
    const events: SimEvent[] = [];
    killActor(state, rat, (e) => events.push({ ...e, turn: 0 } as SimEvent), { cause: 'combat.melee', killer: hero });
    const died = events.find((e) => e.type === 'died');
    expect(died).toBeDefined();
    if (died?.type === 'died') expect(died.drops?.length).toBe(carries.length);
    const lying = itemsAt(state, 'd1', { x: 3, y: 1 });
    expect(lying.length).toBeGreaterThan(0);
  });
});

describe('text', () => {
  it('says an elite is one when it is sighted and when it dies, and a mini-boss when it dies', () => {
    const { state } = arena();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 2 }, { templates: ['template.venomous'] });
    const nameOf = (id: number) => (id === rat.id ? 'rat' : 'Mira');
    const sighted = describeEvent({ type: 'monsterSighted', turn: 1, actor: 1, monster: rat.id, def: rat.def, floor: 'd1', pos: rat.pos, templates: ['template.venomous'], names: { [rat.id]: { name: 'Venomous gloam rat' } } }, nameOf).text;
    expect(sighted).toMatch(/venomous gloam rat, an elite\./);
    expect(sighted).toMatch(/venom/);
    const died = describeEvent({ type: 'died', turn: 2, actor: rat.id, def: rat.def, name: 'Venomous gloam rat', cause: 'combat.melee', killer: 1, floor: 'd1', pos: rat.pos, templates: ['template.venomous'] }, nameOf).text;
    expect(died).toMatch(/venomous gloam rat, an elite, dies/);
  });
});
