/**
 * The found bounties' content and where the givers that hand them out are placed (ETH-030): generation only,
 * over many seeds. No run is stepped.
 */
import { describe, expect, it } from 'vitest';
import { BOUNTIES, BOUNTY_GIVER_IDS, BOUNTY_GIVER_PLEAS, BOUNTY_GIVER_WINDOWS, bountyType, DUNGEONS, ENCOUNTERS, STRATA } from '../../src/content';
import { createRun, Terrain } from '../../src/sim';
import type { RunConfig, RunState } from '../../src/sim';
import { planFloor } from '../../src/sim/floors/dungeon';
import { floorSpan } from '../../src/sim/floors/stratum';
import { bountyGiversOn } from '../../src/sim/quests/bountyGivers';
import type { GiverChoice } from '../../src/sim/quests/bountyGivers';

interface Choice extends GiverChoice {
  depth: number;
  floor: string;
  stratum: string;
}

/** Every giver a run holds, one per depth: the two sides of a fork each have their own, and a run walks one. */
function givers(config: Partial<RunConfig>, seed: number): { state: RunState; all: Choice[] } {
  const state = createRun({ party: [HERO], bountyEncounters: true, traps: true, ...config }, seed);
  const all = Object.values(state.dungeon.nodes).flatMap((node) =>
    bountyGiversOn(state, node.id).map((g) => ({ ...g, depth: node.depth, floor: node.id, stratum: floorSpan(state, node.id)?.stratum as string })),
  );
  return { state, all };
}

const SEEDS = 400;

const OLD = 'dungeon.old_delve';
const UNDER = 'dungeon.underfold';
const CAGE = 'encounter.captive_cage';
const SHRINE = 'encounter.leaning_shrine';
const LETTER = 'encounter.last_letter';
const CARRY = 'bounty.found_delve_letter';
const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const found = () => BOUNTIES.all().filter((def) => def.found !== undefined);

/** The strata whose top a window can reach: the others lie below every giver. */
function giverStrata(): Set<string> {
  const reachable = new Set<string>();
  for (const dungeon of DUNGEONS.all()) {
    const last = Math.max(0, ...(BOUNTY_GIVER_WINDOWS[dungeon.id] ?? []).map((w) => w.to));
    let top = 1;
    for (const band of dungeon.strata ?? []) {
      if (top <= last) for (const id of [band.stratum, band.alternate]) if (id !== undefined) reachable.add(id);
      top += band.length.min;
    }
  }
  return reachable;
}

describe('content', () => {
  it('gives every stratum a giver can appear in two kills that any giver may ask', () => {
    const reachable = giverStrata();
    expect(reachable.size).toBeGreaterThan(8);
    for (const stratum of STRATA.all()) {
      const kills = found().filter((def) => bountyType(def) === 'kill' && def.found?.strata?.includes(stratum.id));
      expect(kills, stratum.id).toHaveLength(reachable.has(stratum.id) ? 2 : 0);
      for (const def of kills) expect(def.found?.encounters).toEqual(BOUNTY_GIVER_IDS);
    }
  });

  it('asks the shrine for water or snares and the letter to be carried, below the board’s pay', () => {
    for (const [dungeon, kill, other] of [
      [OLD, { trophies: 10 }, { renown: 15 }],
      [UNDER, { trophies: 35 }, { renown: 75 }],
    ] as const) {
      const own = found().filter((def) => def.dungeon === dungeon);
      for (const def of own) expect(def.reward, def.id).toEqual(bountyType(def) === 'kill' ? kill : other);
      const asked = (encounter: string) =>
        own.filter((def) => bountyType(def) !== 'kill' && def.found?.encounters.includes(encounter)).map((def) => (def.objective.kind === 'count' ? def.objective.event : ''));
      expect(asked(SHRINE).sort()).toEqual(['encounterUsed', 'trapFound']);
      expect(asked(LETTER).sort()).toEqual(['floorEntered', 'goldPickedUp']);
      expect(own.filter((def) => def.objective.kind === 'count' && def.objective.match?.bountyElite === true).map((def) => def.found?.encounters)).toEqual([[SHRINE]]);
      expect(asked(CAGE)).toEqual([]);
    }
  });

  it('has a plea and a use once for each giver, which "use something" never seeks', () => {
    for (const id of BOUNTY_GIVER_IDS) {
      expect(ENCOUNTERS.get(id)).toMatchObject({ uses: 1, reach: 'adjacent', ai: { desire: 0 }, outcome: { kind: 'bounty' } });
      expect(BOUNTY_GIVER_PLEAS[id]).toBeTruthy();
    }
  });
});

describe('placement over many seeds', () => {
  const survey = (dungeonId: string) => Array.from({ length: SEEDS }, (_, i) => givers({ dungeonId }, i + 1));
  const old = survey(OLD);
  const under = survey(UNDER);

  it.each([
    ['the Old Delve', old, OLD],
    ['the Underfold', under, UNDER],
  ] as const)('keeps %s to about half the runs per window, inside its floors and never on a stratum’s last', (_, runs, dungeon) => {
    for (const window of BOUNTY_GIVER_WINDOWS[dungeon] ?? []) {
      let with_ = 0;
      const depths = new Set<number>();
      for (const { state, all } of runs) {
        const here = new Set(all.filter((g) => g.depth >= window.from && g.depth <= window.to).map((g) => g.depth));
        expect(here.size).toBeLessThanOrEqual(1);
        with_ += here.size;
        for (const depth of here) {
          depths.add(depth);
          expect(state.dungeon.strata.find((s) => depth >= s.from && depth <= s.to)?.to).not.toBe(depth);
        }
      }
      expect(with_ / SEEDS).toBeGreaterThan(0.42);
      expect(with_ / SEEDS).toBeLessThan(0.58);
      expect(Math.min(...depths)).toBeGreaterThanOrEqual(window.from);
      expect(Math.max(...depths)).toBeLessThanOrEqual(window.to);
      expect(depths.size).toBeGreaterThan(2);
    }
    const inside = (g: Choice) => (BOUNTY_GIVER_WINDOWS[dungeon] ?? []).some((w) => g.depth >= w.from && g.depth <= w.to);
    expect(runs.flatMap((r) => r.all).every(inside)).toBe(true);
  });

  it('asks for kills about three times in four, of creatures of the floor’s own stratum', () => {
    const all = [...old, ...under].flatMap((r) => r.all);
    const kills = all.filter((g) => bountyType(BOUNTIES.get(g.bounty)) === 'kill');
    expect(kills.length / all.length).toBeGreaterThan(0.67);
    expect(kills.length / all.length).toBeLessThan(0.83);
    for (const g of kills) {
      const def = BOUNTIES.get(g.bounty);
      if (def.objective.kind === 'count' && def.objective.match?.bountyElite === true) expect(g.encounter).toBe(SHRINE);
      else expect(def.found?.strata).toContain(g.stratum);
    }
    for (const g of all) expect(BOUNTIES.get(g.bounty).found?.encounters).toContain(g.encounter);
    for (const [runs, dungeon] of [[old, OLD], [under, UNDER]] as const) {
      expect(runs.flatMap((r) => r.all).filter((g) => BOUNTIES.get(g.bounty).dungeon !== dungeon)).toEqual([]);
    }
    expect(all.filter((g) => g.encounter === CAGE).every((g) => bountyType(BOUNTIES.get(g.bounty)) === 'kill')).toBe(true);
    // Each kind of request turns up.
    expect(new Set(all.map((g) => BOUNTIES.get(g.bounty).objective.kind === 'count' && (BOUNTIES.get(g.bounty).objective as { event: string }).event))).toEqual(
      new Set(['killed', 'encounterUsed', 'trapFound', 'floorEntered', 'goldPickedUp']),
    );
  });

  it('never gives a run the same giver or bounty twice, whichever side of a fork it takes', () => {
    let pairs = 0;
    for (const { all } of under) {
      const early = all.filter((g) => g.depth <= 8);
      const late = all.filter((g) => g.depth > 8);
      for (const a of early) {
        for (const b of late) {
          pairs++;
          expect(b.bounty).not.toBe(a.bounty);
          expect(b.encounter).not.toBe(a.encounter);
        }
      }
    }
    expect(pairs).toBeGreaterThan(50);
  });

  it('puts exactly those givers on the floors, on free tiles, and changes nothing else in a plan with them off', () => {
    let placed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { state, all } = givers({ dungeonId: OLD }, seed);
      const off = createRun({ party: [HERO], traps: true, dungeonId: OLD }, seed);
      for (const node of Object.values(state.dungeon.nodes)) {
        const plan = planFloor(state, node.id);
        const mine = plan.features.filter((f) => f.feature.kind === 'encounter' && BOUNTY_GIVER_IDS.includes(f.feature.encounter));
        const expected = all.filter((g) => g.floor === node.id);
        expect(mine.map((f) => f.feature.kind === 'encounter' && [f.feature.encounter, f.feature.data?.bounty])).toEqual(expected.map((g) => [g.encounter, g.bounty]));
        placed += mine.length;
        for (const f of mine) {
          expect(plan.features.filter((o) => o.pos.x === f.pos.x && o.pos.y === f.pos.y)).toHaveLength(1);
          expect((plan.spawns ?? []).some((s) => s.pos.x === f.pos.x && s.pos.y === f.pos.y)).toBe(false);
        }
        if (mine.length === 0) expect(plan).toEqual(planFloor(off, node.id));
      }
    }
    expect(placed).toBeGreaterThan(3);
  });

  it('places none with the switch off', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expect(givers({ dungeonId: OLD, bountyEncounters: undefined }, seed).all).toEqual([]);
    }
  });

  it('rules out water under Dry Wells 2 and snares without traps', () => {
    const events = (config: Partial<RunConfig>) =>
      new Set(
        Array.from({ length: 300 }, (_, i) => givers({ dungeonId: OLD, ...config }, i + 1).all)
          .flat()
          .map((g) => (BOUNTIES.get(g.bounty).objective as { event: string }).event),
      );
    const dry = events({ omens: [{ id: 'omen.dry_wells', rank: 2 }] });
    expect(dry).toContain('trapFound');
    expect(dry).not.toContain('encounterUsed');
    const bare = events({ traps: undefined });
    expect(bare).toContain('encounterUsed');
    expect(bare).not.toContain('trapFound');
  });

  it('asks a letter carried 3 floors only where the shallowest dungeon has them', () => {
    const carries = old.flatMap((r) => r.all).filter((g) => g.bounty === CARRY);
    expect(carries.length).toBeGreaterThan(0);
    // The Old Delve is never shallower than 9 floors, whatever this run rolled.
    expect(Math.max(...carries.map((g) => g.depth))).toBeLessThanOrEqual(6);
  });
});

describe('supply', () => {
  // Generation only. Each floor a giver may stand on is a case: is enough of the creature planned from there
  // to the stratum's end? The bar is more than half of the cases for every floor, not the average over
  // floors, which hid a creature gone by floor 3. Slate hounds from floor 7 are the thinnest (4 of 7).
  it('leaves enough of each kill bounty’s creature in most cases, from every floor a giver may stand on', { timeout: 60_000 }, () => {
    const cases = new Map<string, { ok: number; n: number }>();
    for (const [dungeonId, windows] of Object.entries(BOUNTY_GIVER_WINDOWS)) {
      for (let seed = 1; seed <= 20; seed++) {
        const state = createRun({ party: [HERO], traps: true, dungeonId }, seed);
        const floors = Object.values(state.dungeon.nodes).map((node) => ({
          depth: node.depth,
          span: floorSpan(state, node.id) as NonNullable<ReturnType<typeof floorSpan>>,
          spawns: planFloor(state, node.id).spawns ?? [],
        }));
        for (const { depth, span } of floors) {
          if (depth === span.to || !windows.some((w) => depth >= w.from && depth <= w.to)) continue;
          for (const def of found()) {
            if (def.dungeon !== dungeonId || def.found?.strata?.includes(span.stratum) !== true) continue;
            const { match, count } = def.objective as unknown as { match: { victimDef: string }; count: number };
            const left = floors
              .filter((f) => f.span.stratum === span.stratum && f.depth >= depth)
              .reduce((n, f) => n + f.spawns.filter((s) => s.def === match.victimDef).length, 0);
            const key = `${def.id} from floor ${depth}`;
            const row = cases.get(key) ?? { ok: 0, n: 0 };
            cases.set(key, { ok: row.ok + (left >= count ? 1 : 0), n: row.n + 1 });
          }
        }
      }
    }
    // Every kill bounty was looked at.
    const looked = new Set([...cases.keys()].map((key) => key.split(' ')[0]));
    // The generic elite has no named creature or stratum; its played-run supply is measured separately.
    expect(found().filter((def) => bountyType(def) === 'kill' && !(def.objective.kind === 'count' && def.objective.match?.bountyElite === true) && !looked.has(def.id))).toEqual([]);
    expect([...cases].filter(([, r]) => r.ok * 2 <= r.n).map(([key, r]) => `${key}: ${r.ok}/${r.n}`)).toEqual([]);
  });
});

describe('givers and spore beds (ETH-325)', () => {
  // Beds are laid after the givers, and slow a way without ever closing it.
  it('never lays a bed under a giver', () => {
    let onBedFloors = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { state, all } = givers({ dungeonId: UNDER, sporeBeds: true }, seed);
      for (const g of all) {
        const plan = planFloor(state, g.floor);
        if (!plan.terrain.cells.includes(Terrain.SporeBed)) continue;
        onBedFloors++;
        for (const f of plan.features) {
          if (f.feature.kind !== 'encounter' || !BOUNTY_GIVER_IDS.includes(f.feature.encounter)) continue;
          expect(plan.terrain.cells[f.pos.y * plan.terrain.width + f.pos.x]).toBe(Terrain.Floor);
        }
      }
    }
    expect(onBedFloors).toBeGreaterThan(2);
  });
});
