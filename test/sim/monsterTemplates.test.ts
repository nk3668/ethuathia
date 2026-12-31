/**
 * Monster templates and overlays (ETH-117), on a hand-built room with fixed seeds: templated stats
 * with credited tooltip parts, names, threat, template bundles and role changes, a profile-style
 * overlay with a name and a carried item, generation with `templateChance`, Codex discoveries
 * and a save/load round-trip.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import {
  ABILITIES,
  CASTER_RULES,
  FLOOR_HALLS,
  isCleanseAbility,
  isHatchAbility,
  isHealAbility,
  isOffenceAbility,
  isSpurAbility,
  isWardAbility,
  isZoneAbility,
  MONSTER_TEMPLATE_KIND,
  MONSTER_TEMPLATES,
  monsterRules,
  MONSTERS,
  SUPPORT_SPELL_ACTIONS,
  TEMPLATE_HEXSPITTING,
  TEMPLATE_SWIFT,
  templateFits,
} from '../../src/content';
import type { AbilityDef, FloorTypeDef } from '../../src/content';
import {
  checkGame,
  checkInvariants,
  createRun,
  deathPredicate,
  deserialize,
  discoveriesOf,
  forEachBundle,
  generateFloor,
  getEntity,
  getStat,
  itemsAt,
  killActor,
  killerOf,
  monsterLootTier,
  monsterName,
  monsterThreat,
  newItem,
  planToText,
  boltOf,
  chooseRule,
  serialize,
  shownName,
  snapshot,
  spawnMonster,
  stateHash,
  statValue,
  templateMetKey,
  templatesMet,
} from '../../src/sim';
import type { ActorEntity, AiActor, MonsterOverlay, RunState, SimEvent } from '../../src/sim';
import { fireTrigger } from '../../src/sim/stats/effects';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#@........#', '#.........#', '#.........#', '###########'];

function setup(seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, depth: 1 }, seed);
  return { state, hero: getEntity(state, state.party[0] as number) as ActorEntity };
}

/** Collects emitted events (with a dummy turn) for direct calls to sim helpers. */
function collector(): { events: SimEvent[]; emit: (e: Omit<SimEvent, 'turn'>) => void } {
  const events: SimEvent[] = [];
  return { events, emit: (e) => events.push({ ...e, turn: 0 } as SimEvent) };
}

describe('template content', () => {
  it('is valid, and every template has Codex text and a name part', () => {
    expect(checkGame()).toEqual([]);
    expect(MONSTER_TEMPLATES.all().length).toBeGreaterThanOrEqual(4);
    for (const t of MONSTER_TEMPLATES.all()) {
      expect(t.description.length).toBeGreaterThan(20);
      expect(t.prefix ?? t.suffix).toBeDefined();
    }
  });

  it('rejects a caster template without a ranged ability and a template without a name part', () => {
    const base = { id: 'template.bad', name: 'Bad', description: 'Bad.', tags: [], threatMul: 1, lootTier: 0, weight: 1 };
    const caster = { ...base, prefix: 'Bad', role: 'caster' } as const;
    expect(MONSTER_TEMPLATE_KIND.check?.([caster])).toEqual([expect.stringContaining('a caster needs an ability tagged damage and ranged')]);
    expect(MONSTER_TEMPLATE_KIND.check?.([{ ...caster, abilities: ['ability.m_sour_hex'] }])).toEqual([]);
    expect(MONSTER_TEMPLATE_KIND.schema.safeParse(base).success).toBe(false);
    expect(MONSTER_TEMPLATE_KIND.schema.safeParse({ ...base, prefix: 'Bad' }).success).toBe(true);
  });
});

describe('a templated monster', () => {
  it('has the template’s stats, credited in tooltips, spawns at full HP, and is named and weighed by it', () => {
    const { state } = setup();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 2 }, { templates: ['template.hulking'] }) as ActorEntity;
    // 3 HP × 1.5 = 4.5, rounded to 5; damage 0 + 1.
    expect(statValue(state, rat, 'hp')).toBe(5);
    expect(rat.actor.hp).toBe(5);
    expect(statValue(state, rat, 'damage')).toBe(1);
    const hp = getStat(state, rat, 'hp');
    expect(hp.parts).toContainEqual({ op: 'mul', value: 1.5, source: { id: 'template.hulking', label: 'Hulking' } });
    expect(getStat(state, rat, 'damage').parts).toContainEqual({ op: 'add', value: 1, source: { id: 'template.hulking', label: 'Hulking' } });
    expect(monsterName(rat)).toBe('Hulking gloam rat');
    expect(shownName(rat)).toEqual({ name: 'Hulking gloam rat' });
    expect(monsterThreat(rat)).toBe(2);
    expect(monsterLootTier(rat)).toBe(1);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('names two templates as two prefixes and multiplies their threat', () => {
    const { state } = setup();
    const hound = spawnMonster(state, 'monster.slate_hound', 'd1', { x: 8, y: 2 }, { templates: ['template.swift', 'template.venomous'] });
    expect(monsterName(hound)).toBe('Swift venomous slate hound');
    // 4 × 1.5 × 1.5 = 9.
    expect(monsterThreat(hound)).toBe(9);
    expect(statValue(state, hound, 'speed')).toBe(Math.round(110 * 1.3));
  });

  it('carries its template’s bundle, whose hit trigger poisons the one it struck', () => {
    const { state, hero } = setup();
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 }, { templates: ['template.venomous'] });
    const sources: string[] = [];
    forEachBundle(state, rat, (_b, source, _p, label) => sources.push(`${source}:${label ?? ''}`));
    expect(sources).toEqual(['template.venomous:Venomous']);
    const { emit } = collector();
    fireTrigger(state, rat, 'trigger.hit', emit, hero.id);
    expect(hero.stats?.statuses.map((s) => [s.status, s.by?.id])).toEqual([['status.poisoned', rat.id]]);
  });

  it('fights by the role a template gives it, with the template’s powers', () => {
    const { state } = setup();
    const gnawer = spawnMonster(state, 'monster.bone_gnawer', 'd1', { x: 8, y: 2 }, { templates: ['template.hexspitting'] });
    expect(gnawer.ai?.rules.map((r) => r.action.id)).toEqual(CASTER_RULES.map((r) => r.action.id));
    expect(boltOf(gnawer)?.id).toBe('ability.m_sour_hex');
    expect(boltOf(gnawer)?.range).toBe(4);
  });

  it('refuses a malformed overlay', () => {
    const { state } = setup();
    const at = { x: 8, y: 2 };
    expect(() => spawnMonster(state, 'monster.gloam_rat', 'd1', at, { templates: ['template.nope'] })).toThrow(/unknown template/);
    expect(() =>
      spawnMonster(state, 'monster.gloam_rat', 'd1', at, { templates: ['template.swift', 'template.hulking', 'template.venomous'] }),
    ).toThrow(/at most 2/);
    expect(() => spawnMonster(state, 'monster.mossling', 'd1', at, { templates: ['template.venomous'] })).toThrow(/doesn't fit/);
    expect(() => spawnMonster(state, 'monster.gloam_rat', 'd1', at, { stats: { add: { luck: 2 } } } as unknown as MonsterOverlay)).toThrow(
      /unknown stat/,
    );
  });
});

describe('a monster whose trait changes its role (ETH-474)', () => {
  const actions = (rules: readonly { action: { id: string } }[]): string[] => rules.map((r) => r.action.id);

  /** The rows each of these carries over, in their order. */
  const KEPT: Record<string, string[]> = {
    'monster.moss_tender': ['act.mend_ally', 'act.bolster_ally'],
    'monster.gloomchanter': ['act.mend_ally', 'act.bolster_ally'],
    'monster.grave_cantor': ['act.mend_ally', 'act.bolster_ally'],
    'monster.gran_hollowmoss': ['act.mend_ally', 'act.bolster_ally'],
    'monster.dipper': ['act.ward_ally'],
    'monster.vigil_lector': ['act.ward_ally'],
    'monster.thurifer': ['act.lay_zone'],
    'monster.husk_nurse': ['act.hatch'],
    'monster.orchard_drover': ['act.bolster_ally'],
    'monster.vow_keeper': ['act.absolve_ally'],
  };

  it('keeps the rows that cast its own support spells, with their conditions, ahead of the caster rules', () => {
    for (const [id, kept] of Object.entries(KEPT)) {
      const def = MONSTERS.get(id);
      const rules = monsterRules(def, [TEMPLATE_HEXSPITTING]);
      expect(actions(rules), id).toEqual([...kept, ...actions(CASTER_RULES)]);
      expect(rules.slice(0, kept.length), id).toEqual(kept.map((action) => monsterRules(def).find((r) => r.action.id === action)));
    }
  });

  it('says in the trait’s Codex text that it keeps its own spells', () => {
    expect(TEMPLATE_HEXSPITTING.description).toContain('It still uses its own spells.');
  });

  it('gives a monster with no support spell exactly the caster rules, and leaves the rest their own', () => {
    for (const def of MONSTERS.all()) {
      if (!(def.id in KEPT) && def.role !== 'caster') expect(monsterRules(def, [TEMPLATE_HEXSPITTING]), def.id).toBe(CASTER_RULES);
      expect(monsterRules(def, [TEMPLATE_SWIFT]), def.id).toBe(monsterRules(def));
    }
  });

  it('loses no support spell under any role-changing template', () => {
    // Listed here apart from the code's own table: a spell of a new kind fails until it is named in both.
    const kinds: [string, (a: AbilityDef) => boolean][] = [
      ['act.mend_ally', isHealAbility],
      ['act.bolster_ally', isSpurAbility],
      ['act.ward_ally', isWardAbility],
      ['act.absolve_ally', isCleanseAbility],
      ['act.lay_zone', isZoneAbility],
      ['act.hatch', isHatchAbility],
    ];
    const changing = MONSTER_TEMPLATES.all().filter((t) => t.role !== undefined);
    expect(changing.length).toBeGreaterThan(0);
    for (const def of MONSTERS.all()) {
      const before = actions(monsterRules(def));
      for (const ability of (def.abilities ?? []).map((id) => ABILITIES.get(id))) {
        if (isOffenceAbility(ability)) continue;
        const cast = kinds.filter(([, is]) => is(ability)).map(([action]) => action);
        expect(cast, `${def.id}: ${ability.id} is a spell of no known kind`).not.toEqual([]);
        // A role change carries only listed actions, so a spell cast through any other would be lost.
        expect(before.some((a) => SUPPORT_SPELL_ACTIONS.get(a)?.(ability) === true), `${def.id}: no listed row casts ${ability.id}`).toBe(true);
        for (const template of changing) {
          const after = actions(monsterRules(def, [template]));
          for (const action of cast.filter((a) => before.includes(a))) expect(after, `${template.id} ${def.id} ${ability.id}`).toContain(action);
        }
      }
    }
  });

  it('keeps the carried rows in front when it has a room and a group', () => {
    const { state } = setup();
    const room = { x: 1, y: 1, w: 9, h: 3 };
    const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 8, y: 2 }, { templates: ['template.hexspitting'] }, { groupId: 1, homeRoom: room });
    const ids = actions(tender.ai?.rules ?? []);
    expect(ids.slice(0, 3)).toEqual(['act.mend_ally', 'act.bolster_ally', 'act.fall_back']);
    expect(ids.slice(-2)).toEqual(['act.pursue_alert', 'act.tether_wander']);
  });

  it('mends a hurt ally as a Hexspitting healer, and spits its hex with nobody to help', () => {
    const spawn = (kinAt?: { x: number; y: number }) => {
      const { state, hero } = setup(5);
      const kin = kinAt === undefined ? undefined : (spawnMonster(state, 'monster.mossling', 'd1', kinAt) as ActorEntity);
      const tender = spawnMonster(state, 'monster.moss_tender', 'd1', { x: 4, y: 2 }, { templates: ['template.hexspitting'] }) as AiActor;
      return { state, hero, kin, tender };
    };
    const hurt = spawn({ x: 7, y: 3 });
    (hurt.kin as ActorEntity).actor.hp = 1;
    expect(chooseRule({ state: hurt.state, actor: hurt.tender })?.request).toEqual({ id: 'cast', ability: 'ability.m_moss_pack', target: hurt.kin?.id });
    const alone = spawn();
    expect(chooseRule({ state: alone.state, actor: alone.tender })?.request).toEqual({ id: 'cast', ability: 'ability.m_sour_hex', target: alone.hero.id });
  });
});

describe('a profile-style overlay', () => {
  const VELL: MonsterOverlay = {
    name: 'Vell',
    title: 'the Unbowed',
    stats: { add: { hp: 5 } },
    threatMul: 3,
    lootTier: 2,
    carries: [newItem('item.mending_draught')],
  };

  it('names the monster, credits its own stats to it, and shows it to the party by name', () => {
    const { state } = setup();
    const vell = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, VELL) as ActorEntity;
    expect(monsterName(vell)).toBe('Vell the Unbowed');
    expect(shownName(vell)).toEqual({ name: 'Vell the Unbowed', proper: true });
    expect(vell.actor.hp).toBe(8);
    expect(getStat(state, vell, 'hp').parts).toContainEqual({ op: 'add', value: 5, source: { id: 'monster.gloam_rat', label: 'Vell the Unbowed' } });
    expect(monsterThreat(vell)).toBe(3);
    expect(monsterLootTier(vell)).toBe(2);
    expect(snapshot(state).floor.actors.find((a) => a.id === vell.id)?.name).toBe('Vell the Unbowed');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('drops what it carries where it dies, and its kill weighs its threat', () => {
    const { state, hero } = setup();
    const vell = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, VELL) as ActorEntity;
    const { events, emit } = collector();
    vell.actor.hp = 0;
    killActor(state, vell, emit, { cause: hero.def, killer: hero });
    const killed = events.find((e) => e.type === 'killed');
    expect(killed).toMatchObject({ threat: 3, names: { [vell.id]: { name: 'Vell the Unbowed', proper: true } } });
    expect(events.find((e) => e.type === 'died')).toMatchObject({
      name: 'Vell the Unbowed',
      proper: true,
      drops: [{ item: 'item.mending_draught', qty: 1 }],
    });
    expect(itemsAt(state, 'd1', { x: 3, y: 1 }).map((e) => e.item.def)).toEqual(['item.mending_draught']);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('is named as the killer of an adventurer it strikes down', () => {
    const { state, hero } = setup();
    const vell = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 2, y: 1 }, VELL);
    const { events, emit } = collector();
    hero.actor.hp = 0;
    killActor(state, hero, emit, { cause: vell.def, killer: vell });
    const killer = killerOf(state, hero, events, 0);
    expect(killer).toMatchObject({ kind: 'monster', name: 'Vell the Unbowed', proper: true });
    expect(deathPredicate(killer)).toBe('was slain by Vell the Unbowed');
  });

  it('survives a save and load', () => {
    const { state } = setup();
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 3, y: 1 }, VELL);
    spawnMonster(state, 'monster.slate_hound', 'd1', { x: 6, y: 2 }, { templates: ['template.swift'] });
    const loaded = deserialize(serialize(state));
    expect(stateHash(loaded)).toBe(stateHash(state));
    const names = Object.values(loaded.entities)
      .filter((e) => e.monster !== undefined)
      .map(monsterName);
    expect(names).toEqual(['Vell the Unbowed', 'Swift slate hound']);
    expect(checkInvariants(loaded)).toEqual([]);
  });
});

describe('generation', () => {
  const halls = (templateChance?: number): FloorTypeDef => ({
    ...FLOOR_HALLS,
    steps: FLOOR_HALLS.steps.map((s) =>
      s.step === 'gen.monsters' ? { step: 'gen.monsters', params: { base: 6, ...(templateChance === undefined ? {} : { templateChance }) } } : s,
    ),
  });

  it('leaves floors as they were without templateChance', () => {
    const plain = generateFloor(halls(), Rng.seeded(7, 'dungeon'), { depth: 4 });
    const zero = generateFloor(halls(0), Rng.seeded(7, 'dungeon'), { depth: 4 });
    expect(planToText(zero)).toEqual(planToText(plain));
    expect(zero.spawns).toEqual(plain.spawns);
    expect(plain.spawns?.every((s) => s.monster?.overlay === undefined)).toBe(true);
  });

  it('puts one or two fitting templates on monsters when asked, at full HP', () => {
    const plan = generateFloor(halls(1), Rng.seeded(7, 'dungeon'), { depth: 4 });
    expect(plan.spawns?.length).toBeGreaterThan(0);
    for (const s of plan.spawns ?? []) {
      const templates = s.monster?.overlay?.templates ?? [];
      expect(templates.length).toBeGreaterThanOrEqual(1);
      expect(templates.length).toBeLessThanOrEqual(2);
      for (const t of templates) expect(templateFits(MONSTER_TEMPLATES.get(t), MONSTERS.get(s.def))).toBe(true);
    }
  });
});

describe('Codex', () => {
  it('discovers a sighted monster’s templates and records them as met on its kind', () => {
    const found = discoveriesOf({
      type: 'monsterSighted',
      turn: 1,
      actor: 1,
      monster: 2,
      def: 'monster.gloam_rat',
      floor: 'd1',
      pos: { x: 1, y: 1 },
      templates: ['template.swift'],
    });
    expect(found).toEqual([
      { id: 'monster.gloam_rat', mark: 'seen' },
      { id: 'family.vermin', mark: 'seen' },
      { id: 'template.swift', mark: 'seen' },
      { id: templateMetKey('monster.gloam_rat', 'template.swift'), mark: 'seen' },
    ]);
    const discovered = Object.fromEntries(found.map((d) => [d.id, [d.mark]]));
    expect(templatesMet(discovered, 'monster.gloam_rat').map((t) => t.id)).toEqual(['template.swift']);
    expect(templatesMet(discovered, 'monster.slate_hound')).toEqual([]);
  });
});
