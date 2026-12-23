/**
 * Talent tree sub-row ordering and obstacle-aware orthogonal routing (ETH-384):
 * verifies clean parent-child ordering and mathematically proves ZERO routed arrows pass through
 * the interior of any non-endpoint card across all 18 shipped talent trees.
 */
import { describe, expect, it } from 'vitest';
import { TALENT_TREES, treeTalents } from '../../src/content';
import {
  orderTierSubRows,
  pathCrossesBox,
  routeTalentEdges,
} from '../../src/ui/prepare/components/talentTreeLayout';
import type { RawTalentEdge, RectBox } from '../../src/ui/prepare/components/talentTreeLayout';

function synthesizeRects(treeId: string, gutterOffset = 34): Map<string, RectBox> {
  const nodes = treeTalents(treeId);
  const maxRow = Math.max(...nodes.map((n) => n.row));
  const rects = new Map<string, RectBox>();
  const cardW = 160;
  const cardH = 88;
  const colGap = 16;
  const subRowTopPad = 24;
  const bandPadY = 16;
  const bandGap = 24;
  const choiceGap = 16;

  let y = 16;
  for (let row = 1; row <= maxRow; row++) {
    const subRows = orderTierSubRows(nodes, row);
    y += 28; // tier header
    for (const subRow of subRows) {
      y += subRowTopPad;
      let x = gutterOffset + 12;
      for (const item of subRow) {
        if (item.kind === 'single') {
          rects.set(item.node.id, {
            left: x,
            right: x + cardW,
            top: y,
            bottom: y + cardH,
            midX: x + cardW / 2,
            midY: y + cardH / 2,
          });
          x += cardW + colGap;
        } else {
          let cx = x + 12;
          for (const n of item.nodes) {
            rects.set(n.id, {
              left: cx + 16,
              right: cx + 16 + cardW,
              top: y + 18,
              bottom: y + 18 + cardH,
              midX: cx + 16 + cardW / 2,
              midY: y + 18 + cardH / 2,
            });
            cx += 16 + cardW + choiceGap;
          }
          x = cx + colGap;
        }
      }
      y += cardH + 24;
    }
    y += bandPadY + bandGap;
  }
  return rects;
}

describe('talentTreeLayout (ETH-384)', () => {
  it('reorders Reaver / Carnage tiers for adjacent same-row links, column affinity, and clean Tier III sub-rows', () => {
    const nodes = treeTalents('talent_tree.reaver_carnage');
    const names = (row: number) =>
      orderTierSubRows(nodes, row).map((sr) =>
        sr.map((item) => (item.kind === 'single' ? item.node.name : `[${item.nodes.map((n) => n.name).join(' / ')}]`)),
      );

    expect(names(1)).toEqual([['Rend', 'Serrated Edge', 'Brute Force']]);
    expect(names(2)[0]?.[0]).toBe('Deep Wounds');
    expect(names(3)).toEqual([['[Wide Arc / Bite Deep]'], ['Execute', 'Hardened']]);
    expect(names(4)).toEqual([['Relentless', 'Headsman', 'Carver']]);
  });

  it('routes every dependency edge across all 18 shipped talent trees with zero card crossings', () => {
    const trees = TALENT_TREES.all();
    expect(trees.length).toBeGreaterThanOrEqual(18);

    for (const tree of trees) {
      const nodes = treeTalents(tree.id);
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const rawEdges: RawTalentEdge[] = nodes.flatMap((n) =>
        (n.requires ?? [])
          .filter((reqId) => byId.has(reqId))
          .map((reqId) => ({
            key: `${reqId}>${n.id}`,
            fromId: reqId,
            toId: n.id,
            fromRow: byId.get(reqId)?.row ?? 1,
            toRow: n.row,
            open: false,
          })),
      );
      const pass1 = routeTalentEdges(rawEdges, synthesizeRects(tree.id, 44));
      const rects = synthesizeRects(tree.id, pass1.gutterWidth);
      const routed = routeTalentEdges(rawEdges, rects);

      for (const edge of routed.edges) {
        const [fromId, toId] = edge.key.split('>') as [string, string];
        for (const [id, box] of rects) {
          if (id === fromId || id === toId) continue;
          expect(
            pathCrossesBox(edge.d, box),
            `${tree.id}: edge ${edge.key} crossed card ${id} (d="${edge.d}")`,
          ).toBe(false);
        }
      }
    }
  });
});
