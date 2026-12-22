/**
 * Geometry for `NodeTree` (ETH-366). Every node box, prerequisite line, "or" mark and tier
 * divider comes from here, so they always agree. A tier whose nodes are too wide to sit side
 * by side wraps onto further lines, keeping pick-one neighbours together. Horizontal values
 * are fractions of the graph width, vertical ones pixels.
 */

/** Space between the lines of one wrapped tier; lines to a node further down bend through it. */
export const NODE_TREE_LINE_GAP = 8;

export interface LayoutNode {
  readonly id: string;
  readonly row: number;
  readonly column: number;
  /** The narrowest the cell can be without breaking a word; 0 if not measured. */
  readonly minWidth: number;
}

export interface LayoutInput {
  readonly rows: number;
  readonly columns: number;
  readonly nodes: readonly LayoutNode[];
  readonly edges: readonly { key: string; fromRow: number; fromColumn: number; toRow: number; toColumn: number; open: boolean }[];
  readonly orMarks: readonly { key: string; row: number; column: number }[];
  readonly rowHeight: number;
  readonly rowGap: number;
  /** The graph's width in pixels; 0 (not measured) keeps every tier on one line. */
  readonly width: number;
}

export interface NodeBox {
  readonly left: number;
  readonly width: number;
  readonly top: number;
}

export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface NodeTreeGeometry {
  readonly height: number;
  readonly tiers: readonly { top: number; height: number }[];
  readonly boxes: ReadonlyMap<string, NodeBox>;
  readonly edges: readonly { key: string; open: boolean; segments: readonly Segment[] }[];
  readonly orMarks: readonly { key: string; x: number; y: number }[];
}

/** One tier's nodes as runs that must stay on the same line (pick-one neighbours). */
function units(tier: readonly LayoutNode[], joined: ReadonlySet<number>): LayoutNode[][] {
  const out: LayoutNode[][] = [];
  let previous: LayoutNode | undefined;
  for (const node of [...tier].sort((a, b) => a.column - b.column)) {
    const last = out[out.length - 1];
    if (last !== undefined && previous !== undefined && joined.has(node.column) && previous.column === node.column - 1) last.push(node);
    else out.push([node]);
    previous = node;
  }
  return out;
}

/** How many cells a line of this tier holds: the most (up to `columns`) that are all wide enough. */
function cellsPerLine(tier: readonly LayoutNode[], groups: readonly LayoutNode[][], columns: number, width: number): number {
  if (width <= 0) return columns;
  const need = Math.max(0, ...tier.map((n) => n.minWidth));
  const floor = Math.max(1, ...groups.map((g) => g.length));
  let cells = columns;
  while (cells > floor && width / cells < need) cells -= 1;
  return cells;
}

export function layoutNodeTree({ rows, columns, nodes, edges, orMarks, rowHeight, rowGap, width }: LayoutInput): NodeTreeGeometry {
  const boxes = new Map<string, NodeBox>();
  const tiers: { top: number; height: number }[] = [];
  let top = 0;
  let wrapped = false;
  for (let row = 1; row <= rows; row += 1) {
    const tier = nodes.filter((n) => n.row === row);
    const joined = new Set(orMarks.filter((m) => m.row === row).map((m) => m.column));
    const groups = units(tier, joined);
    const cells = cellsPerLine(tier, groups, columns, width);
    let lines = 1;
    if (cells === columns) {
      for (const node of tier) boxes.set(node.id, { left: node.column / columns, width: 1 / columns, top });
    } else {
      let used = 0;
      for (const group of groups) {
        if (used > 0 && used + group.length > cells) {
          lines += 1;
          used = 0;
        }
        for (const node of group) {
          boxes.set(node.id, { left: used / cells, width: 1 / cells, top: top + (lines - 1) * (rowHeight + NODE_TREE_LINE_GAP) });
          used += 1;
        }
      }
    }
    if (lines > 1) wrapped = true;
    const height = lines * rowHeight + (lines - 1) * NODE_TREE_LINE_GAP;
    tiers.push({ top, height });
    top += height + rowGap;
  }

  const at = (row: number, column: number) => {
    const node = nodes.find((n) => n.row === row && n.column === column);
    return node === undefined ? undefined : boxes.get(node.id);
  };
  const all = [...boxes.values()];
  return {
    height: Math.max(0, top - rowGap),
    tiers,
    boxes,
    edges: edges.flatMap((edge) => {
      const from = at(edge.fromRow, edge.fromColumn);
      const to = at(edge.toRow, edge.toColumn);
      if (from === undefined || to === undefined) return [];
      return [{ key: edge.key, open: edge.open, segments: route(from, to, all, rowHeight, wrapped) }];
    }),
    orMarks: orMarks.flatMap((mark) => {
      const right = at(mark.row, mark.column);
      return right === undefined ? [] : [{ key: mark.key, x: right.left, y: right.top + rowHeight / 2 }];
    }),
  };
}

const centre = (box: NodeBox) => box.left + box.width / 2;

/**
 * The line between two nodes: straight, unless wrapping put another node in the way, in which
 * case it bends through a space between cells so it never runs behind a node it isn't about.
 */
function route(from: NodeBox, to: NodeBox, all: readonly NodeBox[], rowHeight: number, wrapped: boolean): Segment[] {
  if (from.top === to.top) {
    const y = from.top + rowHeight / 2;
    return [{ x1: centre(from), y1: y, x2: centre(to), y2: y }];
  }
  const [upper, lower] = from.top < to.top ? [from, to] : [to, from];
  const x1 = centre(upper);
  const x2 = centre(lower);
  const y1 = upper.top + rowHeight;
  const y2 = lower.top;
  const straight = [{ x1, y1, x2, y2 }];
  if (!wrapped) return straight;
  const between = all.filter((b) => b.top >= y1 && b.top + rowHeight <= y2);
  const xAt = (y: number) => x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
  const blocked = between.some((b) => {
    const a = xAt(b.top);
    const z = xAt(b.top + rowHeight);
    return Math.max(a, z) > b.left && Math.min(a, z) < b.left + b.width;
  });
  if (!blocked) return straight;
  const free = [0, 1, ...between.flatMap((b) => [b.left, b.left + b.width])].filter((x) =>
    between.every((b) => x <= b.left + 1e-6 || x >= b.left + b.width - 1e-6),
  );
  const detour = (x: number) => Math.abs(x - x1) + Math.abs(x - x2);
  const gutter = free.reduce((best, x) => (detour(x) < detour(best) ? x : best), 0);
  const a = y1 + NODE_TREE_LINE_GAP / 2;
  const b = y2 - NODE_TREE_LINE_GAP / 2;
  return [
    { x1, y1, x2: x1, y2: a },
    { x1, y1: a, x2: gutter, y2: a },
    { x1: gutter, y1: a, x2: gutter, y2: b },
    { x1: gutter, y1: b, x2, y2: b },
    { x1: x2, y1: b, x2, y2 },
  ];
}
