/**
 * The Rime Larders (ETH-415): the Ash Kilns' alternate, its Larderkin and The Provisioner, the engine additions
 * they need, and what stays hidden until a dungeon names the stratum.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  ABILITIES,
  abilityProblems,
  bundleSchema,
  DUNGEON_UNDERFOLD,
  dungeonForkProblems,
  DUNGEONS,
  isHexAbility,
  MONSTER_KIND,
  monsterCostProblems,
  monsterLeavesCorpse,
  MONSTERS,
  STATUSES,
  STRATA,
  unreachedContent,
} from '../../src/content';
import type { DungeonDef, DungeonEcology, MonsterDef } from '../../src/content';
import { monstersForDanger } from '../../src/sim';
import { GREEK_PROBE } from '../../src/ui/map/theme';
import { reachabilityProblems, STAGED_FORKS } from '../../tools/content-reachability';

const LARDERS = STRATA.get('stratum.rime_larders');
const KILNS = STRATA.get('stratum.ash_kilns');
const LARDERKIN = ['monster.hookhand', 'monster.curing_hound', 'monster.brinewife', 'monster.hanging_side', 'monster.provisioner'];
const HIDDEN = [...LARDERKIN, 'family.larderkin', 'ability.m_meat_hook', 'ability.m_brine_mend', 'ability.m_cold_brine'];
const idsAt = (danger: number, eco: DungeonEcology | undefined = LARDERS.ecology) => monstersForDanger(danger, eco).map((m) => m.id);

/** The Underfold with the Larders offered beside the Ash Kilns, as ETH-416 will (chart aside). */
function forked(): DungeonDef {
  const strata = (DUNGEON_UNDERFOLD.strata ?? []).map((r) => (r.stratum === KILNS.id ? { ...r, alternate: LARDERS.id } : r));
  return { ...DUNGEON_UNDERFOLD, strata };
}
const hiddenWith = (dungeons: readonly DungeonDef[]) => [...unreachedContent(dungeons)].filter((id) => HIDDEN.includes(id));

describe('the stratum', () => {
  it('is on Cellblock Fortress floors, pays and fights as the Kilns do, and fits beside them', () => {
    expect(LARDERS.name).toBe('The Rime Larders');
    expect(LARDERS.floorType).toBe('floor.fortress');
    expect(LARDERS.encounters).toEqual(KILNS.encounters);
    expect(LARDERS.arrivalFragments).toBeUndefined();
    expect(LARDERS.lostChart).toBeUndefined();
    // Until ETH-416 gives it the Kilns' Lost Chart, the only thing wrong with the pair is that chart.
    expect(dungeonForkProblems(forked()).filter((p) => !p.includes('Chart'))).toEqual([]);
  });

  it('is named by no live dungeon yet', () => {
    const named = DUNGEONS.all().flatMap((d) => (d.strata ?? []).flatMap((r) => [r.stratum, r.alternate]));
    expect(named).not.toContain(LARDERS.id);
  });

  it('is guarded by The Provisioner, 2 to 3 Hookhands and a Brinewife', () => {
    expect(LARDERS.miniBoss).toEqual({
      monster: 'monster.provisioner',
      guards: [
        { monster: 'monster.hookhand', count: { min: 2, max: 3 } },
        { monster: 'monster.brinewife', count: { min: 1, max: 1 } },
      ],
    });
  });

  it('has at least four drawable monsters at every Danger from 10 to 14, and some deeper for out-of-depth', () => {
    for (let d = 10; d <= 14; d++) {
      expect(idsAt(d).length, `Danger ${d}`).toBeGreaterThanOrEqual(4);
      expect(idsAt(d)).not.toContain('monster.provisioner');
    }
    expect(idsAt(12)).toEqual(expect.arrayContaining(LARDERKIN.slice(0, 4)));
    for (const d of [15, 16]) expect(idsAt(d).length, `Danger ${d}`).toBeGreaterThan(0);
  });

  it('weighs Larderkin at 2 and lets in only Saltbound and Giants beside them', () => {
    expect(LARDERS.ecology).toEqual({ allowTags: ['larderkin', 'saltbound', 'giants'], tagWeights: { larderkin: 2, saltbound: 1, giants: 1 } });
  });

  it('keeps Larderkin out of every other stratum, dungeon, surge and posted guard', () => {
    const kin = (eco: DungeonEcology | undefined, d: number) => idsAt(d, eco ?? {}).filter((id) => MONSTERS.get(id).family === 'family.larderkin');
    const ecologies = [
      ...STRATA.all().filter((s) => s.id !== LARDERS.id).map((s) => ({ name: s.id, eco: s.ecology })),
      ...DUNGEONS.all().flatMap((d) => [
        ...(d.strata === undefined ? [{ name: d.id, eco: d.ecology }] : []),
        ...(d.encounters?.surge?.surgeEcology === undefined ? [] : [{ name: `${d.id} surge`, eco: d.encounters.surge.surgeEcology }]),
      ]),
    ];
    for (const { name, eco } of ecologies) {
      for (let d = 1; d <= 30; d++) expect(kin(eco, d), `${name} at Danger ${d}`).toEqual([]);
    }
    const posted = STRATA.all()
      .filter((s) => s.id !== LARDERS.id && s.miniBoss !== undefined)
      .flatMap((s) => [s.miniBoss?.monster ?? '', ...(s.miniBoss?.guards.map((g) => g.monster) ?? [])]);
    expect(posted.filter((id) => LARDERKIN.includes(id))).toEqual([]);
  });
});

describe('the monsters', () => {
  const rows: [string, number, number, number, number, number, number, number | undefined, number[], number, number, string, string][] = [
    ['monster.hookhand', 26, 5, 3, 1, 1, 95, 6, [9, 11, 15], 4, 10, 'ξ', 'brute'],
    ['monster.curing_hound', 16, 4, 3, 2, 0, 120, undefined, [9, 10, 15], 5, 7, 'η', 'skirmisher'],
    ['monster.brinewife', 24, 3, 3, 1, 1, 90, 10, [10, 12, 15], 3, 10, 'φ', 'caster'],
    ['monster.hanging_side', 40, 8, 3, 0, 2, 75, undefined, [10, 12, 15], 3, 10, 'π', 'brute'],
    ['monster.provisioner', 88, 8, 3, 0, 4, 90, undefined, [12, 13, 14], 1, 26, 'ε', 'brute'],
  ];

  it.each(rows)('%s has the approved numbers', (id, hp, damage, accuracy, evasion, armor, speed, mp, danger, weight, threat, ch, role) => {
    const def: MonsterDef = MONSTERS.get(id);
    expect(def.stats).toEqual({ hp, damage, accuracy, evasion, armor, speed, ...(mp === undefined ? {} : { mp }) });
    expect(def.danger).toEqual({ min: danger[0], peak: danger[1], max: danger[2] });
    expect([def.weight, def.threat, def.glyph.ch, def.role, def.family]).toEqual([weight, threat, ch, role, 'family.larderkin']);
    expect(monsterCostProblems(def)).toEqual([]);
    expect(MONSTERS.all().filter((m) => m.glyph.ch === ch).map((m) => m.id)).toEqual([id]);
    expect(GREEK_PROBE).toContain(ch);
    expect(def.hint?.length ?? 0).toBeGreaterThan(10);
    expect(monsterLeavesCorpse(def)).toBe(id === 'monster.curing_hound');
  });

  it('give their abilities the approved numbers', () => {
    const hook = ABILITIES.get('ability.m_meat_hook');
    expect(hook).toMatchObject({ range: 5, mp: 2, cooldown: 6, prefer: ['farthest', 'earliest'] });
    expect(isHexAbility(hook)).toBe(true);
    expect(abilityProblems(hook)).toEqual([]);
    expect(hook.effects.map((e) => e.effect)).toEqual([
      { kind: 'pull', tiles: 3, to: 'other' },
      { kind: 'applyStatus', status: 'status.hobbled', turns: 2, to: 'other' },
    ]);
    expect(ABILITIES.get('ability.m_brine_mend')).toMatchObject({ range: 4, mp: 3, cooldown: 4 });
    expect(ABILITIES.get('ability.m_brine_mend').effects[0]?.effect).toMatchObject({ kind: 'heal', amount: 8 });
    expect(ABILITIES.get('ability.m_cold_brine')).toMatchObject({ range: 5, mp: 2, cooldown: 5 });
    expect(STATUSES.get('status.chilled').bundle.modifiers).toEqual([{ stat: 'speed', op: 'mul', value: 0.7 }]);
  });
});

describe('the engine additions', () => {
  it('validate the pull’s distance and the statuses of a trigger', () => {
    const trigger = { on: 'trigger.hit', effects: [{ kind: 'heal' as const, amount: 1 }] };
    const pull = (tiles: number) => bundleSchema.safeParse({ effects: [{ kind: 'pull', tiles }] }).success;
    expect([pull(1), pull(3), pull(4), pull(0), pull(5), pull(1.5)]).toEqual([true, true, true, false, false, false]);
    const other = (otherStatus: string[]) => bundleSchema.safeParse({ triggers: [{ ...trigger, otherStatus }] }).success;
    expect([other(['status.chilled']), other([])]).toEqual([true, false]);
    expect(MONSTER_KIND.refs?.(MONSTERS.get('monster.provisioner'))).toContainEqual({ path: 'bundle.triggers[0].otherStatus[0]', kind: 'status', id: 'status.chilled' });
  });

  it('are used by no earlier content', () => {
    const uses = (test: (m: MonsterDef) => boolean) => MONSTERS.all().filter(test).map((m) => m.id);
    expect(uses((m) => (m.bundle?.triggers ?? []).some((t) => t.otherStatus !== undefined))).toEqual(['monster.provisioner']);
    expect(uses((m) => (m.rules ?? []).some((r) => r.action.id === 'act.hold_still'))).toEqual(['monster.hanging_side']);
    const pulls = ABILITIES.all().filter((a) => a.effects.some((e) => e.effect.kind === 'pull') || (a.prefer ?? []).includes('farthest'));
    expect(pulls.map((a) => a.id)).toEqual(['ability.m_meat_hook']);
  });
});

describe('what stays hidden', () => {
  it('is all of the Larders’ own while no dungeon names it, and none once one does', () => {
    expect(hiddenWith(DUNGEONS.all()).sort()).toEqual([...HIDDEN].sort());
    expect(hiddenWith(DUNGEONS.all().map((d) => (d.id === DUNGEON_UNDERFOLD.id ? forked() : d)))).toEqual([]);
  });
});

describe('the reachability check', () => {
  it('holds the staged stratum to its fork, and says when the entry is out of date', () => {
    expect(STAGED_FORKS[DUNGEON_UNDERFOLD.id]).toEqual({ [KILNS.id]: LARDERS.id });
    expect(reachabilityProblems()).toEqual([]);
    const real = DUNGEONS.all();
    const spy = vi.spyOn(DUNGEONS, 'all').mockReturnValue(real.map((d) => (d.id === DUNGEON_UNDERFOLD.id ? forked() : d)));
    try {
      expect(reachabilityProblems()).toEqual([expect.stringContaining('STAGED_FORKS')]);
    } finally {
      spy.mockRestore();
    }
  });
});
