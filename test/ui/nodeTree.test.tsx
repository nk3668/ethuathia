// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildingNodes } from '../../src/content';
import { layoutNodeTree, NODE_TREE_LINE_GAP } from '../../src/ui/kit/nodeTreeLayout';
import type { LayoutInput, NodeBox } from '../../src/ui/kit/nodeTreeLayout';
import { resetProfileStore } from '../../src/ui/stores/profileStore';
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

describe('node tree geometry (ETH-366)', () => {
  it('keeps one line per tier, in its columns, when unmeasured or wide enough', () => {
    for (const width of [0, 400]) {
      const { boxes, height, tiers } = layoutNodeTree({ ...INPUT, width });
      expect(['a', 'b', 'c', 'd'].map((id) => box(boxes, id).left)).toEqual([0, 0.25, 0.5, 0.75]);
      expect(new Set(['a', 'b', 'c', 'd'].map((id) => box(boxes, id).top)).size).toBe(1);
      expect(height).toBe(3 * 68 + 2 * 32);
      expect(tiers.map((t) => t.top)).toEqual([0, 100, 200]);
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

  it('runs lines from box to box without passing behind another node', () => {
    const { boxes, edges } = layoutNodeTree(INPUT);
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
    // The long line has to bend around the wrapped tier; the short one stays straight.
    expect(edges[0]?.segments.length).toBeGreaterThan(1);
    expect(edges[1]?.segments.length).toBe(1);
  });
});

describe('town tree nodes (ETH-366)', () => {
  afterEach(() => {
    cleanup();
    resetProfileStore();
  });

  it('draws every full name, with cost, rank and status still there', () => {
    render(<UpgradeTree buildingId="building.guild_hall" />);
    const tree = within(screen.getByRole('list', { name: 'Upgrades' }));
    const buttons = tree.getAllByRole('button');
    const nodes = buildingNodes('building.guild_hall');
    expect(buttons).toHaveLength(nodes.length);
    nodes.forEach((n, i) => {
      expect(within(buttons[i] as HTMLElement).getByText(n.name)).toBeTruthy();
    });
    const hardy = tree.getByRole('button', { name: /Hardy Recruits/ });
    expect(hardy.textContent).toContain('0/5');
    expect(hardy.textContent).toContain('Renown');
    expect(hardy.textContent).toMatch(/\(.+\)/);
  });
});
