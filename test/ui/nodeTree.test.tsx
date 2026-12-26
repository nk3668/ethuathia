// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BUILDING_GUILD_HALL,
  BUILDING_LIBRARY,
  BUILDING_SMITHY,
  buildingNodes,
  UPGRADE_APPRAISERS_EYE,
  UPGRADE_ARTISAN_IMPLEMENTS,
  UPGRADE_BUCKET_BRIGADE,
  UPGRADE_CONTRACT_BOARD,
  UPGRADE_DISRUPTION_DRILLS,
  UPGRADE_EXPEDITION_CHARTER,
  UPGRADE_EXTRACTION_DRILLS,
  UPGRADE_FIELD_INSTRUCTORS,
  UPGRADE_FIELD_RATIONS,
  UPGRADE_FITTED_STRAPS,
  UPGRADE_GUILD_CHRONICLES,
  UPGRADE_HARDY_RECRUITS,
  UPGRADE_MEDICS_SATCHEL,
  UPGRADE_MYSTERY_CRATE,
  UPGRADE_NIGHTWATCH_NOTES,
  UPGRADE_RALLY_DRILLS,
  UPGRADE_REINFORCED_WAGON,
  UPGRADE_SCROLL_CASE,
  UPGRADE_SEASONED_CONSTITUTION,
  UPGRADE_SECOND_BERTH,
  UPGRADE_SHOCK_DOCTRINE,
  UPGRADE_SKIRMISH_TREATISE,
  UPGRADE_SMELTING_PIT,
  UPGRADE_FENLING_RECRUITMENT,
  UPGRADE_LOREKEEPER_TRAINING,
  UPGRADE_RUNEWARD_TRAINING,
  UPGRADE_MISTCALLER_TRAINING,
  UPGRADE_SECOND_CONTRACT_BOARD,
  UPGRADE_RULE_CLERK,
  UPGRADE_FIELD_GLOSSARIES,
  UPGRADE_WITHDRAWAL_CHARTS,
  UPGRADE_CAMPAIGN_LEDGERS,
  UPGRADE_FIELD_HABITS,
  UPGRADE_SCOUT_MANUALS,
  UPGRADE_MARCHING_CHARTS,
  UPGRADE_RETREAT_SIGNALS,
  UPGRADE_OPEN_RANKS,
  UPGRADE_TARGET_TREATISES,
  UPGRADE_BATTLEFIELD_DIAGRAMS,
  UPGRADE_TAILORED_ATTIRE,
  UPGRADE_TRAINING_GROUNDS,
  UPGRADE_WARDENS_COMPENDIUM,
  UPGRADE_WAYMARK_LANTERNS,
} from '../../src/content';
import { newProfile } from '../../src/meta';
import { layoutNodeTree, NODE_TREE_LINE_GAP } from '../../src/ui/kit/nodeTreeLayout';
import type { LayoutInput, NodeBox } from '../../src/ui/kit/nodeTreeLayout';
import { resetProfileStore } from '../../src/ui/stores/profileStore';
import { buildHorizontalColumns, buildHorizontalTracks, buildTierBands, connectedPath } from '../../src/ui/town/treeBands';
import { UpgradeTree } from '../../src/ui/town/UpgradeTree';

const node = (id: string, row: number, column: number, minWidth = 90) => ({ id, row, column, minWidth });

// A 4-column tier with a pick-one pair, under one node and over another.
const INPUT: LayoutInput = {
  rows: 3,
  columns: 4,
  nodes: [node('top', 1, 0, 60), node('a', 2, 0), node('b', 2, 1), node('c', 2, 2), node('d', 2, 3), node('end', 3, 0, 60)],
  edges: [
    { key: 'top>end', fromRow: 1, fromColumn: 0, toRow: 3, toColumn: 0, open: true },
    { key: 'top>a', fromRow: 1, fromColumn: 0, toRow: 2, toColumn: 0, open: false },
  ],
  orMarks: [{ key: 'b|c', row: 2, column: 2 }],
  rowHeight: 68,
  rowGap: 32,
  width: 300,
};

const box = (boxes: ReadonlyMap<string, NodeBox>, id: string): NodeBox => boxes.get(id) as NodeBox;

describe('node tree geometry (ETH-366, ETH-384)', () => {
  it('keeps one line per tier, in its columns, when unmeasured or wide enough', () => {
    for (const width of [0, 400]) {
      const { boxes, height, tiers, pickOneBoxes } = layoutNodeTree({ ...INPUT, width });
      expect(['a', 'b', 'c', 'd'].map((id) => box(boxes, id).left)).toEqual([0, 0.25, 0.5, 0.75]);
      expect(new Set(['a', 'b', 'c', 'd'].map((id) => box(boxes, id).top)).size).toBe(1);
      expect(height).toBe(3 * 68 + 2 * 32);
      expect(tiers.map((t) => t.top)).toEqual([0, 100, 200]);
      expect(pickOneBoxes).toHaveLength(1);
      expect(pickOneBoxes[0]).toMatchObject({ key: 'b|c', left: 0.25, width: 0.5 });
    }
  });

  it('wraps a tier that is too wide and keeps pick-one neighbours together', () => {
    const { boxes, tiers, orMarks, height } = layoutNodeTree(INPUT);
    // 300px holds three 90px cells, but the pair b|c moves as one: a b c / d.
    expect(box(boxes, 'b').top).toBe(box(boxes, 'c').top);
    expect(box(boxes, 'd').top).toBe(box(boxes, 'a').top + 68 + NODE_TREE_LINE_GAP);
    expect(box(boxes, 'a').width).toBeCloseTo(1 / 3);
    expect(tiers[1]?.height).toBe(2 * 68 + NODE_TREE_LINE_GAP);
    expect(height).toBe(tiers.reduce((sum, t) => sum + t.height, 0) + 2 * 32);
    expect(orMarks).toEqual([{ key: 'b|c', x: box(boxes, 'c').left, y: box(boxes, 'c').top + 34 }]);
  });

  it('never splits a pair, even where a single cell is all that fits', () => {
    const { boxes } = layoutNodeTree({ ...INPUT, width: 100 });
    expect(box(boxes, 'b').top).toBe(box(boxes, 'c').top);
  });

  it('runs lines from box to box without passing behind another node, even when unwrapped', () => {
    for (const width of [300, 400]) {
      const { boxes, edges } = layoutNodeTree({ ...INPUT, width });
      for (const edge of edges) {
        const first = edge.segments[0];
        const last = edge.segments[edge.segments.length - 1];
        const to = box(boxes, edge.key.split('>')[1] as string);
        expect(first).toMatchObject({ x1: box(boxes, 'top').left + box(boxes, 'top').width / 2, y1: 68 });
        expect(last).toMatchObject({ x2: to.left + to.width / 2, y2: to.top });
        for (const s of edge.segments) {
          for (let t = 0; t <= 1; t += 0.05) {
            const x = s.x1 + (s.x2 - s.x1) * t;
            const y = s.y1 + (s.y2 - s.y1) * t;
            const behind = [...boxes.values()].some((b) => x > b.left + 0.001 && x < b.left + b.width - 0.001 && y > b.top + 0.001 && y < b.top + 68 - 0.001);
            expect(behind).toBe(false);
          }
        }
      }
      // The long line bends around the middle row; the short one is straight when aligned (width 400) and an elbow when wrapped (width 300).
      expect(edges[0]?.segments.length).toBeGreaterThan(1);
      expect(edges[1]?.segments.length).toBe(width === 400 ? 1 : 3);
    }
  });

  it('routes diagonal unobstructed edges as 3-segment orthogonal elbows', () => {
    const { edges } = layoutNodeTree({
      rows: 2,
      columns: 3,
      nodes: [node('root', 1, 0), node('branch', 2, 2)],
      edges: [{ key: 'root>branch', fromRow: 1, fromColumn: 0, toRow: 2, toColumn: 2, open: false }],
      orMarks: [],
      rowHeight: 68,
      rowGap: 32,
      width: 600,
    });
    expect(edges[0]?.segments).toHaveLength(3);
  });
});

describe('town tier bands and connected path highlighting (ETH-384)', () => {
  it('separates standalone upgrades from chains and tags cross-band prerequisites', () => {
    const nodes = buildingNodes(BUILDING_SMITHY.id);
    const bands = buildTierBands(BUILDING_SMITHY, nodes, newProfile());
    const tierTwo = bands.find((b) => b.band === 2);
    expect(tierTwo).toBeTruthy();
    const smelting = tierTwo?.chains.find((c) => c.node.id === UPGRADE_SMELTING_PIT.id);
    expect(smelting?.crossBandReqs).toEqual([UPGRADE_REINFORCED_WAGON.id]);
    expect(tierTwo?.standalone.some((n) => n.id === UPGRADE_SMELTING_PIT.id)).toBe(false);

    // Path highlight walks both upstream and downstream for chains, and returns null for standalone nodes.
    const path = connectedPath(nodes, UPGRADE_SMELTING_PIT.id);
    expect(path?.nodes.has(UPGRADE_REINFORCED_WAGON.id)).toBe(true);
    expect(path?.edges.has(`${UPGRADE_REINFORCED_WAGON.id}>${UPGRADE_SMELTING_PIT.id}`)).toBe(true);
    expect(connectedPath(nodes, 'upgrade.stonekin_recruitment')).toBeNull();
  });

  it('groups each tier into clean independent horizontal tracks in tree order and no Choose one groups', () => {
    const profile = newProfile();

    // Guild Hall Tier I: 2 trees (Second Berth's two children, and Hardy Recruits' three).
    const ghTier1 = buildTierBands(BUILDING_GUILD_HALL, buildingNodes(BUILDING_GUILD_HALL.id), profile).find((b) => b.band === 1);
    const ghTracks1 = buildHorizontalTracks(ghTier1?.chains ?? []);
    expect(ghTracks1).toHaveLength(2);
    expect(ghTracks1[0]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_SECOND_BERTH.id],
      [UPGRADE_CONTRACT_BOARD.id, UPGRADE_FENLING_RECRUITMENT.id],
    ]);
    expect(ghTracks1[1]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_HARDY_RECRUITS.id],
      [UPGRADE_FIELD_RATIONS.id, UPGRADE_FIELD_INSTRUCTORS.id, UPGRADE_TRAINING_GROUNDS.id],
      [UPGRADE_EXTRACTION_DRILLS.id],
    ]);

    // Guild Hall Tier II: the Library Ties tree, then the Medic's Satchel tree.
    const ghTier2 = buildTierBands(BUILDING_GUILD_HALL, buildingNodes(BUILDING_GUILD_HALL.id), profile).find((b) => b.band === 2);
    const ghTracks2 = buildHorizontalTracks(ghTier2?.chains ?? []);
    expect(ghTracks2).toHaveLength(2);
    expect(ghTracks2[0]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_LOREKEEPER_TRAINING.id],
      [UPGRADE_RUNEWARD_TRAINING.id, UPGRADE_MISTCALLER_TRAINING.id],
    ]);
    expect(ghTracks2[1]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_MEDICS_SATCHEL.id],
      [UPGRADE_GUILD_CHRONICLES.id, UPGRADE_WAYMARK_LANTERNS.id, UPGRADE_SEASONED_CONSTITUTION.id],
      [UPGRADE_SECOND_CONTRACT_BOARD.id, UPGRADE_RULE_CLERK.id, UPGRADE_MYSTERY_CRATE.id],
    ]);

    // Smithy Tier I: 1 cohesive 3-column tree feeding Reinforced Wagon -> Smelting Pit.
    const smTier1 = buildTierBands(BUILDING_SMITHY, buildingNodes(BUILDING_SMITHY.id), profile).find((b) => b.band === 1);
    const smTracks1 = buildHorizontalTracks(smTier1?.chains ?? []);
    expect(smTracks1).toHaveLength(1);
    expect(smTracks1[0]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_FITTED_STRAPS.id],
      [UPGRADE_ARTISAN_IMPLEMENTS.id, UPGRADE_TAILORED_ATTIRE.id, UPGRADE_APPRAISERS_EYE.id],
      [UPGRADE_REINFORCED_WAGON.id],
    ]);

    // Library Tier II: 2 cohesive 3-column tracks (no standalone choice boxes).
    const libTier2 = buildTierBands(BUILDING_LIBRARY, buildingNodes(BUILDING_LIBRARY.id), profile).find((b) => b.band === 2);
    const libTracks2 = buildHorizontalTracks(libTier2?.chains ?? []);
    expect(libTracks2).toHaveLength(2);
    expect(libTracks2[0]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_SHOCK_DOCTRINE.id],
      [UPGRADE_WARDENS_COMPENDIUM.id, UPGRADE_FIELD_GLOSSARIES.id],
      [UPGRADE_EXPEDITION_CHARTER.id],
    ]);
    expect(libTracks2[1]?.columns.map((col) => col.map((e) => e.node.id))).toEqual([
      [UPGRADE_SKIRMISH_TREATISE.id],
      [UPGRADE_WITHDRAWAL_CHARTS.id, UPGRADE_DISRUPTION_DRILLS.id, UPGRADE_RALLY_DRILLS.id, UPGRADE_NIGHTWATCH_NOTES.id],
    ]);

    // Library Tier I: the Retreat Signals and Open Ranks trees; Warding Lore stands alone.
    const libTier1 = buildTierBands(BUILDING_LIBRARY, buildingNodes(BUILDING_LIBRARY.id), profile).find((b) => b.band === 1);
    const libTracks1 = buildHorizontalTracks(libTier1?.chains ?? []);
    expect(libTracks1.map((t) => t.columns.map((col) => col.map((e) => e.node.id)))).toEqual([
      [[UPGRADE_RETREAT_SIGNALS.id], [UPGRADE_CAMPAIGN_LEDGERS.id, UPGRADE_FIELD_HABITS.id], [UPGRADE_SCOUT_MANUALS.id, UPGRADE_MARCHING_CHARTS.id]],
      [[UPGRADE_OPEN_RANKS.id], [UPGRADE_TARGET_TREATISES.id, UPGRADE_BATTLEFIELD_DIAGRAMS.id]],
    ]);
    // Each leaf takes its own row and a parent spans its children's rows, so no subtrees share one.
    expect(libTracks1[0]?.places.get(UPGRADE_RETREAT_SIGNALS.id)).toEqual({ depth: 0, row: 0, span: 3 });
    expect(libTracks1[0]?.places.get(UPGRADE_CAMPAIGN_LEDGERS.id)).toEqual({ depth: 1, row: 0, span: 2 });
    expect(libTracks1[0]?.places.get(UPGRADE_FIELD_HABITS.id)).toEqual({ depth: 1, row: 2, span: 1 });

    const ghTier3 = buildTierBands(BUILDING_GUILD_HALL, buildingNodes(BUILDING_GUILD_HALL.id), profile).find((b) => b.band === 3);
    expect(buildHorizontalColumns(ghTier3?.chains ?? []).map((col) => col.map((e) => e.node.id))).toEqual([
      ['upgrade.charter_premiums'],
      ['upgrade.company_standards', 'upgrade.deep_seminars'],
      ['upgrade.third_contract_board', 'upgrade.council_of_habits'],
    ]);

    // Smithy Tier II orders Scroll Case's children above Bucket Brigade's children in depth 2.
    const smTier2 = buildTierBands(BUILDING_SMITHY, buildingNodes(BUILDING_SMITHY.id), profile).find((b) => b.band === 2);
    const smCols = buildHorizontalColumns(smTier2?.chains ?? []);
    const depth1Ids = (smCols[1] ?? []).map((entry) => entry.node.id);
    const depth2Ids = (smCols[2] ?? []).map((entry) => entry.node.id);
    const scrollIdx = depth1Ids.indexOf(UPGRADE_SCROLL_CASE.id);
    const bucketIdx = depth1Ids.indexOf(UPGRADE_BUCKET_BRIGADE.id);
    expect(scrollIdx).toBeGreaterThanOrEqual(0);
    expect(bucketIdx).toBeGreaterThan(scrollIdx);
    const firstScrollChild = depth2Ids.indexOf('upgrade.assayers_ledger');
    const firstBucketChild = depth2Ids.indexOf('upgrade.party_stash');
    expect(firstScrollChild).toBeLessThan(firstBucketChild);
  });
});

describe('town tree nodes (ETH-366, ETH-384)', () => {
  afterEach(() => {
    cleanup();
    resetProfileStore();
  });

  it('draws every full name with no Choose one groups or floating "or" pills', async () => {
    const user = userEvent.setup();
    render(<UpgradeTree buildingId="building.guild_hall" />);
    for (const btn of screen.getAllByRole('button', { name: /Preview/ })) await user.click(btn);
    const tree = within(screen.getByRole('list', { name: 'Upgrades' }));
    const buttons = tree.getAllByRole('button').filter((b) => b.hasAttribute('data-status'));
    const nodes = buildingNodes('building.guild_hall');
    expect(buttons).toHaveLength(nodes.length);
    const renderedNames = new Set(buttons.map((b) => b.firstElementChild?.textContent));
    for (const n of nodes) expect(renderedNames.has(n.name)).toBe(true);
    const hardy = tree.getByRole('button', { name: /Hardy Recruits/ });
    expect(hardy.textContent).toContain('0/5');
    expect(hardy.textContent).toContain('Renown');
    expect(hardy.textContent).toMatch(/\(.+\)/);
    expect(tree.queryAllByRole('group', { name: 'Choose one upgrade' })).toHaveLength(0);
    expect(tree.queryByText('Choose one')).toBeNull();
    expect(tree.queryByText('or')).toBeNull();
  });
});
