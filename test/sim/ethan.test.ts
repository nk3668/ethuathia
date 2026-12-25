/**
 * Ethan (ETH-109): an extremely rare, very weak unique that always drops Ethan's Apology. Fixed seeds;
 * whether a run has him is one pure roll, so the hit rate is scanned over many seeds.
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  createRun,
  ensureFloor,
  getEntity,
  getFloor,
  rollArtifact,
  runArtifact,
  spawnMonster,
  step,
} from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { ARTIFACT_KIND, ARTIFACTS, MONSTER_KIND, MONSTERS, rareTierNote } from '../../src/content';
import { rareUniqueRun } from '../../src/sim/combat/rareUnique';
import { makeArtifact } from '../../src/sim/items/artifact';
import { CHRONICLE_TRACKER } from '../../src/sim/run/chronicle';
import type { Chronicle } from '../../src/sim';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { Rng } from '../../src/core';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ETHAN = MONSTERS.get('monster.ethan');
const APOLOGY = ARTIFACTS.get('artifact.ethans_apology');

const ethans = (state: RunState) => Object.values(state.entities).filter((e) => e.def === ETHAN.id);
const bottomOf = (state: RunState) => Object.keys(state.dungeon.nodes).length;

function buildAll(state: RunState): void {
  for (let d = 1; d <= bottomOf(state); d++) ensureFloor(state, `d${d}`);
}

/** The first seed whose run holds Ethan, found by creating runs (the roll needs the dungeon's depth). */
function hitSeed(from = 1): number {
  for (let seed = from; seed < from + 3000; seed++) {
    const state = createRun({ party: [HERO], forks: {} }, seed);
    if (rareUniqueRun(seed, ETHAN, bottomOf(state)) !== null) return seed;
  }
  throw new Error('no seed hit');
}

describe('Ethan the def', () => {
  it('is a very weak unique with the 1 / 2 / 3 Codex tiers and a 2% rare roll', () => {
    expect(ETHAN.name).toBe('Ethan');
    expect(ETHAN.unique).toBe(true);
    expect(ETHAN.handPlaced).toBe(true);
    expect(ETHAN.stats).toMatchObject({ hp: 2, damage: 0 });
    expect(ETHAN.rare).toMatchObject({ chance: 0.02, depth: { min: 2 }, drop: 'artifact.ethans_apology' });
    expect(ETHAN.codexTiers).toEqual({ basics: 1, stats: 2, lore: 3 });
    expect(rareTierNote(ETHAN)?.text).toBe('Rare: reveals faster');
    expect(ETHAN.rules).toBeUndefined();
  });

  it('checks the schema: a rare spawn must be a unique, and its drop must be a weight-0 artifact', () => {
    expect(MONSTER_KIND.schema.safeParse(ETHAN).success).toBe(true);
    expect(MONSTER_KIND.schema.safeParse({ ...ETHAN, unique: undefined }).success).toBe(false);
    expect(MONSTER_KIND.schema.safeParse({ ...ETHAN, rare: { ...ETHAN.rare, chance: 0 } }).success).toBe(false);
    expect(MONSTER_KIND.check?.([ETHAN])).toEqual([]);
    expect(MONSTER_KIND.check?.([{ ...ETHAN, rare: { ...(ETHAN.rare as object), drop: 'artifact.emberbrand' } } as typeof ETHAN]).join()).toMatch(/weight 0/);
  });

  it('has an artifact that is top tier, boss-only and valid', () => {
    expect(APOLOGY.weight).toBe(0);
    expect(APOLOGY.base).toBe('item.longsword');
    expect(ARTIFACT_KIND.check?.([APOLOGY])).toEqual([]);
    // Top tier among the shared artifacts; the dungeon exclusives (ETH-294) have their own scale.
    const others = ARTIFACTS.all().filter((a) => a.id !== APOLOGY.id && a.dungeon === undefined);
    expect(APOLOGY.value).toBeGreaterThan(Math.max(...others.map((a) => a.value)));
    expect(APOLOGY.enchant).toBeGreaterThan(Math.max(...others.map((a) => a.enchant ?? 0)));
    expect(APOLOGY.description).toMatch(/never really wanted to fight/);
  });
});

describe('the rare roll', () => {
  it('is pure and hits about 2% of runs, always on a floor from 2 to the bottom', () => {
    let hits = 0;
    const N = 5000;
    for (let seed = 1; seed <= N; seed++) {
      const a = rareUniqueRun(seed, ETHAN, 10);
      expect(rareUniqueRun(seed, ETHAN, 10)).toBe(a);
      if (a !== null) {
        hits++;
        expect(a).toBeGreaterThanOrEqual(2);
        expect(a).toBeLessThanOrEqual(10);
      }
    }
    expect(hits / N).toBeGreaterThan(0.01);
    expect(hits / N).toBeLessThan(0.035);
  });

  it('no cache, drop roll or run artifact ever yields Ethan’s Apology', () => {
    for (let seed = 1; seed <= 400; seed++) {
      expect(runArtifact(seed)?.def.id).not.toBe(APOLOGY.id);
      for (let depth = 1; depth <= 12; depth++) expect(rollArtifact(seed, Rng.seeded(seed, `drop/${depth}`), depth, [])?.id).not.toBe(APOLOGY.id);
    }
  });
});

describe('placement', () => {
  it('puts exactly one Ethan, carrying the artifact, on the rolled floor, in any build order', () => {
    const seed = hitSeed();
    const state = createRun({ party: [HERO], forks: {} }, seed);
    const depth = rareUniqueRun(seed, ETHAN, bottomOf(state)) as number;
    buildAll(state);
    const found = ethans(state);
    expect(found).toHaveLength(1);
    expect(found[0]?.floor).toBe(`d${depth}`);
    expect(found[0]?.monster?.overlay?.carries?.[0]).toMatchObject({ def: 'item.longsword', artifact: 'artifact.ethans_apology', identified: false });
    expect(checkInvariants(state)).toEqual([]);
    const reversed = createRun({ party: [HERO], forks: {} }, seed);
    for (let d = bottomOf(reversed); d >= 1; d--) ensureFloor(reversed, `d${d}`);
    expect(ethans(reversed).map((e) => `${e.floor}:${e.pos.x},${e.pos.y}`)).toEqual(found.map((e) => `${e.floor}:${e.pos.x},${e.pos.y}`));
  });

  it('puts none on a run that misses, or without monsters', () => {
    let misses = 0;
    for (let seed = 1; seed <= 40 && misses < 5; seed++) {
      const state = createRun({ party: [HERO], forks: {} }, seed);
      if (rareUniqueRun(seed, ETHAN, bottomOf(state)) !== null) continue;
      misses++;
      buildAll(state);
      expect(ethans(state)).toHaveLength(0);
    }
    const seed = hitSeed();
    const quiet = createRun({ party: [HERO], forks: {}, monsters: false }, seed);
    buildAll(quiet);
    expect(ethans(quiet)).toHaveLength(0);
  });
});

describe('the fight and the drop', () => {
  function arena() {
    const state = createRun({ party: [HERO], floorText: ['#########', '#@......#', '#.......#', '#########'], depth: 1 }, 1);
    const hero = getEntity(state, state.party[0] as number) as ActorEntity;
    const ethan = spawnMonster(state, ETHAN.id, 'd1', { x: 3, y: 1 }, { carries: [makeArtifact(APOLOGY)] }) as ActorEntity;
    return { state, hero, ethan };
  }

  it('walks at the hero, hurts no one, dies at once, still apologizing, and drops the artifact unidentified', () => {
    const { state, hero } = arena();
    const hp = hero.actor.hp;
    const events: SimEvent[] = [];
    for (let i = 0; i < 20 && ethans(state).length > 0; i++) events.push(...step(state, []));
    expect(ethans(state)).toHaveLength(0);
    expect(hero.actor.hp).toBe(hp);
    const died = events.find((e) => e.type === 'died' && e.def === ETHAN.id);
    expect(died).toBeDefined();
    if (died?.type !== 'died') return;
    const line = describeEvent(died, (id) => String(id)).text;
    expect(line).toMatch(/^Ethan dies, still apologizing, dropping /);
    expect(line).not.toMatch(/Apology|Ethan’s/);
    expect(died.drops?.[0]).toMatchObject({ item: 'item.longsword' });
    expect(JSON.stringify(died)).not.toMatch(/Apology/);
    const lying = Object.values(state.entities).find((e) => e.item?.def === 'item.longsword');
    expect(lying?.item?.artifact).toBe('artifact.ethans_apology');
    expect(lying?.item?.identified).toBe(false);
  });

  it('is announced on first sight, recorded in the chronicle and met once', () => {
    const { state } = arena();
    const lines: string[] = [];
    for (let i = 0; i < 3; i++) {
      for (const event of step(state, [])) if (event.type === 'monsterSighted') lines.push(describeEvent(event, (id) => String(id)).text);
    }
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/spots Ethan, who looks as though he would rather not fight\./);
    const chronicle = state.domains.run.trackers[CHRONICLE_TRACKER.id] as Chronicle;
    expect(chronicle.entries.filter((e) => e.kind === 'rareMet')).toHaveLength(1);
    expect(getFloor(state, 'd1').entities.length).toBeGreaterThan(0);
  });
});
