/**
 * Left-to-right dependency graph for a Town tier band (ETH-384): each tree gets its own track, a
 * parent sits centred beside the rows of its children (`layoutTree`), and cubic Bézier arrows fan
 * out from it.
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { owns } from '../../meta';
import type { Profile } from '../../meta';
import type { NodeTreeHighlight } from '../kit';
import { cx } from '../kit/cx';
import styles from './HorizontalChainGraph.module.css';
import { buildHorizontalTracks } from './treeBands';
import type { CompactChainNode, HorizontalTrack } from './treeBands';

export interface HorizontalChainGraphProps {
  readonly chains: readonly CompactChainNode[];
  readonly profile: Profile;
  readonly highlight: NodeTreeHighlight | null;
  renderNode(entry: CompactChainNode): ReactNode;
}

interface MeasuredEdge {
  readonly key: string;
  readonly d: string;
  readonly open: boolean;
}

const nodePathState = (highlight: NodeTreeHighlight | null, id: string): 'active' | 'dim' | undefined => {
  if (highlight === null) return undefined;
  return highlight.nodes.has(id) ? 'active' : 'dim';
};

const edgePathState = (highlight: NodeTreeHighlight | null, key: string): 'active' | 'dim' | undefined => {
  if (highlight === null) return undefined;
  return highlight.edges.has(key) ? 'active' : 'dim';
};

export function HorizontalChainGraph({ chains, profile, highlight, renderNode }: HorizontalChainGraphProps) {
  const tracks = buildHorizontalTracks(chains);
  return (
    <div className={styles.stack}>
      {tracks.map((track) => (
        <HorizontalTrackView
          key={track.key}
          track={track}
          profile={profile}
          highlight={highlight}
          renderNode={renderNode}
        />
      ))}
    </div>
  );
}

interface HorizontalTrackViewProps {
  readonly track: HorizontalTrack;
  readonly profile: Profile;
  readonly highlight: NodeTreeHighlight | null;
  renderNode(entry: CompactChainNode): ReactNode;
}

function HorizontalTrackView({ track, profile, highlight, renderNode }: HorizontalTrackViewProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ width: number; height: number; edges: readonly MeasuredEdge[] }>({
    width: 0,
    height: 0,
    edges: [],
  });
  const baseId = useId();
  const arrowId = `${baseId}-arrow`;
  const arrowOpenId = `${baseId}-arrow-open`;
  const arrowActiveId = `${baseId}-arrow-active`;

  const trackEntries = track.columns.flat();
  const trackIds = new Set(trackEntries.map((e) => e.node.id));
  const rawEdges = trackEntries.flatMap((entry) =>
    entry.node.requires
      .filter((reqId) => trackIds.has(reqId))
      .map((reqId) => ({
        key: `${reqId}>${entry.node.id}`,
        fromId: reqId,
        toId: entry.node.id,
        open: owns(profile, reqId),
      })),
  );

  const measure = () => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const origin = canvas.getBoundingClientRect();
    const rects = new Map<string, DOMRect>();
    let maxRight = 0;
    let maxBottom = 0;
    for (const el of canvas.querySelectorAll<HTMLElement>('[data-node-id]')) {
      const id = el.dataset.nodeId;
      if (id === undefined) continue;
      const rect = el.getBoundingClientRect();
      rects.set(id, rect);
      maxRight = Math.max(maxRight, rect.right - origin.left + canvas.scrollLeft);
      maxBottom = Math.max(maxBottom, rect.bottom - origin.top + canvas.scrollTop);
    }
    const edges: MeasuredEdge[] = [];
    for (const edge of rawEdges) {
      const from = rects.get(edge.fromId);
      const to = rects.get(edge.toId);
      if (from === undefined || to === undefined) continue;
      const x1 = from.right - origin.left + canvas.scrollLeft;
      const y1 = from.top - origin.top + from.height / 2 + canvas.scrollTop;
      const x2 = to.left - origin.left + canvas.scrollLeft;
      const y2 = to.top - origin.top + to.height / 2 + canvas.scrollTop;
      const dx = Math.max(24, (x2 - x1) * 0.5);
      const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
      edges.push({ key: edge.key, d, open: edge.open });
    }
    const next = { width: Math.ceil(maxRight), height: Math.ceil(maxBottom), edges };
    setMeasured((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  };

  const latest = useRef(measure);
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
    if (canvasRef.current !== null) observer?.observe(canvasRef.current);
    void document.fonts?.ready.then(again);
    return () => {
      live = false;
      observer?.disconnect();
    };
  }, []);

  return (
    <div ref={canvasRef} className={cx(styles.canvas, styles.track)}>
      <svg
        className={styles.edges}
        width={measured.width}
        height={measured.height}
        aria-hidden="true"
        focusable="false"
      >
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
        {measured.edges.map((edge) => {
          const state = edgePathState(highlight, edge.key);
          const marker =
            state === 'active'
              ? `url(#${arrowActiveId})`
              : edge.open
                ? `url(#${arrowOpenId})`
                : `url(#${arrowId})`;
          return (
            <path
              key={edge.key}
              d={edge.d}
              data-path={state}
              markerEnd={marker}
              className={cx(styles.edge, edge.open && styles.edgeOpen)}
            />
          );
        })}
      </svg>

      <div className={styles.grid} style={{ gridTemplateColumns: `repeat(${track.columns.length}, minmax(195px, 280px))` }}>
        {trackEntries.map((entry) => {
          const place = track.places.get(entry.node.id);
          return (
            <div
              key={entry.node.id}
              role="listitem"
              data-node-id={entry.node.id}
              data-path={nodePathState(highlight, entry.node.id)}
              className={styles.nodeSlot}
              style={place === undefined ? undefined : { gridColumn: place.depth + 1, gridRow: `${place.row + 1} / span ${place.span}` }}
            >
              {renderNode(entry)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
