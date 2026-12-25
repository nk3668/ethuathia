/**
 * Dungeon strata (ETH-229): the content shape and its validation, the seeded hidden split of the
 * rolled depth, floor-to-stratum mapping, the mini-boss placement hook, the entry log line and
 * Codex discovery, per-stratum ecology, the 50 -> 51 migration and the reachability check.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { withForks, defineDungeon, DUNGEON_KIND, DUNGEON_OLD_DELVE, MONSTERS, STRATA, STRATUM_KIND, STRATUM_UPPER_WORKINGS, stratumPossibleSpans } from '../../src/content';
import type { DungeonDef, MonsterDef, StratumDef } from '../../src/content';
import {
  floorIdAt,
  checkInvariants,
  configDepthRange,
  createRun,
  deserialize,
  discoveriesOf,
  ensureFloor,
  floorDanger,
  floorEcology,
  planFloor,
  resolveRunDepth,
  serialize,
  snapshot,
  step,
  STATE_VERSION,
  stratumAt,
  rollStrata,
} from '../../src/sim';
import type { RunConfig, SimEvent, StratumBossCtx } from '../../src/sim';
import { STRATUM_BOSS_HOOKS } from '../../src/sim/registries';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { reachabilityProblems } from '../../tools/content-reachability';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
/** Forks off: these are about one band after another (forks are `routeForks.test.ts`). */
const CONFIG: RunConfig = { party: [HERO], forks: {} };

describe('strata content', () => {
  const valid = { ...DUNGEON_OLD_DELVE };
  const parses = (def: unknown) => DUNGEON_KIND.schema.safeParse(def).success;

  it('registers the Old Delve as three bands of 3-4 floors totalling its depth', () => {
    expect(DUNGEON_OLD_DELVE.strata).toHaveLength(3);
    expect(DUNGEON_OLD_DELVE.depth).toEqual({ min: 9, max: 12 });
    expect(parses(valid)).toBe(true);
    for (const r of DUNGEON_OLD_DELVE.strata ?? []) expect(STRATA.has(r.stratum)).toBe(true);
    expect(STRATUM_KIND.schema.safeParse(STRATUM_UPPER_WORKINGS).success).toBe(true);
  });

  it('rejects a depth that is not the sum of the strata, a repeated stratum, bad lengths and bad refs', () => {
    expect(parses({ ...valid, depth: { min: 6, max: 10 } })).toBe(false);
    const [a, b] = DUNGEON_OLD_DELVE.strata ?? [];
    expect(parses({ ...valid, strata: [a, a, b], depth: { min: 9, max: 12 } })).toBe(false);
    expect(parses({ ...valid, strata: [{ stratum: 'stratum.x', length: { min: 4, max: 3 } }], depth: { min: 4, max: 3 } })).toBe(false);
    expect(parses({ ...valid, strata: [{ stratum: 'stratum.x', length: { min: 0, max: 3 } }], depth: { min: 0, max: 3 } })).toBe(false);
    expect(parses({ ...valid, strata: [] })).toBe(false);
    const refs = DUNGEON_KIND.refs?.({ ...DUNGEON_OLD_DELVE, strata: [{ stratum: 'stratum.nope', length: { min: 9, max: 12 } }] }) ?? [];
    expect(refs).toContainEqual(expect.objectContaining({ kind: 'stratum', id: 'stratum.nope' }));
  });

  it('checks a stratum def: unknown refs are reported, strict shape', () => {
    expect(STRATUM_KIND.schema.safeParse({ ...STRATUM_UPPER_WORKINGS, extra: 1 }).success).toBe(false);
    const refs = STRATUM_KIND.refs?.({ ...STRATUM_UPPER_WORKINGS, floorType: 'floor.x', miniBoss: { monster: 'monster.y', guards: [{ monster: 'monster.z', count: { min: 1, max: 2 } }] } }) ?? [];
    expect(refs.map((r) => r.kind)).toEqual(['floor type', 'monster', 'monster']);
  });
});

describe('rolling and mapping strata', () => {
  it('splits the rolled depth the same way for the same seed, always inside 3-4 per band', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const a = createRun({ ...CONFIG, monsters: false }, seed);
      const b = createRun({ ...CONFIG, monsters: false }, seed);
      expect(a.dungeon.strata).toEqual(b.dungeon.strata);
      const depth = Object.keys(a.dungeon.nodes).length;
      expect(depth).toBe(resolveRunDepth(CONFIG, seed));
      expect(depth).toBeGreaterThanOrEqual(9);
      expect(depth).toBeLessThanOrEqual(12);
      expect(a.dungeon.strata).toHaveLength(3);
      let from = 1;
      for (const s of a.dungeon.strata) {
        expect(s.from).toBe(from);
        expect(s.to - s.from + 1).toBeGreaterThanOrEqual(3);
        expect(s.to - s.from + 1).toBeLessThanOrEqual(4);
        from = s.to + 1;
      }
      expect(from - 1).toBe(depth);
      seen.add(a.dungeon.strata.map((s) => s.to - s.from + 1).join('/'));
    }
    // Both a 3 and a 4 come up, in different bands.
    expect(seen.size).toBeGreaterThan(4);
  });

  it('maps every floor to exactly one stratum and keeps the Danger curve whole-dungeon', () => {
    const state = createRun({ ...CONFIG, monsters: false }, 7);
    const depth = Object.keys(state.dungeon.nodes).length;
    for (let d = 1; d <= depth; d++) {
      const hits = state.dungeon.strata.filter((s) => d >= s.from && d <= s.to);
      expect(hits).toHaveLength(1);
      expect(stratumAt(state, d)).toBe(hits[0]);
    }
    expect(stratumAt(state, depth + 1)).toBeUndefined();
    for (let d = 1; d <= depth; d++) expect(floorDanger(state, d)).toBe(d);
  });

  it('never throws for a depth override outside the strata range and still sums to the depth', () => {
    for (const depth of [1, 2, 5, 9, 12, 20]) {
      const spans = rollStrata(DUNGEON_OLD_DELVE, depth, 3);
      expect(spans.at(-1)?.to).toBe(depth);
      expect(spans[0]?.from).toBe(1);
      const state = createRun({ ...CONFIG, depth, monsters: false }, 3);
      expect(state.dungeon.strata.at(-1)?.to).toBe(depth);
    }
  });

  it('gives no strata to a dungeon without them', () => {
    const plain: DungeonDef = { ...DUNGEON_OLD_DELVE };
    delete (plain as { strata?: unknown }).strata;
    expect(rollStrata(plain, 8, 1)).toEqual([]);
    expect(stratumPossibleSpans(plain)).toEqual([]);
  });

  it('reports each stratum possible floors across every roll', () => {
    expect(stratumPossibleSpans(withForks(DUNGEON_OLD_DELVE, {})).map((s) => [s.from, s.to])).toEqual([
      [1, 4],
      [4, 8],
      [7, 12],
    ]);
  });
});

describe('what the player and AI learn', () => {
  it('shows only the strata of floors already reached, never a length or a later band', () => {
    const state = createRun({ ...CONFIG, monsters: false }, 11);
    const snap = snapshot(state).domains.floors;
    expect(Object.keys(snap.strata)).toEqual(['1']);
    expect(snap.strata[1]?.name).toBe('The Weeping Outworks');
    expect(snap.depth).toBeNull();
    expect(JSON.stringify(snap)).not.toContain('lower_workings');
    expect(JSON.stringify(snap)).not.toContain('"from"');
  });

  it('logs the stratum once on entering it and discovers it for the Codex', () => {
    const state = createRun({ ...CONFIG, monsters: false }, 11);
    const first = step(state, []);
    const entered = first.filter((e): e is Extract<SimEvent, { type: 'stratumEntered' }> => e.type === 'stratumEntered');
    expect(entered).toHaveLength(1);
    expect(describeEvent(entered[0] as SimEvent, () => 'x').text).toBe('The party enters The Weeping Outworks.');
    expect(discoveriesOf(entered[0] as SimEvent)).toEqual([{ id: 'stratum.upper_workings', mark: 'seen' }]);
    // A later step does not repeat it.
    expect(step(state, []).some((e) => e.type === 'stratumEntered')).toBe(false);
  });
});

describe('the mini-boss hook', () => {
  const saved = [...STRATUM_BOSS_HOOKS];
  afterEach(() => {
    STRATUM_BOSS_HOOKS.splice(0, STRATUM_BOSS_HOOKS.length, ...saved);
  });

  it('holds only the combat domain mini-boss hook by default (ETH-041)', () => {
    expect(STRATUM_BOSS_HOOKS.map((h) => h.id)).toEqual(['bestiary.mini_boss']);
  });

  it('fires once on the last floor of each stratum, with the stairs down and a seeded rng, in any build order', () => {
    const calls: { depth: number; stairs: boolean; roll: number; last: boolean }[] = [];
    STRATUM_BOSS_HOOKS.push({
      id: 'test.boss',
      apply: (ctx: StratumBossCtx) => {
        calls.push({ depth: ctx.depth, stairs: ctx.stairsDown !== undefined, roll: ctx.rng.int(1, 1_000_000), last: ctx.span.to === ctx.depth });
      },
    });
    const state = createRun(CONFIG, 5);
    const depth = Object.keys(state.dungeon.nodes).length;
    const ends = state.dungeon.strata.map((s) => s.to);
    calls.length = 0;
    for (let d = depth; d >= 1; d--) planFloor(state, `d${d}`);
    expect(calls.map((c) => c.depth).sort((a, b) => a - b)).toEqual(ends);
    expect(calls.every((c) => c.last)).toBe(true);
    // Every last floor above the bottom has stairs down; the bottom has none.
    for (const c of calls) expect(c.stairs).toBe(c.depth !== depth);
    const again = calls.map((c) => c.roll);
    calls.length = 0;
    for (let d = 1; d <= depth; d++) planFloor(state, `d${d}`);
    expect(calls.map((c) => c.roll).sort()).toEqual([...again].sort());
  });

  it('gives each hook its own draw on the same floor', () => {
    const rolls: Record<string, number> = {};
    for (const id of ['test.a', 'test.b']) STRATUM_BOSS_HOOKS.push({ id, apply: (ctx: StratumBossCtx) => void (rolls[id] = ctx.rng.int(1, 1_000_000_000)) });
    const state = createRun(CONFIG, 5);
    planFloor(state, `d${state.dungeon.strata[0]?.to ?? 1}`);
    expect(Object.keys(rolls)).toHaveLength(2);
    expect(rolls['test.a']).not.toBe(rolls['test.b']);
  });

  it('does not fire when the run has no monsters', () => {
    let fired = 0;
    STRATUM_BOSS_HOOKS.push({ id: 'test.boss', apply: () => void fired++ });
    const state = createRun({ ...CONFIG, monsters: false }, 5);
    for (let d = 1; d <= Object.keys(state.dungeon.nodes).length; d++) planFloor(state, `d${d}`);
    expect(fired).toBe(0);
    const live = createRun(CONFIG, 5);
    planFloor(live, `d${live.dungeon.strata[0]?.to ?? 1}`);
    expect(fired).toBe(1);
  });

  it('does not fire on a hand-built floor', () => {
    let fired = 0;
    STRATUM_BOSS_HOOKS.push({ id: 'test.boss', apply: () => void fired++ });
    // Monsters stay on (the default), so only the hand-built guard keeps the hook quiet.
    createRun({ ...CONFIG, depth: 1, floorText: ['#####', '#@.>#', '#####'] }, 5);
    expect(fired).toBe(0);
  });
});

describe('ecology per stratum', () => {
  it('uses the stratum ecology, replacing the dungeon one, and falls back to the dungeon one', () => {
    const state = createRun({ ...CONFIG, monsters: false }, 2);
    const first = state.dungeon.strata[0];
    expect(floorEcology(state, floorIdAt(first?.from ?? 1))).toEqual(STRATUM_UPPER_WORKINGS.ecology);
    state.dungeon.strata = [];
    expect(floorEcology(state, floorIdAt(1))).toBeUndefined();
  });

  it('spawns floors in every stratum, and the return-trip pool is never empty', () => {
    const state = createRun(CONFIG, 4);
    const depth = Object.keys(state.dungeon.nodes).length;
    for (let d = 1; d <= depth; d++) {
      const floor = ensureFloor(state, `d${d}`);
      expect(floor.depth).toBe(d);
      const hostile = Object.values(state.entities).filter((e) => e.floor === `d${d}` && e.monster !== undefined);
      expect(hostile.length, `floor ${d} has monsters`).toBeGreaterThan(0);
    }
  });
});

describe('saves', () => {
  it('migrates a version 50 state to one with no strata, still deserializable', () => {
    const state = createRun({ ...CONFIG, monsters: false }, 9);
    const raw = JSON.parse(serialize(state)) as { version: number; dungeon: { strata?: unknown } };
    raw.version = 50;
    delete raw.dungeon.strata;
    const old = deserialize(JSON.stringify(raw));
    expect(old.version).toBe(STATE_VERSION);
    expect(old.dungeon.strata).toEqual([]);
    expect(stratumAt(old, 1)).toBeUndefined();
  });

  it('shows a migrated run the old depth range and keeps its depth valid, while a strataless dungeon still checks its range', () => {
    const state = createRun({ ...CONFIG, depth: 7, monsters: false }, 9);
    state.dungeon.strata = [];
    // The old 6-10 range resolved against the config: depth 7 is 7-7, no depth is the whole old range.
    expect(snapshot(state).domains.floors.depthRange).toEqual({ min: 7, max: 7 });
    expect(checkInvariants(state)).toEqual([]);
    state.config.depth = { min: 8, max: 9 };
    expect(checkInvariants(state).some((p) => p.startsWith('[floors.graph]'))).toBe(true);
    delete state.config.depth;
    expect(snapshot(state).domains.floors.depthRange).toEqual({ min: 6, max: 10 });
    expect(checkInvariants(state)).toEqual([]);
    const plain = defineDungeon({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_plain', depth: { min: 3, max: 4 }, strata: undefined } as unknown as DungeonDef);
    const run = createRun({ ...CONFIG, dungeonId: plain.id, monsters: false }, 2);
    expect(configDepthRange(run.config)).toEqual({ min: 3, max: 4 });
    expect(snapshot(run).domains.floors.depthRange).toEqual({ min: 3, max: 4 });
    expect(checkInvariants(run)).toEqual([]);
    run.config.depth = { min: 8, max: 9 };
    expect(checkInvariants(run).some((p) => p.startsWith('[floors.graph]'))).toBe(true);
  });

  it('flags strata that are not contiguous, not registered, or do not cover the dungeon', () => {
    const gap = createRun({ ...CONFIG, monsters: false }, 9);
    (gap.dungeon.strata[1] as { from: number }).from += 1;
    expect(checkInvariants(gap).some((p) => p.includes('expected to start at'))).toBe(true);
    const unknown = createRun({ ...CONFIG, monsters: false }, 9);
    (unknown.dungeon.strata[0] as { stratum: string }).stratum = 'stratum.nope';
    expect(checkInvariants(unknown).some((p) => p.includes('not registered'))).toBe(true);
    const short = createRun({ ...CONFIG, monsters: false }, 9);
    (short.dungeon.strata.at(-1) as { to: number }).to -= 1;
    expect(checkInvariants(short).some((p) => p.includes('the strata cover'))).toBe(true);
  });

  it('round-trips the rolled strata', () => {
    const state = createRun({ ...CONFIG, monsters: false }, 9);
    expect(deserialize(serialize(state)).dungeon.strata).toEqual(state.dungeon.strata);
  });
});

describe('reachability across strata (ETH-143)', () => {
  it('counts a monster reachable if any stratum on any roll can spawn it', () => {
    const giant = MONSTERS.all().find((m) => m.tags.includes('giant')) as MonsterDef;
    expect(reachabilityProblems({ dungeons: [DUNGEON_OLD_DELVE], monsters: [giant], templates: [], items: [], affixes: [], enchantments: [], artifacts: [] })).toEqual([]);
  });

  it('reads ecologies from the strata it is given, with allow and deny tags', () => {
    const beast = MONSTERS.all().find((m) => m.tags.includes('beast') && m.danger.min <= 3) as MonsterDef;
    const fixture = (id: string, ecology: StratumDef['ecology']): StratumDef => ({ ...STRATUM_UPPER_WORKINGS, id, ...(ecology === undefined ? {} : { ecology }) });
    const delve = (stratum: string): DungeonDef => ({ ...DUNGEON_OLD_DELVE, strata: [{ stratum, length: { min: 9, max: 12 } }] });
    const allow = fixture('stratum.fx_allow', { allowTags: ['undead'] });
    const deny = fixture('stratum.fx_deny', { denyTags: ['beast'] });
    const monsterProblem = expect.stringContaining('monster "' + beast.id + '"');
    // Neither fixture is registered: only the strata handed in count.
    expect(reachabilityProblems({ dungeons: [delve(allow.id)], strata: [allow], monsters: [beast], templates: [] })).toContainEqual(monsterProblem);
    expect(reachabilityProblems({ dungeons: [delve(deny.id)], strata: [deny], monsters: [beast], templates: [] })).toContainEqual(monsterProblem);
    const open = fixture('stratum.fx_open', { denyTags: ['undead'] });
    expect(reachabilityProblems({ dungeons: [delve(open.id)], strata: [open], monsters: [beast], templates: [], items: [], affixes: [], enchantments: [], artifacts: [] })).toEqual([]);
  });

  it('names a stratum no dungeon lists', () => {
    const plain = { ...DUNGEON_OLD_DELVE } as { strata?: unknown };
    delete plain.strata;
    const problems = reachabilityProblems({ dungeons: [plain as DungeonDef], strata: [STRATUM_UPPER_WORKINGS], monsters: [], templates: [] });
    expect(problems).toContainEqual(expect.stringContaining('stratum "stratum.upper_workings"'));
    expect(reachabilityProblems({ strata: [STRATUM_UPPER_WORKINGS], monsters: [], templates: [] })).not.toContainEqual(expect.stringContaining('stratum "'));
  });

  it('names a monster no floor of any stratum reaches', () => {
    const deep: MonsterDef = { ...(MONSTERS.all()[0] as MonsterDef), id: 'monster.too_deep', danger: { min: 40, max: 50 } };
    const problems = reachabilityProblems({ dungeons: [DUNGEON_OLD_DELVE], monsters: [deep], templates: [] });
    expect(problems.some((p) => p.includes('monster "monster.too_deep"'))).toBe(true);
  });
});
