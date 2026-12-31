/**
 * The Underfold skeleton (ETH-230): its content, per-stratum encounter overrides and Danger cap, the
 * area-scaled floor turn cap, the milestone unlock and the harness `--dungeon` option.
 */
import { describe, expect, it } from 'vitest';
import {
  defineDungeon,
  defineFloorType,
  defineStratum,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  DUNGEONS,
  FLOOR_HALLS,
  FLOOR_TYPES,
  MONSTERS,
  reachableFloorTypes,
  STRATA,
  STRATUM_KIND,
  validateContent,
} from '../../src/content';
import { UNDERFOLD_PLACEHOLDER_SIZES, underfoldPlaceholderFloorId } from '../../src/content/floors';
import { floorIdAt, CONDITION_TARGET, createRun, emptyRunResult, floorDanger, GEN_STEPS, monstersForDanger, RULE_ACTIONS, STAT_REFS, TRIGGERS, SECTION_BUILDERS } from '../../src/sim';
import { floorEcology, floorEncounters, floorTypeOf } from '../../src/sim/floors/dungeon';
import { FLOOR_TURN_CAP, floorTurnCap } from '../../src/sim/floors/rules';
import { applyRunResult, availableDungeons, chosenDungeon, isAvailable, isMilestoneOpen, newProfile } from '../../src/meta';
import { DEFAULT_TURN_CAP } from '../../tools/headless';
import { defaultCapFor, parseSimArgs } from '../../tools/headless/args';
import { makeReport, simArgv } from '../../tools/compare';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const UNDERFOLD = DUNGEON_UNDERFOLD.id;

describe('the Underfold content', () => {
  it('validates, with seven strata whose lengths sum to its depth range', () => {
    expect(() => validateContent([GEN_STEPS, SECTION_BUILDERS, STAT_REFS, CONDITION_TARGET, RULE_ACTIONS, TRIGGERS])).not.toThrow();
    expect(DUNGEON_UNDERFOLD.depth).toEqual({ min: 21, max: 25 });
    expect(DUNGEON_UNDERFOLD.strata).toHaveLength(7);
    for (const ref of DUNGEON_UNDERFOLD.strata ?? []) expect(STRATA.has(ref.stratum)).toBe(true);
  });

  it('rolls the same depth and strata for a seed (Rematch) within its range', () => {
    const a = createRun({ party: [HERO], dungeonId: UNDERFOLD, monsters: false }, 11);
    const b = createRun({ party: [HERO], dungeonId: UNDERFOLD, monsters: false }, 11);
    expect(a.dungeon.strata).toEqual(b.dungeon.strata);
    // A branch floor (ETH-416) shares its depth with the floor beside it.
    const depth = Math.max(...Object.values(a.dungeon.nodes).map((n) => n.depth));
    expect(depth).toBeGreaterThanOrEqual(21);
    expect(depth).toBeLessThanOrEqual(25);
    expect(a.dungeon.strata[0]?.stratum).toBe('stratum.mycelial_warren');
    expect(a.dungeon.strata.at(-1)?.stratum).toBe('stratum.hollow_court');
  });

  it('leaves every floor Danger of every roll with monsters to draw', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const state = createRun({ party: [HERO], dungeonId: UNDERFOLD, monsters: false }, seed);
      const depth = Object.keys(state.dungeon.nodes).length;
      for (let d = 1; d <= depth; d++) {
        expect(monstersForDanger(floorDanger(state, d), floorEcology(state, floorIdAt(d))).length, `seed ${seed} floor ${d}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('per-stratum encounters and the Danger cap', () => {
  const state = createRun({ party: [HERO], dungeonId: UNDERFOLD, monsters: false }, 3);
  const depthOf = (stratum: string): number => state.dungeon.strata.find((s) => s.stratum === stratum)?.from as number;

  it('inherits the dungeon profile where a stratum sets nothing, and merges field by field where it does', () => {
    const own = DUNGEON_UNDERFOLD.encounters;
    const warren = floorEncounters(state, floorIdAt(depthOf('stratum.mycelial_warren')));
    expect(warren?.budgetMul).toBe(1.5);
    expect(warren?.patrolMul).toBe(own?.patrolMul);
    expect(warren?.surge).toEqual(own?.surge);
    const court = floorEncounters(state, floorIdAt(depthOf('stratum.hollow_court')));
    expect(court?.budgetMul).toBe(2.05);
    expect(court?.sleepChance).toBe(0.12);
    // A field the stratum leaves out keeps the dungeon's.
    expect(court?.patrolMul).toBe(own?.patrolMul);
    expect(court?.surge).toEqual(own?.surge);
  });

  it('lets a stratum set sleepChance to 0', () => {
    const stratum = defineStratum({ ...STRATA.get('stratum.mycelial_warren'), id: 'stratum.test_wakeful', encounters: { sleepChance: 0 } });
    const dungeon = defineDungeon({
      ...DUNGEON_OLD_DELVE,
      id: 'dungeon.test_wakeful',
      depth: { min: 3, max: 3 },
      strata: [{ stratum: stratum.id, length: { min: 3, max: 3 } }],
      encounters: { ...DUNGEON_OLD_DELVE.encounters, sleepChance: 0.5 },
    });
    const run = createRun({ party: [HERO], dungeonId: dungeon.id, monsters: false }, 2);
    expect(floorEncounters(run, floorIdAt(1))?.sleepChance).toBe(0);
    expect(floorEncounters(run, floorIdAt(1))?.budgetMul).toBe(DUNGEON_OLD_DELVE.encounters?.budgetMul);
  });

  it('caps the Danger monsters are drawn at only where a stratum sets one (no live stratum does)', () => {
    expect(floorEcology(state, floorIdAt(depthOf('stratum.petrified_grove')))?.dangerCap).toBeUndefined();
    // ETH-251 and ETH-315 took the placeholder cap off strata 5 to 7: the Deepkin fill their deep Danger.
    expect(floorEcology(state, floorIdAt(depthOf('stratum.black_fathoms')))?.dangerCap).toBeUndefined();
    expect(floorEcology(state, floorIdAt(depthOf('stratum.hollow_court')))?.dangerCap).toBeUndefined();
    expect(floorEcology(state, floorIdAt(depthOf('stratum.salt_catacombs')))?.dangerCap).toBeUndefined();
    // The mechanism itself: a capped ecology draws as if the floor were no deeper.
    const capped = monstersForDanger(25, { dangerCap: 12 });
    expect(capped.length).toBeGreaterThan(monstersForDanger(25).length);
    for (const def of capped) expect(def.danger.min).toBeLessThanOrEqual(12);
  });

  it('leaves the Old Delve with its own ecology and encounters objects', () => {
    const delve = createRun({ party: [HERO], monsters: false }, 3);
    for (let d = 1; d <= Object.keys(delve.dungeon.nodes).length; d++) {
      expect(floorEncounters(delve, floorIdAt(d))).toBe(DUNGEON_OLD_DELVE.encounters);
      expect(floorEcology(delve, floorIdAt(d))?.dangerCap).toBeUndefined();
    }
  });

  it('rejects a bad stratum encounter range', () => {
    const { id, name, description, hint, tags } = STRATA.get('stratum.mycelial_warren');
    const base = { id, name, description, hint, tags };
    const ramp = (base_: number, max: number) => ({ templateRamp: { minDanger: 1, base: base_, perDanger: 0, max } });
    expect(STRATUM_KIND.schema.safeParse({ ...base, encounters: ramp(0.1, 0.5) }).success).toBe(true);
    expect(STRATUM_KIND.schema.safeParse({ ...base, encounters: ramp(0.9, 0.1) }).success).toBe(false);
    expect(STRATUM_KIND.schema.safeParse({ ...base, encounters: { budgetMul: -1 } }).success).toBe(false);
    expect(STRATUM_KIND.schema.safeParse({ ...base, dangerCap: 0 }).success).toBe(false);
  });
});

describe('the area-scaled floor turn cap', () => {
  const sized = (w: number, h: number) => {
    const id = `floor.test_cap_${w}x${h}`;
    return FLOOR_TYPES.has(id) ? FLOOR_TYPES.get(id) : defineFloorType({ ...FLOOR_HALLS, id, name: `Cap ${w}x${h}`, size: { w, h } });
  };
  const stateOn = (floorType: string, extra: { floorTurnCap?: number } = {}) => {
    const id = `dungeon.test_cap_${floorType}`;
    const dungeon = DUNGEONS.has(id)
      ? DUNGEONS.get(id)
      : defineDungeon({ ...DUNGEON_OLD_DELVE, id, depth: { min: 2, max: 2 }, floorType, strata: undefined } as never);
    return createRun({ party: [HERO], dungeonId: dungeon.id, monsters: false, ...extra }, 4);
  };

  it('is 1,000 for the Old Delve and scales with area, rounded to 100', () => {
    expect(floorTurnCap(createRun({ party: [HERO], monsters: false }, 4), 'd1')).toBe(FLOOR_TURN_CAP);
    expect(floorTurnCap(stateOn(sized(112, 56).id), 'd1')).toBe(3100);
    expect(floorTurnCap(stateOn(sized(96, 48).id), 'd1')).toBe(2300);
  });

  it('never goes below the base cap for a small floor', () => {
    expect(floorTurnCap(stateOn(sized(40, 24).id), 'd1')).toBe(FLOOR_TURN_CAP);
  });

  it('lets an explicit config cap win and a missing floor use the base cap', () => {
    expect(floorTurnCap(stateOn(sized(112, 56).id, { floorTurnCap: 150 }), 'd1')).toBe(150);
    expect(floorTurnCap(stateOn(sized(112, 56).id))).toBe(FLOOR_TURN_CAP);
  });

  it('scales the Underfold’s real layouts and keeps retired placeholder halls out of reach (ETH-339)', () => {
    const state = createRun({ party: [HERO], dungeonId: UNDERFOLD, monsters: false }, 6);
    const depth = Math.max(...Object.values(state.dungeon.nodes).map((n) => n.depth));
    const caps = Array.from({ length: depth }, (_, i) => floorTurnCap(state, `d${i + 1}`));
    expect(caps[0]).toBe(1300);
    expect(caps.at(-1)).toBe(3100);
    expect(caps).toEqual([...caps].sort((a, b) => a - b));
    expect(floorTypeOf(state, 'd1')).toBe('floor.caves');
    expect(FLOOR_TYPES.get('floor.caves').size).toEqual({ w: 72, h: 36 });
    expect(floorTypeOf(state, `d${depth}`)).toBe('floor.fortress_vast');
    expect(FLOOR_TYPES.get('floor.fortress_vast').size).toEqual({ w: 112, h: 56 });

    const reachable = reachableFloorTypes([DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD]);
    for (let i = 1; i <= depth; i++) {
      expect(reachable.has(floorTypeOf(state, `d${i}`) as string), `floor d${i}`).toBe(true);
    }
    const retired = UNDERFOLD_PLACEHOLDER_SIZES.map(underfoldPlaceholderFloorId);
    for (const id of retired) {
      expect(FLOOR_TYPES.has(id), `${id} stays registered for old saves and --floor-type`).toBe(true);
      expect(reachable.has(id), `${id} is unreachable`).toBe(false);
    }
    // Every floor type shipped in the live dungeons is reachable (guard against new orphaned player-facing layouts).
    expect([...reachable].sort()).toEqual([
      'floor.caves',
      'floor.caves_vast',
      'floor.flooded',
      'floor.flooded_vast',
      'floor.fortress',
      'floor.fortress_vast',
      'floor.halls',
      'floor.halls_wide',
    ]);
    // Every non-test floor type registered in FLOOR_TYPES is either reachable or one of the six retired layouts.
    const unexpected = FLOOR_TYPES.all()
      .map((f) => f.id)
      .filter((id) => !id.startsWith('floor.test_') && !reachable.has(id) && !retired.includes(id));
    expect(unexpected).toEqual([]);
  });
});

describe('the Underfold unlock', () => {
  it('stays closed and out of the picker until a victory, then opens', () => {
    let profile = newProfile();
    expect(isMilestoneOpen(profile, UNDERFOLD)).toBe(false);
    expect(isAvailable(profile, UNDERFOLD)).toBe(false);
    expect(availableDungeons(profile).map((d) => d.id)).toContain('dungeon.old_delve');
    expect(availableDungeons(profile).map((d) => d.id)).not.toContain(UNDERFOLD);
    expect(chosenDungeon(profile, { dungeonId: UNDERFOLD }).id).toBe('dungeon.old_delve');
    profile = applyRunResult(profile, { ...emptyRunResult('retreat'), deepestDepth: 4 });
    expect(isAvailable(profile, UNDERFOLD)).toBe(false);
    profile = applyRunResult(profile, emptyRunResult('victory'));
    expect(isAvailable(profile, UNDERFOLD)).toBe(true);
    expect(availableDungeons(profile).map((d) => d.id)).toContain(UNDERFOLD);
    expect(chosenDungeon(profile, { dungeonId: UNDERFOLD }).id).toBe(UNDERFOLD);
  });

  it('is a dungeon with an unlock the registry knows', () => {
    expect(DUNGEONS.get(UNDERFOLD).unlock).toEqual({ kind: 'winRuns', count: 1 });
    expect(MONSTERS.all().length).toBeGreaterThan(0);
  });
});

describe('the --dungeon harness option', () => {
  it('parses a short or full id, rejects an unknown one, and scales the default cap', () => {
    expect(parseSimArgs(['--dungeon', 'underfold']).dungeon).toBe(UNDERFOLD);
    expect(parseSimArgs(['--dungeon', UNDERFOLD]).dungeon).toBe(UNDERFOLD);
    expect(parseSimArgs([]).dungeon).toBeNull();
    expect(() => parseSimArgs(['--dungeon', 'nowhere'])).toThrow(/not a dungeon/);
    expect(parseSimArgs([]).cap).toBe(DEFAULT_TURN_CAP);
    expect(parseSimArgs(['--dungeon', 'old_delve']).cap).toBe(DEFAULT_TURN_CAP);
    expect(parseSimArgs(['--dungeon', 'underfold']).cap).toBe(defaultCapFor(UNDERFOLD));
    expect(defaultCapFor(UNDERFOLD)).toBe(25000);
    expect(defaultCapFor('dungeon.old_delve')).toBe(DEFAULT_TURN_CAP);
    expect(parseSimArgs(['--dungeon', 'underfold', '--cap', '900']).cap).toBe(900);
  });

  it('is part of a report and its argv, so a comparison across dungeons is refused', () => {
    const args = parseSimArgs(['--dungeon', 'underfold']);
    expect(makeReport(args, []).args.dungeon).toBe(UNDERFOLD);
    expect(simArgv(makeReport(args, []).args)).toContain('--dungeon');
    expect(makeReport(parseSimArgs([]), []).args.dungeon).toBeUndefined();
  });
});
