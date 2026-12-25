/**
 * The Pale Orchard (ETH-416): the Petrified Grove's alternate, its Duskwings and The Orchard Queen, the `hatch`
 * effect's checks and the two forks it turns on in the Underfold.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  abilityProblems,
  bundleSchema,
  DUNGEON_UNDERFOLD,
  dungeonForkProblems,
  DUNGEONS,
  effectRefs,
  MONSTER_KIND,
  monsterCostProblems,
  monsterLeavesCorpse,
  MONSTERS,
  STATUSES,
  STRATA,
  unreachedContent,
} from '../../src/content';
import type { DungeonEcology, MonsterDef } from '../../src/content';
import { monstersForDanger } from '../../src/sim';
import { GREEK_PROBE } from '../../src/ui/map/theme';
import { reachabilityProblems, STAGED_FORKS } from '../../tools/content-reachability';
import { coveredCodePoints } from '../ui/fontCmap';

const ORCHARD = STRATA.get('stratum.pale_orchard');
const GROVE = STRATA.get('stratum.petrified_grove');
const DUSKWINGS = ['monster.ashwing_cloud', 'monster.silkbinder', 'monster.husk_nurse', 'monster.orchard_drover', 'monster.orchard_queen'];
const idsAt = (danger: number, eco: DungeonEcology | undefined = ORCHARD.ecology) => monstersForDanger(danger, eco).map((m) => m.id);

describe('the stratum', () => {
  it('is the Grove over again: floor type, fights, arrival pay and Lost Chart', () => {
    expect(ORCHARD.name).toBe('The Pale Orchard');
    expect(ORCHARD.floorType).toBe(GROVE.floorType);
    expect(ORCHARD.encounters).toEqual(GROVE.encounters);
    expect(ORCHARD.arrivalFragments).toBe(6);
    expect(ORCHARD.lostChart).toBe(GROVE.lostChart);
    expect(ORCHARD.miniBoss).toEqual({
      monster: 'monster.orchard_queen',
      guards: [
        { monster: 'monster.husk_nurse', count: { min: 1, max: 1 } },
        { monster: 'monster.orchard_drover', count: { min: 1, max: 1 } },
      ],
    });
  });

  it('has Duskwings at 2 and Sapfeeders and Deepkin at 1', () => {
    expect(ORCHARD.ecology).toEqual({ allowTags: ['duskwings', 'sapfeeders', 'deepkin'], tagWeights: { duskwings: 2, sapfeeders: 1, deepkin: 1 } });
  });

  it('has at least four drawable monsters at every Danger from 16 to 20, and some deeper for out-of-depth', () => {
    for (let d = 16; d <= 20; d++) {
      expect(idsAt(d).length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
      expect(idsAt(d)).not.toContain('monster.orchard_queen');
    }
    expect(idsAt(18)).toEqual(expect.arrayContaining(DUSKWINGS.slice(0, 4)));
    for (const d of [21, 22]) expect(idsAt(d).length, `Danger ${d}`).toBeGreaterThan(0);
  });

  it('keeps the Duskwings out of every other stratum, dungeon, surge and posted guard', () => {
    const kin = (eco: DungeonEcology | undefined, d: number) => idsAt(d, eco ?? {}).filter((id) => MONSTERS.get(id).family === 'family.duskwings');
    const ecologies = [
      ...STRATA.all().filter((s) => s.id !== ORCHARD.id).map((s) => ({ name: s.id, eco: s.ecology })),
      ...DUNGEONS.all().flatMap((d) => [
        ...(d.strata === undefined ? [{ name: d.id, eco: d.ecology }] : []),
        ...(d.encounters?.surge?.surgeEcology === undefined ? [] : [{ name: `${d.id} surge`, eco: d.encounters.surge.surgeEcology }]),
      ]),
    ];
    for (const { name, eco } of ecologies) {
      for (let d = 1; d <= 30; d++) expect(kin(eco, d), `${name} at Danger ${d}`).toEqual([]);
    }
    const posted = STRATA.all()
      .filter((s) => s.id !== ORCHARD.id && s.miniBoss !== undefined)
      .flatMap((s) => [s.miniBoss?.monster ?? '', ...(s.miniBoss?.guards.map((g) => g.monster) ?? [])]);
    expect(posted.filter((id) => DUSKWINGS.includes(id))).toEqual([]);
  });
});

describe('the forks', () => {
  it('are live: both Underfold pairs, with nothing wrong with them and nothing left staged', () => {
    expect(DUNGEON_UNDERFOLD.strata?.filter((r) => r.alternate !== undefined).map((r) => [r.stratum, r.alternate])).toEqual([
      ['stratum.ash_kilns', 'stratum.rime_larders'],
      ['stratum.petrified_grove', 'stratum.pale_orchard'],
    ]);
    expect(dungeonForkProblems(DUNGEON_UNDERFOLD)).toEqual([]);
    expect(STAGED_FORKS).toEqual({});
    expect(reachabilityProblems()).toEqual([]);
  });

  it('pair each stratum’s Lost Chart', () => {
    expect(STRATA.get('stratum.rime_larders').lostChart).toBe(STRATA.get('stratum.ash_kilns').lostChart);
    expect(STRATA.get('stratum.rime_larders').lostChart).toBe('chart.bell_ledger');
  });

  it('leave nothing of either new family unreachable', () => {
    const hidden = [...unreachedContent()].filter((id) => [...DUSKWINGS, 'family.duskwings', 'family.larderkin', 'ability.m_hatch', 'ability.m_silk_snare', 'ability.m_drive_on', 'monster.provisioner'].includes(id));
    expect(hidden).toEqual([]);
  });
});

describe('the monsters', () => {
  const rows: [string, number, number, number, number, number, number, number | undefined, number[], number, number, string, string][] = [
    ['monster.ashwing_cloud', 24, 5, 4, 3, 0, 110, undefined, [15, 18, 22], 5, 8, 'ν', 'swarm'],
    ['monster.silkbinder', 40, 6, 4, 2, 1, 95, 8, [16, 18, 23], 3, 10, 'α', 'caster'],
    ['monster.husk_nurse', 44, 5, 3, 1, 2, 85, 8, [16, 19, 23], 2, 12, 'ñ', 'support'],
    ['monster.orchard_drover', 64, 11, 5, 0, 4, 85, 6, [16, 19, 24], 3, 12, '£', 'brute'],
    ['monster.orchard_queen', 185, 19, 7, 2, 5, 95, undefined, [18, 19, 22], 1, 28, 'Å', 'brute'],
  ];

  it.each(rows)('%s has the approved numbers', (id, hp, damage, accuracy, evasion, armor, speed, mp, danger, weight, threat, ch, role) => {
    const def: MonsterDef = MONSTERS.get(id);
    expect(def.stats).toEqual({ hp, damage, accuracy, evasion, armor, speed, ...(mp === undefined ? {} : { mp }) });
    expect(def.danger).toEqual({ min: danger[0], peak: danger[1], max: danger[2] });
    expect([def.weight, def.threat, def.glyph.ch, def.role, def.family]).toEqual([weight, threat, ch, role, 'family.duskwings']);
    expect(monsterCostProblems(def)).toEqual([]);
    expect(MONSTERS.all().filter((m) => m.glyph.ch === ch).map((m) => m.id)).toEqual([id]);
    expect(def.hint?.length ?? 0).toBeGreaterThan(10);
  });

  it('draws every glyph in both bundled weights of the map font', () => {
    const files = join(process.cwd(), 'node_modules', '@fontsource', 'jetbrains-mono', 'files');
    for (const [subset, chars] of [['latin', ['ñ', '£', 'Å']], ['greek', ['ν', 'α']]] as const) {
      for (const weight of [400, 700]) {
        const covered = coveredCodePoints(join(files, `jetbrains-mono-${subset}-${weight}-normal.woff2`));
        for (const ch of chars) expect(covered.has(ch.codePointAt(0) as number), `${ch} at ${weight}`).toBe(true);
      }
    }
    expect(GREEK_PROBE).toContain('ν');
    expect(GREEK_PROBE).toContain('α');
  });

  it('leaves no corpse of the cloud or the Queen, and lets clouds share a tile', () => {
    expect(DUSKWINGS.map((id) => monsterLeavesCorpse(MONSTERS.get(id)))).toEqual([false, true, true, true, false]);
    expect(MONSTERS.get('monster.ashwing_cloud').sharesTile).toBe(true);
  });

  it('give their abilities the approved numbers', () => {
    const snare = ABILITIES.get('ability.m_silk_snare');
    expect([snare.mp, snare.cooldown, snare.range]).toEqual([2, 6, 5]);
    const hatch = ABILITIES.get('ability.m_hatch');
    expect([hatch.mp, hatch.cooldown]).toEqual([4, 5]);
    expect(hatch.effects).toEqual([{ effect: { kind: 'hatch', monster: 'monster.ashwing_cloud', limit: 2 } }]);
    const drive = ABILITIES.get('ability.m_drive_on');
    expect([drive.mp, drive.cooldown, drive.range]).toEqual([3, 6, 4]);
    for (const a of [snare, hatch, drive]) expect(abilityProblems(a)).toEqual([]);
    expect(STATUSES.get('status.veiled').bundle.modifiers).toEqual([{ stat: 'evasion', op: 'add', value: 4 }]);
  });
});

describe('the hatch effect', () => {
  const parses = (effect: object) => bundleSchema.safeParse({ effects: [effect] }).success;

  it('is checked at load', () => {
    const good = { kind: 'hatch', monster: 'monster.ashwing_cloud', limit: 2 };
    expect(parses(good)).toBe(true);
    for (const bad of [{ limit: 0 }, { limit: 5 }, { limit: 1.5 }, { monster: '' }, { count: 1 }]) {
      expect(parses({ ...good, ...bad }), JSON.stringify(bad)).toBe(false);
    }
    expect(effectRefs('effects', ABILITIES.get('ability.m_hatch').effects.map((e) => e.effect))).toContainEqual({ path: 'effects[0].monster', kind: 'monster', id: 'monster.ashwing_cloud' });
    expect(MONSTER_KIND.schema.safeParse(MONSTERS.get('monster.husk_nurse')).success).toBe(true);
  });

  it('never brings out a boss or a unique', () => {
    for (const ability of ABILITIES.all()) {
      for (const { effect } of ability.effects) {
        if (effect.kind !== 'hatch') continue;
        const def = MONSTERS.get(effect.monster);
        expect([def.unique, def.boss, def.handPlaced]).toEqual([undefined, undefined, undefined]);
      }
    }
  });
});
