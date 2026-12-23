import { useId, useLayoutEffect, useRef, useState } from 'react';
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

export interface NodeTreeHighlight {
  readonly nodes: ReadonlySet<string>;
  readonly edges: ReadonlySet<string>;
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
  /** Hides the left Roman numeral column when rendered inside named tier bands (ETH-384). */
  readonly hideRowLabels?: boolean;
  /** Renders the inner list as `presentation` when an outer container holds the `list` role (ETH-384). */
  readonly listRole?: 'list' | 'presentation';
  /** Optional connected-path highlight set (hover / selection focus). */
  readonly highlight?: NodeTreeHighlight | null;
  /** Optional micro-label rendered above framed pick-one pairs (e.g. `"Choose one"`). */
  readonly pickOneLabel?: string;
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
 * Presentational node-tree grid (ETH-088, ETH-384): renders row labels, orthogonal SVG
 * prerequisite edges with arrowheads, pick-one frames and "or" badges, row dividers, optional
 * connected-path highlighting, and positioned node cells cleanly for both Town upgrades and
 * Prepare class talent trees. A tier too wide for its names wraps onto more lines (ETH-366).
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
  hideRowLabels = false,
  listRole = 'list',
  highlight = null,
  pickOneLabel,
}: NodeTreeProps) {
  const { ref, sizes } = useCellWidths();
  const baseId = useId();
  const arrowId = `${baseId}-arrow`;
  const arrowOpenId = `${baseId}-arrow-open`;
  const arrowActiveId = `${baseId}-arrow-active`;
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

  const edgePathState = (edgeKey: string): 'active' | 'dim' | undefined => {
    if (highlight === null) return undefined;
    return highlight.edges.has(edgeKey) ? 'active' : 'dim';
  };
  const nodePathState = (nodeId: string): 'active' | 'dim' | undefined => {
    if (highlight === null) return undefined;
    return highlight.nodes.has(nodeId) ? 'active' : 'dim';
  };

  return (
    <div className={styles.graphRow}>
      {!hideRowLabels && (
        <ol className={styles.tiers} style={{ rowGap }} aria-hidden="true">
          {rowLabels.map((entry, i) => (
            <li key={i} className={cx(styles.tierLabel, entry.fresh && styles.freshTier)} style={{ height: layout.tiers[i]?.height }}>
              {entry.label}
            </li>
          ))}
        </ol>
      )}
      <div ref={ref} className={styles.graph} style={{ height: layout.height }}>
        {pickOneLabel !== undefined &&
          layout.pickOneBoxes.map((box) => (
            <div
              key={box.key}
              aria-hidden="true"
              className={styles.pickOneFrame}
              style={{ left: x(box.left), width: x(box.width), top: box.top, height: box.height }}
            >
              <span className={styles.pickOneLabel}>{pickOneLabel}</span>
            </div>
          ))}
        <svg className={styles.edges} aria-hidden="true" focusable="false">
          <defs>
            <marker id={arrowId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <polygon points="0 1, 7 4, 0 7" className={styles.arrow} />
            </marker>
            <marker id={arrowOpenId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <polygon points="0 1, 7 4, 0 7" className={cx(styles.arrow, styles.arrowOpen)} />
            </marker>
            <marker id={arrowActiveId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
              <polygon points="0 1, 7 4, 0 7" className={cx(styles.arrow, styles.arrowActive)} />
            </marker>
          </defs>
          {layout.edges.flatMap((edge) => {
            const pathState = edgePathState(edge.key);
            const marker =
              pathState === 'active'
                ? `url(#${arrowActiveId})`
                : edge.open
                  ? `url(#${arrowOpenId})`
                  : `url(#${arrowId})`;
            return edge.segments.map((s, i) => (
              <line
                key={`${edge.key}:${i}`}
                x1={x(s.x1)}
                y1={s.y1}
                x2={x(s.x2)}
                y2={s.y2}
                data-path={pathState}
                markerEnd={i === edge.segments.length - 1 ? marker : undefined}
                className={cx(styles.edge, edge.open && styles.edgeOpen)}
              />
            ));
          })}
        </svg>
        {pickOneLabel === undefined &&
          layout.orMarks.map((mark) => (
            <span key={mark.key} aria-hidden="true" className={styles.or} style={{ left: x(mark.x), top: mark.y }}>
              or
            </span>
          ))}
        {dividers.map((div) => div.render((layout.tiers[div.row - 1]?.top ?? 0) - rowGap / 2))}
        <ul className={styles.nodes} role={listRole === 'presentation' ? 'presentation' : undefined} aria-label={listRole === 'presentation' ? undefined : ariaLabel}>
          {nodes.map((node) => {
            const box = layout.boxes.get(node.id);
            return (
              <li
                key={node.id}
                role={listRole === 'presentation' ? 'listitem' : undefined}
                data-cell={node.id}
                data-path={nodePathState(node.id)}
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
