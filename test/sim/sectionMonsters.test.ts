/**
 * A section's own monsters (ETH-387): the Danger scaling shared with the Roused locals, the scaled
 * `spawn` outcome, and that no pool, surge or respawn ever draws such a def. The defs here exist only
 * in this file (vitest isolates each file's registries).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BONUS_SECTIONS,
  defineEncounter,
  defineMonster,
  DUNGEON_UNDERFOLD,
  DUNGEONS,
  FEATURE_FOUNTAIN,
  MONSTER_GLOAM_RAT,
  MONSTER_KIND,
  validateContent,
} from '../../src/content';
import type { MonsterDef } from '../../src/content';
import {
  checkInvariants,
  createRun,
  ensureFloor,
  floorDanger,
  getEntity,
  getStat,
  monsterName,
  monsterThreat,
  moveEntity,
  performAction,
  respawnFloor,
  SECTION_BUILDERS,
  spawnMonster,
  stairsOn,
  step,
  surgeFloor,
} from '../../src/sim';
import type { ActorEntity, Entity, EntityId, FloorId, MonsterOverlay, RunState } from '../../src/sim';
import { dangerGapOverlay, ownDanger, scaledToDanger } from '../../src/sim/combat/dangerScaling';
import { buildScaledLocalSurgeOverlay } from '../../src/sim/combat/encounterSurge';
import { monstersForDanger } from '../../src/sim/combat/monsters';
import { toughReason } from '../../src/sim/items/foodRules';
import monsterCodex from '../../src/ui/codex/renderers/monster';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['############', '#@.........#', '#..........#', '#..........#', '############'];
const DEEPEST = DUNGEON_UNDERFOLD.danger.start + (DUNGEON_UNDERFOLD.depth.max - 1) * DUNGEON_UNDERFOLD.danger.perFloor;

// A wide band and a huge weight: were it not left out, every pool below would be full of it.
const SENTINEL: MonsterDef = {
  ...MONSTER_GLOAM_RAT,
  id: 'monster.test_section_sentinel',
  name: 'Test sentinel',
  handPlaced: true,
  section: TEST_SECTION_ID,
  danger: { min: 1, peak: 1, max: 99 },
  weight: 1_000_000,
};

const bringOut = (id: string, scaled: boolean) =>
  defineEncounter({
    id,
    name: 'Alcove',
    description: 'A test alcove.',
    tags: [],
    feature: FEATURE_FOUNTAIN.id,
    verb: { base: 'search', present: 'searches', gerund: 'searching' },
    reach: 'on',
    uses: 1,
    outcome: { kind: 'spawn', monster: SENTINEL.id, ...(scaled ? { scaled: true } : {}) },
    ai: { desire: 0 },
  });

beforeAll(() => {
  registerTestSection();
  defineMonster(SENTINEL);
  bringOut('encounter.test_alcove', false);
  bringOut('encounter.test_alcove_scaled', true);
});

const monstersIn = (state: RunState, floor?: FloorId): Entity[] => Object.values(state.entities).filter((e) => e.monster !== undefined && (floor === undefined || e.floor === floor));

describe('scaling by a Danger gap', () => {
  it('leaves a monster at or below its own Danger alone, and never scales down', () => {
    const kept: MonsterOverlay = { threatMul: 2 };
    expect(ownDanger(SENTINEL)).toBe(1);
    expect(ownDanger({ ...SENTINEL, danger: { min: 2, max: 5 } })).toBe(3.5);
    for (const danger of [1, 1.4, 0]) {
      expect(scaledToDanger(SENTINEL, danger)).toBeUndefined();
      expect(scaledToDanger(SENTINEL, danger, kept)).toBe(kept);
    }
  });

  it('adds the per-point gains for a middling gap and for the Underfold’s deepest floor, with no title', () => {
    expect(scaledToDanger(SENTINEL, 9)).toEqual({ stats: { add: { hp: 32, damage: 7, accuracy: 3, armor: 2 } }, threatMul: 1.4 });
    expect(DEEPEST).toBe(28);
    expect(scaledToDanger(SENTINEL, DEEPEST)).toEqual({ stats: { add: { hp: 108, damage: 23, accuracy: 9, armor: 9 } }, threatMul: 2.35 });
  });

  it('stacks on a base overlay', () => {
    const under: MonsterOverlay = { name: 'Vell', stats: { add: { hp: 5 }, mul: { speed: 1.2 } }, threatMul: 2 };
    expect(scaledToDanger(SENTINEL, 9, under)).toEqual({ name: 'Vell', stats: { add: { hp: 37, damage: 7, accuracy: 3, armor: 2 }, mul: { speed: 1.2 } }, threatMul: 2.8 });
  });

  it('gives a monster the HP, stats and threat of the overlay', () => {
    const state = createRun({ party: [HERO], floorText: ROOM, depth: 1 }, 1);
    const overlay = scaledToDanger(SENTINEL, DEEPEST);
    const scaled = spawnMonster(state, SENTINEL.id, 'd1', { x: 8, y: 2 }, overlay) as ActorEntity;
    expect(scaled.actor.hp).toBe(SENTINEL.stats.hp + 108);
    expect(getStat(state, scaled, 'damage').value).toBe(SENTINEL.stats.damage + 23);
    expect(getStat(state, scaled, 'armor').value).toBe(SENTINEL.stats.armor + 9);
    expect(monsterThreat(scaled)).toBe(Math.max(1, Math.round(SENTINEL.threat * 2.35)));
    expect(monsterName(scaled)).toBe('Test sentinel');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps the Roused locals as they were: same numbers, title and field order', () => {
    const under: MonsterOverlay = { templates: ['template.venomous'], stats: { add: { hp: 5 } }, threatMul: 2 };
    expect(JSON.stringify(buildScaledLocalSurgeOverlay(2, 10, under))).toBe(
      JSON.stringify({ templates: ['template.venomous'], stats: { add: { hp: 37, damage: 7, accuracy: 3, armor: 2 } }, threatMul: 2.8, title: 'the Roused' }),
    );
    expect(JSON.stringify(buildScaledLocalSurgeOverlay(2, 10, undefined))).toBe(
      JSON.stringify({ title: 'the Roused', stats: { add: { hp: 32, damage: 7, accuracy: 3, armor: 2 } }, threatMul: 1.4 }),
    );
    // An explicit `title: undefined` still gets the title, in the place the key already had.
    expect(JSON.stringify(buildScaledLocalSurgeOverlay(2, 10, { title: undefined, threatMul: 2 }))).toBe(
      JSON.stringify({ title: 'the Roused', threatMul: 2.8, stats: { add: { hp: 32, damage: 7, accuracy: 3, armor: 2 } } }),
    );
    expect(buildScaledLocalSurgeOverlay(2, 10, { name: 'Vell' })).toEqual({ name: 'Vell', ...dangerGapOverlay(2, 10) });
    expect(buildScaledLocalSurgeOverlay(10, 10, under)).toBe(under);
    expect(buildScaledLocalSurgeOverlay(12, 10, undefined)).toBeUndefined();
  });
});

describe('the spawn outcome', () => {
  function use(encounter: string): { state: RunState; brought: ActorEntity } {
    const state = createRun({ party: [HERO], dungeonId: DUNGEON_UNDERFOLD.id, floorText: ROOM, depth: 1, placedEncounters: [{ encounter, depth: 1, pos: { x: 4, y: 1 } }] }, 7);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    moveEntity(state, hero.id, 'd1', { x: 4, y: 1 });
    performAction(state, hero, { id: 'interact' }, () => undefined);
    return { state, brought: monstersIn(state)[0] as ActorEntity };
  }

  it('brings out the def as it is without the flag', () => {
    const { brought } = use('encounter.test_alcove');
    expect(brought.monster?.overlay).toBeUndefined();
    expect(brought.actor.hp).toBe(SENTINEL.stats.hp);
  });

  it('scales what it brings out to the floor’s Danger with the flag', () => {
    const { state, brought } = use('encounter.test_alcove_scaled');
    expect(floorDanger(state, 1)).toBeGreaterThan(ownDanger(SENTINEL));
    expect(brought.monster?.overlay).toEqual(scaledToDanger(SENTINEL, floorDanger(state, 1)));
    expect(brought.actor.hp).toBeGreaterThan(SENTINEL.stats.hp);
    expect(checkInvariants(state)).toEqual([]);
    expect(() => step(state, [])).not.toThrow();
  });
});

describe('a section’s own monster', () => {
  it('is in no floor pool at any Danger, in any dungeon', () => {
    for (const dungeon of DUNGEONS.all()) {
      for (let danger = 1; danger <= 40; danger++) {
        expect(monstersForDanger(danger, dungeon.ecology).map((d) => d.id)).not.toContain(SENTINEL.id);
      }
    }
  });

  it('is never drawn by generation, a surge or a respawn', () => {
    const party = [HERO, { ...HERO, name: 'Bram' }];
    let drawn = 0;
    for (const dungeon of DUNGEONS.all()) {
      const state = createRun({ party, dungeonId: dungeon.id }, 3);
      for (let depth = 1; depth <= dungeon.depth.max; depth++) {
        const id = `d${depth}` as FloorId;
        if (state.dungeon.nodes[id] === undefined) continue;
        ensureFloor(state, id);
        const stairs = stairsOn(state, id, 'down')?.pos ?? stairsOn(state, id, 'up')?.pos;
        if (stairs === undefined) throw new Error(`no stairs on ${id}`);
        drawn += respawnFloor(state, id, stairs, 1, { min: 4, max: 4 });
        drawn += surgeFloor(state, id, stairs, 2, { min: 6, max: 6 });
        drawn += surgeFloor(state, id, stairs, 3, { min: 2, max: 2, depthShift: 3 });
      }
      expect(monstersIn(state).filter((m) => m.def === SENTINEL.id)).toEqual([]);
    }
    expect(drawn).toBeGreaterThan(100);
  });

  it('is not a named foe to the food rules', () => {
    const state = createRun({ party: [HERO], floorText: ROOM, depth: 1 }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const foe = spawnMonster(state, SENTINEL.id, 'd1', { x: 8, y: 2 });
    expect(toughReason(state, hero, foe)).toBeNull();
  });

  it('is still a named foe to the food rules when it is a unique', () => {
    const champion = defineMonster({ ...SENTINEL, id: 'monster.test_section_champion', name: 'Test champion', unique: true });
    const state = createRun({ party: [HERO], floorText: ROOM, depth: 1 }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    expect(toughReason(state, hero, spawnMonster(state, champion.id, 'd1', { x: 8, y: 2 }))).toBe('a named foe');
  });

  it('promises only a least number of Trophies, since it is scaled', () => {
    const drops = (def: MonsterDef) => monsterCodex.fields?.(def).find((f) => f.label === 'Drops')?.value;
    expect(drops(SENTINEL)).toMatch(/^At least \d+ Troph(y|ies) on kill; variant and elite kin drop carried floor loot\.$/);
    expect(drops(MONSTER_GLOAM_RAT)).toMatch(/^\d+ Troph(y|ies) on kill; .*\(danger /);
  });

  it('says in the Codex that it is found only in its section and grows with the floor', () => {
    const found = monsterCodex.fields?.(SENTINEL).find((f) => f.label === 'Found on');
    expect(found?.value).toBe(`Only in the ${BONUS_SECTIONS.get(TEST_SECTION_ID).name}; grows with the floor`);
    const usual = monsterCodex.fields?.(MONSTER_GLOAM_RAT).find((f) => f.label === 'Found on');
    expect(usual?.value).toMatch(/^Danger /);
  });

  it('must be hand-placed and not a rare spawn', () => {
    const problems = (def: MonsterDef) => MONSTER_KIND.schema.safeParse(def).error?.issues.map((i) => i.message) ?? [];
    expect(problems(SENTINEL)).toEqual([]);
    expect(problems({ ...SENTINEL, handPlaced: false })).toContain('a section’s own monster must be handPlaced and can’t be a rare spawn');
    expect(problems({ ...SENTINEL, unique: true, rare: { chance: 0.5, depth: { min: 1 } } })).toContain('a section’s own monster must be handPlaced and can’t be a rare spawn');
  });

  it('names a section that exists, checked as a reference', () => {
    const registries = [SECTION_BUILDERS];
    expect(MONSTER_KIND.refs?.(SENTINEL)).toContainEqual({ path: 'section', kind: 'bonus section', id: TEST_SECTION_ID });
    const messages = (): string => {
      try {
        validateContent(registries);
        return '';
      } catch (error) {
        return (error as Error).message;
      }
    };
    expect(messages()).not.toContain('section.nowhere');
    defineMonster({ ...SENTINEL, id: 'monster.test_section_stray', section: 'section.nowhere' });
    expect(messages()).toContain('section.nowhere');
  });
});
