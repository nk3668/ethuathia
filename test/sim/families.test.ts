/**
 * Monster families (ETH-042): every monster has a known family, every family has a member, a
 * family key never collides with a tag, an ecology can allow, deny and weight families like tags,
 * and with no family in an ecology the spawn weights are what they were.
 */
import { describe, expect, it } from 'vitest';
import { FAMILIES, familyKey, MONSTER_KIND, monsterKey, MONSTERS, monsterTagProblems } from '../../src/content';
import type { DungeonEcology } from '../../src/content';
import { monsterWeightAt, monstersForDanger } from '../../src/sim';

describe('families content', () => {
  it('every monster names a registered family and every family has a member', () => {
    for (const m of MONSTERS.all()) expect(FAMILIES.has(m.family), `${m.id} -> ${m.family}`).toBe(true);
    for (const f of FAMILIES.all()) expect(MONSTERS.all().some((m) => m.family === f.id), `${f.id} is empty`).toBe(true);
  });

  it('reports an unknown family and a family key used as a tag', () => {
    const rat = MONSTERS.get('monster.gloam_rat');
    expect(MONSTER_KIND.refs?.({ ...rat, family: 'family.nope' })).toContainEqual({ path: 'family', kind: 'family', id: 'family.nope' });
    expect(MONSTER_KIND.check?.([{ ...rat, tags: ['beast', 'vermin'] }])).toEqual([expect.stringContaining('also a family key')]);
    expect(monsterTagProblems(['beast'])).toEqual([]);
  });

  it('no monster tag equals a family key', () => {
    const keys = FAMILIES.all().map((f) => familyKey(f.id));
    for (const m of MONSTERS.all()) for (const t of m.tags) expect(keys, `${m.id} tag ${t}`).not.toContain(t);
  });
});

describe('families in an ecology', () => {
  const danger = 4;

  it('a weight of 0 removes a family, allowTags keeps only it, a weight above 1 favors it', () => {
    const base = monstersForDanger(danger);
    expect(base.some((m) => m.family === 'family.vermin')).toBe(true);
    const without = monstersForDanger(danger, { tagWeights: { vermin: 0 } });
    expect(without.some((m) => m.family === 'family.vermin')).toBe(false);
    expect(without.length).toBeLessThan(base.length);
    const only = monstersForDanger(danger, { allowTags: ['vermin'] });
    expect(only.length).toBeGreaterThan(0);
    expect(only.every((m) => m.family === 'family.vermin')).toBe(true);
    const denied = monstersForDanger(danger, { denyTags: ['vermin', 'fungi'] });
    expect(denied.some((m) => m.family === 'family.vermin' || m.family === 'family.fungi')).toBe(false);
    const gnawer = MONSTERS.get('monster.bone_gnawer');
    expect(monsterWeightAt(gnawer, danger, { tagWeights: { vermin: 3 } })).toBeCloseTo(monsterWeightAt(gnawer, danger) * 3);
  });

  it('a family weight combines with a tag weight', () => {
    const gnawer = MONSTERS.get('monster.bone_gnawer');
    const ecology: DungeonEcology = { tagWeights: { vermin: 2, beast: 3 } };
    expect(monsterWeightAt(gnawer, danger, ecology)).toBeCloseTo(monsterWeightAt(gnawer, danger) * 6);
  });

  it('with no family in an ecology, weights equal the plain ones for every monster and Danger', () => {
    const tagsOnly: DungeonEcology = { tagWeights: { beast: 1.5, undead: 0.5 }, denyTags: ['zzz'] };
    for (let d = 1; d <= 20; d++) {
      for (const m of MONSTERS.all()) {
        const mul = m.tags.reduce((x, t) => x * (tagsOnly.tagWeights?.[t] ?? 1), 1);
        expect(monsterWeightAt(m, d, tagsOnly)).toBeCloseTo(monsterWeightAt(m, d) * mul, 10);
      }
    }
  });
});

describe('monster ids as ecology keys (ETH-235)', () => {
  const danger = 4;
  const gnawer = MONSTERS.get('monster.bone_gnawer');

  it('a monster key is its id without the prefix, and never equals a family key or a tag', () => {
    expect(monsterKey('monster.bone_gnawer')).toBe('bone_gnawer');
    const taken = new Set([...FAMILIES.all().map((f) => familyKey(f.id)), ...MONSTERS.all().flatMap((m) => m.tags)]);
    for (const m of MONSTERS.all()) expect(taken.has(monsterKey(m.id)), m.id).toBe(false);
  });

  it('a monster key can be allowed, denied and weighted', () => {
    expect(monstersForDanger(danger, { allowTags: ['bone_gnawer'] }).map((m) => m.id)).toEqual(['monster.bone_gnawer']);
    expect(monstersForDanger(danger, { denyTags: ['bone_gnawer'] }).some((m) => m.id === gnawer.id)).toBe(false);
    expect(monsterWeightAt(gnawer, danger, { tagWeights: { bone_gnawer: 0 } })).toBe(0);
  });

  it("a monster's own key replaces its family and tag weights, and other monsters keep theirs", () => {
    const plain = monsterWeightAt(gnawer, danger);
    const ecology: DungeonEcology = { tagWeights: { vermin: 0, beast: 5, bone_gnawer: 0.3 } };
    expect(monsterWeightAt(gnawer, danger, ecology)).toBeCloseTo(plain * 0.3);
    const rat = MONSTERS.get('monster.gloam_rat');
    expect(monsterWeightAt(rat, danger, ecology)).toBe(0);
  });
});
