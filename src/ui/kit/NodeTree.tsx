import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';
import styles from './NodeTree.module.css';

export const DEFAULT_NODE_TREE_ROW_HEIGHT = 60;
export const DEFAULT_NODE_TREE_ROW_GAP = 24;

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
 * Presentational node-tree grid (ETH-088): renders row labels, SVG prerequisite edges,
 * pick-one "or" badges, row dividers, and positioned node cells cleanly for both Town
 * upgrades and Prepare class talent trees.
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
  const height = rows * rowHeight + Math.max(0, rows - 1) * rowGap;
  const x = (column: number) => `${((column + 0.5) / columns) * 100}%`;
  const top = (row: number) => (row - 1) * (rowHeight + rowGap);
  const vars = { '--row-height': `${rowHeight}px`, '--row-gap': `${rowGap}px`, '--columns': columns } as CSSProperties;

  return (
    <div className={styles.graphRow} style={vars}>
      <ol className={styles.tiers} aria-hidden="true">
        {rowLabels.map((entry, i) => (
          <li key={i} className={cx(styles.tierLabel, entry.fresh && styles.freshTier)}>
            {entry.label}
          </li>
        ))}
      </ol>
      <div className={styles.graph} style={{ height }}>
        <svg className={styles.edges} aria-hidden="true" focusable="false">
          {edges.map((edge) => {
            const sameRow = edge.fromRow === edge.toRow;
            return (
              <line
                key={edge.key}
                x1={x(edge.fromColumn)}
                y1={sameRow ? top(edge.fromRow) + rowHeight / 2 : top(edge.fromRow) + rowHeight}
                x2={x(edge.toColumn)}
                y2={sameRow ? top(edge.toRow) + rowHeight / 2 : top(edge.toRow)}
                className={cx(styles.edge, edge.open && styles.edgeOpen)}
              />
            );
          })}
        </svg>
        {orMarks.map((mark) => (
          <span
            key={mark.key}
            aria-hidden="true"
            className={styles.or}
            style={{ left: `${(mark.column / columns) * 100}%`, top: top(mark.row) + rowHeight / 2 }}
          >
            or
          </span>
        ))}
        {dividers.map((div) => div.render(top(div.row) - rowGap / 2))}
        <ul className={styles.nodes} aria-label={ariaLabel}>
          {nodes.map((node) => (
            <li key={node.id} style={{ gridRow: node.row, gridColumn: node.column + 1 }} className={styles.cell}>
              {node.render()}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
