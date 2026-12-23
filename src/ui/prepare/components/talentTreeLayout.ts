/**
 * Pure sub-row ordering and obstacle-aware orthogonal SVG edge routing for Class Talent Trees
 * (ETH-384). Zero DOM/React dependencies so every shipped tree can be geometrically verified.
 */
import type { TalentDef } from '../../../content';

export type RowItem =
  | { readonly kind: 'single'; readonly node: TalentDef }
  | { readonly kind: 'choice'; readonly group: string; readonly nodes: readonly TalentDef[] };

export interface RectBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly midX: number;
  readonly midY: number;
}

export interface RawTalentEdge {
  readonly key: string;
  readonly fromId: string;
  readonly toId: string;
  readonly fromRow: number;
  readonly toRow: number;
  readonly open: boolean;
}

export interface RoutedEdge {
  readonly key: string;
  readonly d: string;
  readonly open: boolean;
  readonly gutter: boolean;
}

function itemNodes(item: RowItem): readonly TalentDef[] {
  return item.kind === 'single' ? [item.node] : item.nodes;
}

function itemMinCol(item: RowItem): number {
  return Math.min(...itemNodes(item).map((n) => n.column));
}

function groupRowItems(rowNodes: readonly TalentDef[]): RowItem[] {
  const items: RowItem[] = [];
  const seen = new Set<string>();
  const sorted = [...rowNodes].sort((a, b) => a.column - b.column);
  for (const node of sorted) {
    const g = node.exclusiveGroup;
    if (g === undefined) {
      items.push({ kind: 'single', node });
    } else if (!seen.has(g)) {
      seen.add(g);
      items.push({
        kind: 'choice',
        group: g,
        nodes: sorted.filter((n) => n.exclusiveGroup === g),
      });
    }
  }
  return items;
}

/**
 * Orders a tier row's items into one or two horizontal sub-rows so:
 * 1. Same-row dependents sit directly beside their parent (`Rend → Serrated Edge`).
 * 2. Rows mixing a `Choose one` group with single cards split into 2 clean sub-rows,
 *    putting the `Choose one` group on top when it receives incoming arrows from above
 *    (or regular cards exit to below), or on bottom when it depends on a same-row parent.
 * 3. Regular rows align children left-to-right by their earlier-row parent's horizontal order.
 */
function orderSingleRow(
  allNodes: readonly TalentDef[],
  row: number,
  earlierOrder: ReadonlyMap<string, number>,
): RowItem[][] {
  const byId = new Map(allNodes.map((n) => [n.id, n]));
  const rowNodes = allNodes.filter((n) => n.row === row);
  if (rowNodes.length === 0) return [];
  const rowIds = new Set(rowNodes.map((n) => n.id));
  const rawItems = groupRowItems(rowNodes);

  const choices = rawItems.filter((i): i is Extract<RowItem, { kind: 'choice' }> => i.kind === 'choice');
  const singles = rawItems.filter((i): i is Extract<RowItem, { kind: 'single' }> => i.kind === 'single');

  const clusterSingles = (items: RowItem[]): RowItem[] => {
    const nodeToItem = new Map<string, RowItem>();
    for (const item of items) {
      for (const n of itemNodes(item)) nodeToItem.set(n.id, item);
    }

    const parentItemOf = new Map<RowItem, RowItem>();
    for (const item of items) {
      const sameRowReqs = itemNodes(item)
        .flatMap((n) => n.requires ?? [])
        .filter((reqId) => rowIds.has(reqId) && nodeToItem.has(reqId) && nodeToItem.get(reqId) !== item);
      if (sameRowReqs.length > 0) {
        const parent = nodeToItem.get(sameRowReqs[0] as string);
        if (parent !== undefined) parentItemOf.set(item, parent);
      }
    }

    const roots = items.filter((item) => !parentItemOf.has(item));
    const childrenOf = new Map<RowItem, RowItem[]>();
    for (const [child, parent] of parentItemOf.entries()) {
      const list = childrenOf.get(parent) ?? [];
      list.push(child);
      childrenOf.set(parent, list);
    }

    const flattenCluster = (root: RowItem, visited: Set<RowItem>): RowItem[] => {
      if (visited.has(root)) return [];
      visited.add(root);
      const out: RowItem[] = [root];
      const kids = (childrenOf.get(root) ?? []).sort((a, b) => itemMinCol(a) - itemMinCol(b));
      for (const kid of kids) out.push(...flattenCluster(kid, visited));
      return out;
    };

    const affinityOf = (root: RowItem): number => {
      const cluster = flattenCluster(root, new Set());
      const reqIndices: number[] = [];
      for (const item of cluster) {
        for (const n of itemNodes(item)) {
          for (const reqId of n.requires ?? []) {
            const idx = earlierOrder.get(reqId);
            if (idx !== undefined) reqIndices.push(idx);
          }
        }
      }
      return reqIndices.length > 0 ? Math.min(...reqIndices) : Number.POSITIVE_INFINITY;
    };

    const sortedRoots = [...roots].sort((a, b) => {
      const aa = affinityOf(a);
      const ab = affinityOf(b);
      if (aa !== ab) return aa - ab;
      return itemMinCol(a) - itemMinCol(b);
    });

    const visited = new Set<RowItem>();
    const out: RowItem[] = [];
    for (const root of sortedRoots) out.push(...flattenCluster(root, visited));
    // Safety net for any cycle in malformed test data.
    for (const item of items) out.push(...flattenCluster(item, visited));
    return out;
  };

  if (choices.length > 0 && singles.length > 0) {
    const orderedSingles = clusterSingles(singles);
    const choiceHasSameRowParent = choices.some((c) =>
      c.nodes.some((n) => (n.requires ?? []).some((reqId) => rowIds.has(reqId))),
    );
    if (choiceHasSameRowParent) {
      return [orderedSingles, choices];
    }
    const choiceHasEarlierParent = choices.some((c) =>
      c.nodes.some((n) => (n.requires ?? []).some((reqId) => {
        const req = byId.get(reqId);
        return req !== undefined && req.row < row;
      })),
    );
    const singleHasPrevRowParent = singles.some((s) =>
      (s.node.requires ?? []).some((reqId) => {
        const req = byId.get(reqId);
        return req !== undefined && req.row === row - 1;
      }),
    );
    const singleHasLaterChild = singles.some((s) =>
      allNodes.some((other) => other.row > row && (other.requires ?? []).includes(s.node.id)),
    );
    if (choiceHasEarlierParent || (singleHasLaterChild && !singleHasPrevRowParent)) {
      return [choices, orderedSingles];
    }
    return [orderedSingles, choices];
  }

  return [clusterSingles(rawItems)];
}

export function orderTierSubRows(allNodes: readonly TalentDef[], row: number): RowItem[][] {
  const earlierOrder = new Map<string, number>();
  for (let r = 1; r < row; r++) {
    const subRows = orderSingleRow(allNodes, r, earlierOrder);
    let slot = 0;
    for (const sr of subRows) {
      for (const item of sr) {
        for (const n of itemNodes(item)) {
          earlierOrder.set(n.id, slot++);
        }
      }
    }
  }
  return orderSingleRow(allNodes, row, earlierOrder);
}

// ---------------------------------------------------------------------------------------------
// Obstacle-aware orthogonal SVG routing

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

function hasHorizontalObstacle(
  y: number,
  xLeft: number,
  xRight: number,
  rects: ReadonlyMap<string, RectBox>,
  ignore: ReadonlySet<string>,
): boolean {
  const lo = Math.min(xLeft, xRight) + 2;
  const hi = Math.max(xLeft, xRight) - 2;
  if (hi <= lo) return false;
  for (const [id, r] of rects) {
    if (ignore.has(id)) continue;
    if (r.right > lo && r.left < hi && r.bottom > y - 5 && r.top < y + 5) return true;
  }
  return false;
}

function hasVerticalObstacle(
  xMin: number,
  xMax: number,
  yTop: number,
  yBottom: number,
  rects: ReadonlyMap<string, RectBox>,
  ignore: ReadonlySet<string>,
): boolean {
  const loY = Math.min(yTop, yBottom) + 2;
  const hiY = Math.max(yTop, yBottom) - 2;
  if (hiY <= loY) return false;
  const loX = Math.min(xMin, xMax) - 3;
  const hiX = Math.max(xMin, xMax) + 3;
  for (const [id, r] of rects) {
    if (ignore.has(id)) continue;
    if (r.right > loX && r.left < hiX && r.bottom > loY && r.top < hiY) return true;
  }
  return false;
}

/** Builds a rounded orthogonal polyline through `pts` (consecutive segments are horizontal or vertical). */
function roundedOrthogonalPath(rawPts: readonly { readonly x: number; readonly y: number }[], maxRadius = 6): string {
  // Collapse consecutive duplicate points and collinear midpoints.
  const pts: { x: number; y: number }[] = [];
  for (const p of rawPts) {
    const prev = pts.at(-1);
    if (prev !== undefined && Math.abs(prev.x - p.x) < 0.5 && Math.abs(prev.y - p.y) < 0.5) continue;
    if (pts.length >= 2) {
      const a = pts[pts.length - 2] as { x: number; y: number };
      const b = pts[pts.length - 1] as { x: number; y: number };
      const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - p.x) < 0.5;
      const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - p.y) < 0.5;
      if (sameX || sameY) {
        b.x = p.x;
        b.y = p.y;
        continue;
      }
    }
    pts.push({ x: p.x, y: p.y });
  }
  if (pts.length === 0) return '';
  const first = pts[0] as { x: number; y: number };
  if (pts.length === 1) return `M ${round(first.x)} ${round(first.y)}`;

  let d = `M ${round(first.x)} ${round(first.y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1] as { x: number; y: number };
    const cur = pts[i] as { x: number; y: number };
    const next = pts[i + 1] as { x: number; y: number };
    const dx1 = cur.x - prev.x;
    const dy1 = cur.y - prev.y;
    const dx2 = next.x - cur.x;
    const dy2 = next.y - cur.y;
    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);
    const r = Math.min(maxRadius, len1 * 0.45, len2 * 0.45);
    if (r < 0.5) {
      d += ` L ${round(cur.x)} ${round(cur.y)}`;
    } else {
      const sx = cur.x - (dx1 / len1) * r;
      const sy = cur.y - (dy1 / len1) * r;
      const ex = cur.x + (dx2 / len2) * r;
      const ey = cur.y + (dy2 / len2) * r;
      d += ` L ${round(sx)} ${round(sy)} Q ${round(cur.x)} ${round(cur.y)} ${round(ex)} ${round(ey)}`;
    }
  }
  const last = pts[pts.length - 1] as { x: number; y: number };
  d += ` L ${round(last.x)} ${round(last.y)}`;
  return d;
}

export function routeTalentEdges(
  rawEdges: readonly RawTalentEdge[],
  rects: ReadonlyMap<string, RectBox>,
): { readonly edges: readonly RoutedEdge[]; readonly gutterWidth: number } {
  type Kind = 'horizontal' | 'sameRail' | 'down' | 'gutter';
  const classified: { edge: RawTalentEdge; from: RectBox; to: RectBox; kind: Kind }[] = [];

  for (const edge of rawEdges) {
    const from = rects.get(edge.fromId);
    const to = rects.get(edge.toId);
    if (from === undefined || to === undefined) continue;
    const ignore = new Set([edge.fromId, edge.toId]);
    const sameSubRow = Math.abs(from.midY - to.midY) < 24;
    if (sameSubRow) {
      if (to.left > from.right && !hasHorizontalObstacle(from.midY, from.right, to.left, rects, ignore)) {
        classified.push({ edge, from, to, kind: 'horizontal' });
      } else {
        classified.push({ edge, from, to, kind: 'sameRail' });
      }
    } else if (
      to.top > from.bottom &&
      edge.toRow <= edge.fromRow + 1 &&
      !hasVerticalObstacle(from.midX, to.midX, from.bottom, to.top, rects, ignore)
    ) {
      classified.push({ edge, from, to, kind: 'down' });
    } else {
      classified.push({ edge, from, to, kind: 'gutter' });
    }
  }

  // Assign gutter lanes per unique source node of gutter-routed edges.
  const gutterSources = [...new Set(classified.filter((c) => c.kind === 'gutter').map((c) => c.edge.fromId))];
  const gutterLane = new Map(gutterSources.map((id, idx) => [id, idx]));
  const gutterWidth = gutterSources.length === 0 ? 0 : 14 + gutterSources.length * 10;

  // Group downward adjacent edges by vertical corridor so shared parents share one trunk.
  const downCorridorSources = new Map<string, string[]>();
  for (const c of classified) {
    if (c.kind !== 'down') continue;
    const corrKey = `${Math.round(c.from.bottom / 20)}>${Math.round(c.to.top / 20)}`;
    const list = downCorridorSources.get(corrKey) ?? [];
    if (!list.includes(c.edge.fromId)) list.push(c.edge.fromId);
    downCorridorSources.set(corrKey, list);
  }

  // Stagger same-row top rails per target row.
  const railIndexByRow = new Map<number, number>();
  // Stagger gutter target entry rails per target top band when multiple sources enter the same sub-row.
  const entrySourcesByTop = new Map<number, string[]>();
  for (const c of classified) {
    if (c.kind !== 'gutter') continue;
    const bucket = Math.round(c.to.top / 20);
    const list = entrySourcesByTop.get(bucket) ?? [];
    if (!list.includes(c.edge.fromId)) list.push(c.edge.fromId);
    entrySourcesByTop.set(bucket, list);
  }

  const edges: RoutedEdge[] = [];
  for (const { edge, from, to, kind } of classified) {
    if (kind === 'horizontal') {
      edges.push({
        key: edge.key,
        d: `M ${round(from.right)} ${round(from.midY)} L ${round(to.left)} ${round(to.midY)}`,
        open: edge.open,
        gutter: false,
      });
      continue;
    }

    if (kind === 'sameRail') {
      const idx = railIndexByRow.get(edge.fromRow) ?? 0;
      railIndexByRow.set(edge.fromRow, idx + 1);
      const railY = Math.min(from.top, to.top) - 9 - (idx % 2) * 5;
      edges.push({
        key: edge.key,
        d: roundedOrthogonalPath([
          { x: from.midX, y: from.top },
          { x: from.midX, y: railY },
          { x: to.midX, y: railY },
          { x: to.midX, y: to.top },
        ]),
        open: edge.open,
        gutter: false,
      });
      continue;
    }

    if (kind === 'down') {
      if (Math.abs(from.midX - to.midX) < 3) {
        edges.push({
          key: edge.key,
          d: `M ${round(from.midX)} ${round(from.bottom)} L ${round(to.midX)} ${round(to.top)}`,
          open: edge.open,
          gutter: false,
        });
        continue;
      }
      const corrKey = `${Math.round(from.bottom / 20)}>${Math.round(to.top / 20)}`;
      const sources = downCorridorSources.get(corrKey) ?? [edge.fromId];
      const srcIdx = Math.max(0, sources.indexOf(edge.fromId));
      const gap = to.top - from.bottom;
      const baseBusY = from.bottom + Math.min(Math.max(10, gap * 0.45), gap - 10);
      const offset = (srcIdx - (sources.length - 1) / 2) * 6;
      const busY = Math.min(to.top - 9, Math.max(from.bottom + 8, baseBusY + offset));
      edges.push({
        key: edge.key,
        d: roundedOrthogonalPath([
          { x: from.midX, y: from.bottom },
          { x: from.midX, y: busY },
          { x: to.midX, y: busY },
          { x: to.midX, y: to.top },
        ]),
        open: edge.open,
        gutter: false,
      });
      continue;
    }

    // Gutter route: safely exit left (or up-then-left if another card sits to the left),
    // drop straight down the dedicated lane, and enter cleanly above the target card.
    const lane = gutterLane.get(edge.fromId) ?? 0;
    const gutterX = 8 + lane * 10;
    const topBucket = Math.round(to.top / 20);
    const entrySources = entrySourcesByTop.get(topBucket) ?? [edge.fromId];
    const entryIdx = Math.max(0, entrySources.indexOf(edge.fromId));
    const entryY = to.top - 9 - entryIdx * 5;
    const exitBlocked = hasHorizontalObstacle(from.midY, gutterX, from.left, rects, new Set([edge.fromId]));
    const pts = exitBlocked
      ? [
          { x: from.midX, y: from.top },
          { x: from.midX, y: from.top - 9 },
          { x: gutterX, y: from.top - 9 },
          { x: gutterX, y: entryY },
          { x: to.midX, y: entryY },
          { x: to.midX, y: to.top },
        ]
      : [
          { x: from.left, y: from.midY },
          { x: gutterX, y: from.midY },
          { x: gutterX, y: entryY },
          { x: to.midX, y: entryY },
          { x: to.midX, y: to.top },
        ];
    edges.push({
      key: edge.key,
      d: roundedOrthogonalPath(pts),
      open: edge.open,
      gutter: true,
    });
  }

  return { edges, gutterWidth };
}

/**
 * Checks whether any orthogonal line segment in an SVG path `d` passes through the strict
 * interior of `box`. Used by unit tests to guarantee zero card crossings.
 */
export function pathCrossesBox(d: string, box: RectBox, inset = 2): boolean {
  const minX = box.left + inset;
  const maxX = box.right - inset;
  const minY = box.top + inset;
  const maxY = box.bottom - inset;
  if (maxX <= minX || maxY <= minY) return false;

  const tokens = d.match(/[MLQ]|-?\d+(?:\.\d+)?/g) ?? [];
  let i = 0;
  let cx = 0;
  let cy = 0;
  const segHits = (x1: number, y1: number, x2: number, y2: number): boolean => {
    const sx1 = Math.min(x1, x2);
    const sx2 = Math.max(x1, x2);
    const sy1 = Math.min(y1, y2);
    const sy2 = Math.max(y1, y2);
    return sx2 > minX && sx1 < maxX && sy2 > minY && sy1 < maxY;
  };
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M') {
      cx = Number(tokens[i++]);
      cy = Number(tokens[i++]);
    } else if (cmd === 'L') {
      const nx = Number(tokens[i++]);
      const ny = Number(tokens[i++]);
      if (segHits(cx, cy, nx, ny)) return true;
      cx = nx;
      cy = ny;
    } else if (cmd === 'Q') {
      const qx = Number(tokens[i++]);
      const qy = Number(tokens[i++]);
      const nx = Number(tokens[i++]);
      const ny = Number(tokens[i++]);
      if (segHits(cx, cy, qx, qy) || segHits(qx, qy, nx, ny)) return true;
      cx = nx;
      cy = ny;
    }
  }
  return false;
}
