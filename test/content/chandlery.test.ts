/**
 * The Chandlery (ETH-414): the Old Delve's other second band, its Wickfolk and The Last Chandler, the two
 * engine additions they need, and what stays hidden until a dungeon names the stratum.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  ABILITIES,
  bundleSchema,
  DUNGEON_OLD_DELVE,
  dungeonForkProblems,
  DUNGEONS,
  isHexAbility,
  isWardAbility,
  MONSTER_KIND,
  monsterCostProblems,
  MONSTERS,
  STATUS_KIND,
  STATUSES,
  STRATA,
  unreachedContent,
} from '../../src/content';
import type { DungeonDef, DungeonEcology, MonsterDef } from '../../src/content';
import { monstersForDanger, monsterWeightAt } from '../../src/sim';
import { GREEK_PROBE } from '../../src/ui/map/theme';
import { reachabilityProblems, STAGED_FORKS } from '../../tools/content-reachability';

const CHANDLERY = STRATA.get('stratum.chandlery');
const GALLERIES = STRATA.get('stratum.middle_workings');
const WICKFOLK = ['monster.taper', 'monster.tallowman', 'monster.snuffer', 'monster.dipper', 'monster.last_chandler'];
const HIDDEN = [...WICKFOLK, 'family.wickfolk', 'ability.m_pinch_wick', 'ability.m_wax_coat', 'status.guttering'];
const idsAt = (danger: number, eco: DungeonEcology | undefined = CHANDLERY.ecology) => monstersForDanger(danger, eco).map((m) => m.id);

/** The Old Delve as it was before ETH-298 named the Chandlery beside the Galleries. */
function unforked(): DungeonDef {
  return { ...DUNGEON_OLD_DELVE, strata: (DUNGEON_OLD_DELVE.strata ?? []).map(({ stratum, length }) => ({ stratum, length })) };
}
const unforkedAll = (real: readonly DungeonDef[]) => real.map((d) => (d.id === DUNGEON_OLD_DELVE.id ? unforked() : d));

describe('the stratum', () => {
  it('is on Hewn Halls, pays what the Galleries pay, and fits beside them', () => {
    expect(CHANDLERY.name).toBe('The Chandlery');
    expect(CHANDLERY.floorType).toBe('floor.halls');
    expect(CHANDLERY.arrivalFragments).toBe(GALLERIES.arrivalFragments);
    expect(CHANDLERY.lostChart).toBe(GALLERIES.lostChart);
    expect(dungeonForkProblems(DUNGEON_OLD_DELVE)).toEqual([]);
  });

  it('runs beside the Galleries in the Old Delve, and in no other dungeon', () => {
    const named = DUNGEONS.all().flatMap((d) => (d.strata ?? []).filter((r) => r.alternate === CHANDLERY.id).map((r) => `${d.id} ${r.stratum}`));
    expect(named).toEqual([`${DUNGEON_OLD_DELVE.id} ${GALLERIES.id}`]);
  });

  it('is guarded by The Last Chandler, 3 to 4 Tapers and a Snuffer', () => {
    expect(CHANDLERY.miniBoss).toEqual({
      monster: 'monster.last_chandler',
      guards: [
        { monster: 'monster.taper', count: { min: 3, max: 4 } },
        { monster: 'monster.snuffer', count: { min: 1, max: 1 } },
      ],
    });
  });

  it('has at least four drawable monsters at every Danger from 4 to 8, without rats or badgers', () => {
    for (let d = 4; d <= 8; d++) {
      expect(idsAt(d).length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
      expect(idsAt(d)).not.toContain('monster.gloam_rat');
      expect(idsAt(d)).not.toContain('monster.pit_badger');
      expect(idsAt(d)).not.toContain('monster.last_chandler');
    }
    expect(idsAt(7)).toEqual(expect.arrayContaining(WICKFOLK.slice(0, 4)));
  });

  it('weighs Wickfolk at 2, its neighbors at 1 and the moth at 0.3', () => {
    const at = (id: string, eco?: DungeonEcology) => monsterWeightAt(MONSTERS.get(id), MONSTERS.get(id).danger.peak ?? MONSTERS.get(id).danger.min, eco);
    const share = (id: string) => at(id, CHANDLERY.ecology) / at(id);
    expect(share('monster.taper')).toBeCloseTo(2);
    expect(share('monster.seam_crawler')).toBeCloseTo(1);
    expect(share('monster.sablewing_swarm')).toBeCloseTo(1);
    expect(share('monster.lamp_eater_moth')).toBeCloseTo(0.3);
  });

  it('keeps Wickfolk out of every other stratum, dungeon and surge', () => {
    const wax = (eco: DungeonEcology | undefined, d: number) => idsAt(d, eco ?? {}).filter((id) => MONSTERS.get(id).family === 'family.wickfolk');
    const ecologies = [
      ...STRATA.all().filter((s) => s.id !== CHANDLERY.id).map((s) => ({ name: s.id, eco: s.ecology })),
      ...DUNGEONS.all().flatMap((d) => [
        ...(d.strata === undefined ? [{ name: d.id, eco: d.ecology }] : []),
        ...(d.encounters?.surge?.surgeEcology === undefined ? [] : [{ name: `${d.id} surge`, eco: d.encounters.surge.surgeEcology }]),
      ]),
    ];
    for (const { name, eco } of ecologies) {
      for (let d = 1; d <= 30; d++) expect(wax(eco, d), `${name} at Danger ${d}`).toEqual([]);
    }
  });
});

describe('the monsters', () => {
  const rows: [string, number, number, number, number, number, number, number | undefined, number[], number, number, string, string][] = [
    ['monster.taper', 6, 1, 1, 2, 0, 115, undefined, [4, 5, 10], 6, 3, 'γ', 'swarm'],
    ['monster.tallowman', 18, 3, 1, 0, 1, 75, undefined, [4, 6, 12], 4, 7, 'θ', 'brute'],
    ['monster.snuffer', 11, 1, 2, 1, 0, 95, 6, [5, 7, 12], 4, 6, 'λ', 'caster'],
    ['monster.dipper', 12, 1, 1, 1, 0, 95, 9, [5, 6, 12], 3, 6, 'δ', 'support'],
    ['monster.last_chandler', 44, 5, 3, 0, 5, 75, undefined, [5, 7, 11], 1, 14, 'ψ', 'brute'],
  ];

  it.each(rows)('%s has the approved numbers', (id, hp, damage, accuracy, evasion, armor, speed, mp, danger, weight, threat, ch, role) => {
    const def: MonsterDef = MONSTERS.get(id);
    expect(def.stats).toEqual({ hp, damage, accuracy, evasion, armor, speed, ...(mp === undefined ? {} : { mp }) });
    expect(def.danger).toEqual({ min: danger[0], peak: danger[1], max: danger[2] });
    expect([def.weight, def.threat, def.glyph.ch, def.role, def.family]).toEqual([weight, threat, ch, role, 'family.wickfolk']);
    expect(monsterCostProblems(def)).toEqual([]);
    expect(MONSTERS.all().filter((m) => m.glyph.ch === ch).map((m) => m.id)).toEqual([id]);
    expect(GREEK_PROBE).toContain(ch);
    expect(def.hint?.length ?? 0).toBeGreaterThan(10);
  });

  it('give the Snuffer a Snuffed hex and the Dipper a 4 HP coat for another', () => {
    const pinch = ABILITIES.get('ability.m_pinch_wick');
    expect(isHexAbility(pinch)).toBe(true);
    expect(pinch).toMatchObject({ range: 5, mp: 2, cooldown: 6 });
    expect(pinch.effects[0]?.effect).toMatchObject({ kind: 'applyStatus', status: 'status.snuffed', turns: 5 });
    const coat = ABILITIES.get('ability.m_wax_coat');
    expect(isWardAbility(coat)).toBe(true);
    expect(coat).toMatchObject({ range: 4, mp: 3, cooldown: 5, notSelf: true });
    expect(coat.effects[0]?.effect).toMatchObject({ kind: 'ward', amount: 4, turns: 8 });
  });

  it('give Guttering its numbers and the Snuffed hint names no monster', () => {
    expect(STATUSES.get('status.guttering').bundle.modifiers).toEqual([
      { stat: 'armor', op: 'add', value: -4 },
      { stat: 'damage', op: 'add', value: 2 },
      { stat: 'speed', op: 'mul', value: 1.5 },
    ]);
    expect(STATUSES.get('status.snuffed').hint).not.toMatch(/moth/i);
  });
});

describe('the engine additions', () => {
  const trigger = { on: 'trigger.turn_start', effects: [{ kind: 'heal' as const, amount: 1 }] };
  const tallow = MONSTERS.get('monster.tallowman');
  const parses = (def: unknown) => MONSTER_KIND.schema.safeParse(def).success;

  it('validates belowHpPct as a whole percent from 1 to 99', () => {
    const ok = (belowHpPct: number) => bundleSchema.safeParse({ triggers: [{ ...trigger, belowHpPct }] }).success;
    expect([ok(1), ok(50), ok(99)]).toEqual([true, true, true]);
    expect([ok(0), ok(100), ok(12.5)]).toEqual([false, false, false]);
  });

  it('validates a death zone and names its statuses as references', () => {
    const zone = tallow.onDeath;
    expect(zone).toEqual({ name: 'Burning tallow', radius: 1, turns: 4, effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 2 }] });
    expect(parses(tallow)).toBe(true);
    for (const bad of [{ name: '' }, { radius: 9 }, { turns: 0 }, { effects: [] }, { affects: 'both' }]) {
      expect(parses({ ...tallow, onDeath: { ...zone, ...bad } }), JSON.stringify(bad)).toBe(false);
    }
    expect(MONSTER_KIND.refs?.(tallow)).toContainEqual({ path: 'onDeath.effects[0].status', kind: 'status', id: 'status.burning' });
  });

  it('rejects a first-taking line that doesn’t name the holder', () => {
    const def = STATUSES.get('status.guttering');
    expect(STATUS_KIND.schema.safeParse(def).success).toBe(true);
    expect(STATUS_KIND.schema.safeParse({ ...def, newLine: 'The wax runs.' }).success).toBe(false);
  });

  it('are used by no earlier content', () => {
    const fresh = MONSTERS.all().filter((m) => m.onDeath !== undefined || (m.bundle?.triggers ?? []).some((t) => t.belowHpPct !== undefined));
    expect(fresh.map((m) => m.id)).toEqual(['monster.tallowman', 'monster.last_chandler']);
    expect(STATUSES.all().filter((s) => s.newLine !== undefined).map((s) => s.id)).toEqual(['status.guttering']);
  });
});

describe('what stays hidden', () => {
  it('is exactly the Chandlery’s own while no dungeon names it, and nothing once one does', () => {
    // With every fork taken out, the Underfold's two (ETH-416) hide their Larderkin and Duskwings too.
    const straight = (d: DungeonDef): DungeonDef => ({ ...d, ...(d.strata === undefined ? {} : { strata: d.strata.map(({ stratum, length }) => ({ stratum, length })) }) });
    const underfold = [
      'monster.hookhand', 'monster.curing_hound', 'monster.brinewife', 'monster.hanging_side', 'monster.provisioner', 'family.larderkin', 'ability.m_meat_hook', 'ability.m_brine_mend', 'ability.m_cold_brine',
      'monster.ashwing_cloud', 'monster.silkbinder', 'monster.husk_nurse', 'monster.orchard_drover', 'monster.orchard_queen', 'family.duskwings', 'ability.m_silk_snare', 'ability.m_hatch', 'ability.m_drive_on', 'status.veiled',
    ];
    expect([...unreachedContent(DUNGEONS.all().map(straight))].sort()).toEqual([...HIDDEN, ...underfold].sort());
    expect([...unreachedContent()]).toEqual([]);
  });
});

describe('the reachability check', () => {
  // The Chandlery's entry went with ETH-298, so these stage it again on a dungeon without its fork.
  const staged = STAGED_FORKS as Record<string, Record<string, string>>;
  const real = DUNGEONS.all();
  const withDungeon = (dungeon: DungeonDef, check: () => void) => {
    const before = staged[DUNGEON_OLD_DELVE.id];
    staged[DUNGEON_OLD_DELVE.id] = { [GALLERIES.id]: CHANDLERY.id };
    const spy = vi.spyOn(DUNGEONS, 'all').mockReturnValue(real.map((d) => (d.id === dungeon.id ? dungeon : d)));
    try {
      check();
    } finally {
      spy.mockRestore();
      if (before === undefined) Reflect.deleteProperty(staged, DUNGEON_OLD_DELVE.id);
      else staged[DUNGEON_OLD_DELVE.id] = before;
    }
  };

  it('holds the staged stratum to its fork, and says when the entry is out of date', () => {
    expect(STAGED_FORKS[DUNGEON_OLD_DELVE.id]).toBeUndefined();
    expect(reachabilityProblems()).toEqual([]);
    withDungeon(unforked(), () => expect(reachabilityProblems()).toEqual([]));
    withDungeon(DUNGEON_OLD_DELVE, () => expect(reachabilityProblems()).toEqual([expect.stringContaining('STAGED_FORKS')]));
  });

  it.each([
    ['as a main stratum', 0],
    ['beside a different stratum', 1],
  ])('says so too once the dungeon names the staged stratum %s', (_name, shape) => {
    const [upper, middle, lower] = unforked().strata ?? [];
    if (upper === undefined || middle === undefined || lower === undefined) throw new Error('expected three strata');
    const strata = shape === 0 ? [upper, { ...middle, stratum: CHANDLERY.id }, lower] : [upper, middle, { ...lower, alternate: CHANDLERY.id }];
    withDungeon({ ...DUNGEON_OLD_DELVE, strata }, () => {
      expect(reachabilityProblems().filter((p) => p.includes('STAGED_FORKS'))).toEqual([expect.stringContaining(`take "${CHANDLERY.id}" out`)]);
    });
  });
});
