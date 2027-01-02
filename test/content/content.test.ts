import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Registry } from '../../src/core';
import type { Def } from '../../src/core';
import {
  CLASS_KIND,
  CLASSES,
  checkContent,
  checkDefHints,
  checkKinds,
  ContentError,
  CONTENT_KINDS,
  FEATURE_KIND,
  FEATURES,
  FLOOR_TYPE_KIND,
  findDef,
  findGlyph,
  GEAR_TYPE_INFO,
  gearTypeProblems,
  HINT_REQUIRED_KINDS,
  RACE_KIND,
  RACES,
  TERRAIN,
  TERRAIN_KIND,
  validateContent,
  ATTRIBUTE_KIND,
  BONUS_SECTIONS,
} from '../../src/content';
import type { ClassDef, ContentKind, FeatureDef, FloorTypeDef, RaceDef, TerrainDef } from '../../src/content';

/** A fresh registry of `kind`'s name holding `defs` (cast: malformed defs are the point). */
function withDefs<T extends Def>(kind: ContentKind<T>, defs: unknown[]): ContentKind<T> {
  const registry = new Registry<T>(kind.registry.kind);
  for (const def of defs) registry.register(def as T);
  return { ...kind, registry };
}

const vanguard: ClassDef = { id: 'class.test', name: 'Test', description: 'A test class.', tags: [], attributes: { brawn: 10, finesse: 10, wits: 10, grit: 10 }, growth: { grit: { min: 1, max: 1 } }, proficiencies: ['blade'] };
const generationSteps = { kind: 'generation step', has: (id: string) => id === 'gen.rooms' };

describe('shipped content', () => {
  it('passes validation, with floor types checked against a generation step registry', () => {
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'section builder', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
  });

  it('defines the terrain and features M0 draws, each with a glyph', () => {
    expect(TERRAIN.all().map((d) => d.id)).toEqual(['terrain.wall', 'terrain.floor', 'terrain.deep_water', 'terrain.fire_vent', 'terrain.spore_bed']);
    // Each bonus section type brings a gate of its own.
    const gates = new Set(BONUS_SECTIONS.all().map((d) => d.gate));
    expect(FEATURES.all().map((d) => d.id).filter((id) => !gates.has(id))).toEqual([
      'feature.door',
      'feature.stairs_up',
      'feature.stairs_down',
      'feature.collapsed_stairs',
      'feature.fountain',
      'feature.cache',
      'feature.corpse',
      'feature.companion',
      'feature.ground_zone',
      // Mid-run cursed modifiers (ETH-105).
      'feature.black_well',
      'feature.cracked_mirror',
      'feature.latching_arch',
      'feature.mourning_censer',
      'feature.gilded_scales',
      'feature.snuffed_lantern',
      'feature.rusted_handbell',
      'feature.willow_curtain',
      'feature.grove_keepers',
      'feature.vault_chest',
      'feature.silent_bell',
      'feature.casting_mould',
      'feature.survey_notes',
      'feature.challenge_stone',
      'feature.ever_burning_brazier',
      'feature.quench_anvil',
      // The bounty givers (ETH-030).
      'feature.captive_cage',
      'feature.leaning_shrine',
      'feature.last_letter',
    ]);
    for (const def of [...TERRAIN.all(), ...FEATURES.all()]) expect([...def.glyph.ch]).toHaveLength(1);
  });

  it('defines the starter classes and races', () => {
    expect(CLASSES.all().map((d) => d.id)).toEqual(['class.vanguard', 'class.outrider', 'class.lorekeeper', 'class.reaver', 'class.runeward', 'class.mistcaller']);
    expect(RACES.all().map((d) => d.id)).toEqual(['race.human', 'race.stonekin', 'race.fenling', 'race.briarfolk']);
  });

  it('gives every def a name, Codex description and (for discoverable kinds) a riddle hint', () => {
    for (const kind of CONTENT_KINDS) {
      for (const def of kind.registry.all()) {
        expect(def.name.trim(), def.id).not.toBe('');
        expect(def.description.trim().length, def.id).toBeGreaterThan(20);
        if (HINT_REQUIRED_KINDS.has(kind.registry.kind)) {
          expect(def.hint?.trim().length ?? 0, `${def.id} hint`).toBeGreaterThan(10);
        }
      }
    }
    expect(checkDefHints([withDefs(CLASS_KIND, [vanguard])])).toEqual([
      'class "class.test": hint: must not be empty',
    ]);
  });
});

describe('gear types (ETH-208)', () => {
  it('has a range or two hands only on main-hand weapons, and a positive whole range', () => {
    expect(gearTypeProblems()).toEqual([]);
    const ranged = Object.values(GEAR_TYPE_INFO).filter((t) => t.range !== undefined || t.twoHanded === true);
    expect(ranged.length).toBeGreaterThan(0);
    for (const t of ranged) {
      expect(t.category).toBe('weapon');
      expect(t.slots).toContain('mainHand');
    }
  });

  it('reports a ranged or two-handed type that is not a main-hand weapon, and a bad range', () => {
    const sword = GEAR_TYPE_INFO.sword;
    const problems = gearTypeProblems({
      sword,
      bowShield: { ...GEAR_TYPE_INFO.shield, range: 4 },
      ringBow: { ...GEAR_TYPE_INFO.ring, twoHanded: true },
      offHandBow: { ...sword, slots: ['offHand'], range: 3 },
      zero: { ...sword, range: 0 },
      half: { ...sword, range: 2.5 },
    });
    expect(problems).toEqual([
      'gear type "bowShield" is ranged but is not a main-hand weapon',
      'gear type "ringBow" is two-handed but is not a main-hand weapon',
      'gear type "offHandBow" is ranged but is not a main-hand weapon',
      'gear type "zero" has range 0, not a positive whole number',
      'gear type "half" has range 2.5, not a positive whole number',
    ]);
  });
});

describe('lookups', () => {
  it('find a def of any kind by id', () => {
    expect(findDef('class.vanguard')?.name).toBe('Vanguard');
    expect(findDef('feature.stairs_down')?.name).toBe('Stairs down');
    expect(findDef('floor.halls')?.name).toBe('Hewn Halls');
    expect(findDef('monster.cave_rat')).toBeUndefined();
  });

  it('find the glyph for a terrain, a feature and a feature state', () => {
    expect(findGlyph('terrain.wall')).toEqual({ ch: '#', color: '#b9c2ce' });
    expect(findGlyph('feature.stairs_up')).toEqual({ ch: '<', color: '#ffffff', bold: true });
    expect(findGlyph('feature.door.open')?.ch).toBe("'");
    expect(findGlyph('feature.door.closed')?.ch).toBe('+');
    // A state the feature doesn't list falls back to its plain glyph.
    expect(findGlyph('feature.stairs_up.lit')?.ch).toBe('<');
    expect(findGlyph('class.vanguard')).toBeUndefined();
    expect(findGlyph('monster.cave_rat')).toBeUndefined();
    expect(findGlyph('nothing')).toBeUndefined();
  });
});

describe('validation', () => {
  it('accepts well-formed defs', () => {
    expect(checkKinds([withDefs(CLASS_KIND, [vanguard])])).toEqual([]);
  });

  it('names the def and field of a malformed def', () => {
    const problems = checkKinds([withDefs(CLASS_KIND, [vanguard, { ...vanguard, id: 'class.frail', attributes: { ...vanguard.attributes, grit: 0 } }])]);
    expect(problems).toEqual(['class "class.frail": attributes.grit: must be at least 1']);
  });

  it('reports every problem in a def, with nested paths', () => {
    const terrain: TerrainDef = {
      id: 'terrain.lava',
      name: '',
      description: 'Hot.',
      tags: ['Bad Tag'],
      glyph: { ch: '~~', color: 'red' },
    };
    expect(checkKinds([withDefs(TERRAIN_KIND, [terrain])])).toEqual([
      'terrain "terrain.lava": name: must not be empty',
      'terrain "terrain.lava": tags[0]: must be lowercase letters, digits and _',
      'terrain "terrain.lava": glyph.ch: must be exactly one character',
      'terrain "terrain.lava": glyph.color: must be a lowercase #rrggbb color',
    ]);
  });

  it('rejects an id outside the kind namespace, a missing field and an unknown field', () => {
    const problems = checkKinds([
      withDefs(RACE_KIND, [
        { id: 'class.human', name: 'Human', description: 'Misfiled.', tags: [], attributes: {}, speed: 100 },
        { id: 'race.slow', name: 'Slow', description: 'No speed.', tags: [], attributes: {} },
        { id: 'race.typo', name: 'Typo', description: 'Extra key.', tags: [], attributes: {}, speed: 100, sped: 1 },
      ]),
    ]);
    expect(problems).toHaveLength(3);
    expect(problems[0]).toBe('race "class.human": id: must look like "race.some_name" (lowercase, digits and _)');
    expect(problems[1]).toMatch(/^race "race\.slow": speed: /);
    expect(problems[2]).toMatch(/^race "race\.typo": \(def\): .*sped/);
  });

  it('checks class attributes are all set and whole, and race adjustments are whole and known', () => {
    const problems = checkKinds([
      withDefs(CLASS_KIND, [{ ...vanguard, id: 'class.weak', attributes: { brawn: 0, finesse: 10, wits: 1.5 } }]),
      withDefs(RACE_KIND, [{ id: 'race.odd', name: 'Odd', description: 'Odd.', tags: [], attributes: { grit: -2, luck: 1 }, speed: 100 }]),
    ]);
    expect(problems).toEqual([
      'class "class.weak": attributes.brawn: must be at least 1',
      'class "class.weak": attributes.wits: must be a whole number',
      expect.stringMatching(/^class "class\.weak": attributes\.grit: /),
      expect.stringMatching(/^race "race\.odd": attributes/),
    ]);
  });

  it('rejects unknown or duplicate race traits', () => {
    const problems = checkKinds([
      withDefs(RACE_KIND, [
        { id: 'race.dup', name: 'Dup', description: 'Dup.', tags: [], attributes: {}, speed: 100, traits: ['consumes_corpses', 'consumes_corpses'] },
        { id: 'race.bad', name: 'Bad', description: 'Bad.', tags: [], attributes: {}, speed: 100, traits: ['flies'] as never },
      ]),
    ]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('duplicate race trait');
    expect(problems[1]).toContain('traits[0]');
  });

  it('needs one attribute def per attribute key, with a matching id', () => {
    const grit = ATTRIBUTE_KIND.registry.get('attribute.grit');
    const problems = checkKinds([withDefs(ATTRIBUTE_KIND, [{ ...grit, id: 'attribute.guts' }])]);
    expect(problems).toContain('attribute "attribute.guts": id must be "attribute.grit" for key "grit"');
    expect(problems).toContain('attribute "brawn" has no def (expected "attribute.brawn")');
  });

  it('names a def without a usable id by its position', () => {
    const problems = checkKinds([withDefs(CLASS_KIND, [vanguard, { ...vanguard, id: '' }])]);
    expect(problems[0]).toMatch(/^class #2 \(no id\): id: /);
  });

  it('checks feature state glyphs', () => {
    const door: FeatureDef = {
      id: 'feature.gate',
      name: 'Gate',
      description: 'A test gate.',
      tags: [],
      glyph: { ch: '+', color: '#c08a4a' },
      states: { Open: { ch: "'", color: '#c08a4a' } },
    };
    const gate = { ...door, id: 'feature.gate2', states: { open: { ch: "'", color: '#C08A4A' } } };
    expect(checkKinds([withDefs(FEATURE_KIND, [door, gate])])).toEqual([
      'feature "feature.gate": states.Open: state names must be lowercase',
      'feature "feature.gate2": states.open.color: must be a lowercase #rrggbb color',
    ]);
  });

  it('names the def and field of a reference to an unknown id', () => {
    const floor: FloorTypeDef = {
      id: 'floor.test',
      name: 'Test floor',
      description: 'A test floor.',
      tags: [],
      size: { w: 10, h: 10 },
      steps: [{ step: 'gen.rooms' }, { step: 'gen.mazes' }],
    };
    expect(checkKinds([withDefs(FLOOR_TYPE_KIND, [floor])], [generationSteps])).toEqual([
      'floor type "floor.test": steps[1].step refers to unknown generation step "gen.mazes"',
    ]);
  });

  it('resolves references between content kinds', () => {
    interface KinDef extends Def {
      readonly race: string;
    }
    const kinKind: ContentKind<KinDef> = {
      registry: new Registry<KinDef>('kin'),
      schema: z.object({ id: z.string(), name: z.string(), description: z.string(), tags: z.array(z.string()), race: z.string() }),
      refs: (def) => [{ path: 'race', kind: 'race', id: def.race }],
    };
    const human: RaceDef = { id: 'race.human', name: 'Human', description: 'Test.', tags: [], attributes: {}, speed: 100 };
    const kin = withDefs(kinKind, [
      { id: 'kin.a', name: 'A', description: 'A', tags: [], race: 'race.human' },
      { id: 'kin.b', name: 'B', description: 'B', tags: [], race: 'race.giant' },
    ]);
    expect(checkKinds([withDefs(RACE_KIND, [human]), kin])).toEqual(['kin "kin.b": race refers to unknown race "race.giant"']);
  });

  it('reports a reference it has no registry to check against', () => {
    const floor = { ...(FLOOR_TYPE_KIND.registry.all()[0] as FloorTypeDef), id: 'floor.copy' };
    expect(checkKinds([withDefs(FLOOR_TYPE_KIND, [floor])])[0]).toBe(
      'floor type "floor.copy": steps[0].step refers to a generation step, but there is no generation step registry to check it in',
    );
  });

  it('skips the reference check for a malformed def', () => {
    const floor = { id: 'floor.bad', name: 'Bad', description: 'Bad.', tags: [], size: { w: 2, h: 10 }, steps: [{ step: 'gen.nope' }] };
    expect(checkKinds([withDefs(FLOOR_TYPE_KIND, [floor])], [generationSteps])).toEqual(['floor type "floor.bad": size.w: must be at least 3']);
  });

  it('throws a ContentError listing every problem', () => {
    expect(() => validateContent()).toThrow(ContentError); // no generation step registry given
    try {
      validateContent();
    } catch (err) {
      expect((err as ContentError).problems.length).toBeGreaterThan(0);
      expect((err as ContentError).message).toMatch(/^Content failed validation \(\d+ problems?\):\n {2}- floor type "floor\.halls": /);
    }
  });
});
