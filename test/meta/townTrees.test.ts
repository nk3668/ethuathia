/**
 * The Town trees as drawn since ETH-384: who hangs under whom in each building, and what happens to a
 * save that owns an upgrade whose parent was added after it was bought.
 */
import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingNodes, tierBand } from '../../src/content';
import { canPurchase, decodeSave, encodeSave, newProfile, nodeStatus, purchase, rankOf, resetPlan, resetTree } from '../../src/meta';
import type { Profile } from '../../src/meta';

const tree = (buildingId: string): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  for (const node of buildingNodes(buildingId)) {
    for (const parent of node.requires) (out[parent.slice('upgrade.'.length)] ??= []).push(node.id.slice('upgrade.'.length));
  }
  for (const children of Object.values(out)) children.sort();
  return out;
};

describe('Town tree links', () => {
  it('branches the Guild Hall', () => {
    expect(tree('building.guild_hall')).toEqual({
      second_berth: ['contract_board', 'fenling_recruitment'],
      hardy_recruits: ['field_instructors', 'field_rations', 'training_grounds'],
      field_rations: ['extraction_drills'],
      lorekeeper_training: ['mistcaller_training', 'runeward_training'],
      medics_satchel: ['guild_chronicles', 'seasoned_constitution', 'waymark_lanterns'],
      guild_chronicles: ['rule_clerk', 'second_contract_board'],
      seasoned_constitution: ['mystery_crate'],
      charter_premiums: ['company_standards', 'deep_seminars'],
      company_standards: ['third_contract_board'],
      deep_seminars: ['council_of_habits'],
    });
  });

  it('branches the Library', () => {
    expect(tree('building.library')).toEqual({
      retreat_signals: ['campaign_ledgers', 'field_habits'],
      campaign_ledgers: ['marching_charts', 'scout_manuals'],
      open_ranks: ['battlefield_diagrams', 'target_treatises'],
      shock_doctrine: ['field_glossaries', 'wardens_compendium'],
      wardens_compendium: ['expedition_charter'],
      skirmish_treatise: ['disruption_drills', 'nightwatch_notes', 'rally_drills', 'withdrawal_charts'],
    });
  });

  // The graph draws one parent a node (`layoutTree`); a second in the same band could cross lines.
  it('gives no node more than one prerequisite within its own tier band', () => {
    for (const building of BUILDINGS.all()) {
      const nodes = buildingNodes(building.id);
      const bandOf = new Map(nodes.map((n) => [n.id, tierBand(building, n.tier)]));
      for (const node of nodes) {
        const inBand = node.requires.filter((id) => bandOf.get(id) === bandOf.get(node.id));
        expect(inBand.length, node.id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has no pick-one groups in any of them', () => {
    for (const id of ['building.guild_hall', 'building.library', 'building.smithy']) {
      expect(buildingNodes(id).filter((n) => n.exclusiveGroup !== undefined)).toEqual([]);
    }
  });
});

describe('an upgrade owned without its parent', () => {
  const DRILLS = 'upgrade.extraction_drills';
  // Extraction Drills rank 1 bought before Field Rations was its parent.
  const oldSave = (): Profile => {
    const base = newProfile();
    const profile: Profile = {
      ...base,
      currencies: { ...base.currencies, renown: 100_000 },
      upgrades: { owned: [DRILLS], ranks: {} },
    };
    const loaded = decodeSave(encodeSave(profile, 1));
    if (!loaded.ok) throw new Error(loaded.error);
    return loaded.profile;
  };

  it('can still be ranked up', () => {
    expect(nodeStatus(oldSave(), DRILLS)).toBe('available');
    expect(rankOf(purchase(oldSave(), DRILLS), DRILLS)).toBe(2);
  });

  it('still needs the parent for a first rank', () => {
    const fresh = { ...oldSave(), upgrades: { owned: [], ranks: {} } };
    expect(canPurchase(fresh, DRILLS)).toMatchObject({ ok: false, status: 'locked', missing: ['upgrade.field_rations'] });
  });

  it('is refunded in full by a tree reset', () => {
    const ranked = purchase(oldSave(), DRILLS);
    const plan = resetPlan(ranked, 'building.guild_hall');
    expect(plan?.removed).toEqual([DRILLS]);
    expect(plan?.refund.renown).toBe(660 + 990);
    expect(resetTree(ranked, 'building.guild_hall').upgrades).toEqual({ owned: [], ranks: {} });
  });
});
