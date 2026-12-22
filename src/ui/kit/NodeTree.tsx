import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './NodeTree.module.css';
import { layoutNodeTree } from './nodeTreeLayout';

export const DEFAULT_NODE_TREE_ROW_HEIGHT = 68;
export const DEFAULT_NODE_TREE_ROW_GAP = 32;

export interface NodeTreeRowLabel {
  readonly label: string;
  readonly fresh?: boolean;
}

export interface NodeTreeEdge {
  readonly key: string;
  readonly fromRow: number;
  readonly fromColumn: number;
  readonly toRow: number;
  readonly toColumn: number;
  readonly open: boolean;
}

export interface NodeTreeOrMark {
  readonly key: string;
  readonly row: number;
  readonly column: number;
}

export interface NodeTreeDivider {
  readonly key: string;
  readonly row: number;
  readonly render: (y: number) => ReactNode;
}

export interface NodeTreeCell {
  readonly id: string;
  readonly row: number;
  readonly column: number;
  readonly render: () => ReactNode;
}

export interface NodeTreeProps {
  readonly rows: number;
  readonly columns: number;
  readonly rowLabels: readonly NodeTreeRowLabel[];
  readonly edges: readonly NodeTreeEdge[];
  readonly orMarks: readonly NodeTreeOrMark[];
  readonly dividers?: readonly NodeTreeDivider[];
  readonly nodes: readonly NodeTreeCell[];
  readonly ariaLabel: string;
  readonly rowHeight?: number;
  readonly rowGap?: number;
}

/**
 * The graph's width and each cell's narrowest width without breaking a word (its min-content
 * width), re-read on resize and once the fonts are in. Zero where there is no layout (jsdom).
 */
function useCellWidths() {
  const ref = useRef<HTMLDivElement>(null);
  const [sizes, setSizes] = useState<{ width: number; min: Readonly<Record<string, number>> }>({ width: 0, min: {} });
  const measure = () => {
    const graph = ref.current;
    if (graph === null) return;
    const min: Record<string, number> = {};
    for (const cell of graph.querySelectorAll<HTMLElement>('[data-cell]')) {
      const width = cell.style.width;
      cell.style.width = 'min-content';
      min[cell.dataset.cell as string] = cell.offsetWidth;
      cell.style.width = width;
    }
    const next = { width: graph.clientWidth, min };
    setSizes((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  };
  const latest = useRef(measure);
  // After every render: a purchase or another tree changes what the cells hold.
  useLayoutEffect(() => {
    latest.current = measure;
    measure();
  });
  useLayoutEffect(() => {
    let live = true;
    const again = () => {
      if (live) latest.current();
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
    if (ref.current !== null) observer?.observe(ref.current);
    void document.fonts?.ready.then(again);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, []);
  return { ref, sizes };
}

/**
 * Presentational node-tree grid (ETH-088): renders row labels, SVG prerequisite edges,
 * pick-one "or" badges, row dividers, and positioned node cells cleanly for both Town
 * upgrades and Prepare class talent trees. A tier too wide for its names wraps onto more
 * lines (ETH-366, `nodeTreeLayout.ts`).
 */
export function NodeTree({
  rows,
  columns,
  rowLabels,
  edges,
  orMarks,
  dividers = [],
  nodes,
  ariaLabel,
  rowHeight = DEFAULT_NODE_TREE_ROW_HEIGHT,
  rowGap = DEFAULT_NODE_TREE_ROW_GAP,
}: NodeTreeProps) {
  const { ref, sizes } = useCellWidths();
  const layout = layoutNodeTree({
    rows,
    columns,
    nodes: nodes.map((n) => ({ id: n.id, row: n.row, column: n.column, minWidth: sizes.min[n.id] ?? 0 })),
    edges,
    orMarks,
    rowHeight,
    rowGap,
    width: sizes.width,
  });
  const x = (fraction: number) => `${fraction * 100}%`;

  return (
    <div className={styles.graphRow}>
      <ol className={styles.tiers} style={{ rowGap }} aria-hidden="true">
        {rowLabels.map((entry, i) => (
          <li key={i} className={cx(styles.tierLabel, entry.fresh && styles.freshTier)} style={{ height: layout.tiers[i]?.height }}>
            {entry.label}
          </li>
        ))}
      </ol>
      <div ref={ref} className={styles.graph} style={{ height: layout.height }}>
        <svg className={styles.edges} aria-hidden="true" focusable="false">
          {layout.edges.flatMap((edge) =>
            edge.segments.map((s, i) => (
              <line
                key={`${edge.key}:${i}`}
                x1={x(s.x1)}
                y1={s.y1}
                x2={x(s.x2)}
                y2={s.y2}
                className={cx(styles.edge, edge.open && styles.edgeOpen)}
              />
            )),
          )}
        </svg>
        {layout.orMarks.map((mark) => (
          <span key={mark.key} aria-hidden="true" className={styles.or} style={{ left: x(mark.x), top: mark.y }}>
            or
          </span>
        ))}
        {dividers.map((div) => div.render((layout.tiers[div.row - 1]?.top ?? 0) - rowGap / 2))}
        <ul className={styles.nodes} aria-label={ariaLabel}>
          {nodes.map((node) => {
            const box = layout.boxes.get(node.id);
            return (
              <li
                key={node.id}
                data-cell={node.id}
                className={styles.cell}
                style={box && { left: x(box.left), width: x(box.width), top: box.top, height: rowHeight }}
              >
                {node.render()}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
