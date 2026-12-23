/**
 * Tier-band Class Talent Tree renderer (ETH-384): lays out each tree's 5 rows as spacious
 * Tier I–V bands with inline prerequisite cues, radio-style **Choose one** containers for
 * mutually exclusive Row 3 pairs, and zero-crossing curved SVG dependency arrows (same-row
 * top arches, adjacent-row S-curves, and dedicated left-gutter curves for multi-row jumps).
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import {
  TALENTS,
  talentMaxRank,
  talentRowGate,
} from '../../../content';
import type { TalentDef } from '../../../content';
import {
  canRemovePoint,
  canSpendPoint,
  pointsBelowRow,
  removePoint,
  spendPoint,
  talentRank,
  talentStatus,
} from '../../../meta';
import type { TalentBuild, TalentStatus } from '../../../meta';
import { grantText } from '../../codex/renderers/talent';
import { Tooltip } from '../../kit';
import type { NodeTreeHighlight } from '../../kit';
import { cx } from '../../kit/cx';
import { roman } from '../../town/nodeText';
import { KIND_LABEL, shortTalentEffect } from './talentText';
import styles from './TalentTreeView.module.css';

const STATUS_CLASS: Readonly<Partial<Record<TalentStatus, string>>> = {
  maxed: styles.owned,
  ranked: styles.owned,
  available: styles.available,
  excluded: styles.excluded,
  locked: styles.locked,
};

interface MeasuredEdge {
  readonly key: string;
  readonly d: string;
  readonly open: boolean;
  readonly longJump: boolean;
}

type RowItem =
  | { readonly kind: 'single'; readonly node: TalentDef }
  | { readonly kind: 'choice'; readonly group: string; readonly nodes: readonly TalentDef[] };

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

export interface TalentTreeViewProps {
  readonly classId: string;
  readonly treeId: string;
  readonly treeName: string;
  readonly nodes: readonly TalentDef[];
  readonly rows: number;
  readonly effective: TalentBuild;
  readonly budget: number;
  readonly selectedId: string | null;
  readonly highlight: NodeTreeHighlight | null;
  readonly onHover: (id: string | null) => void;
  readonly onSelectNode: (id: string, keepOpen?: boolean) => void;
  readonly onUpdateBuild: (build: TalentBuild) => void;
}

export function TalentTreeView({
  classId,
  treeId,
  treeName,
  nodes,
  rows,
  effective,
  budget,
  selectedId,
  highlight,
  onHover,
  onSelectNode,
  onUpdateBuild,
}: TalentTreeViewProps) {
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

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const rawEdges = nodes.flatMap((node) =>
    (node.requires ?? [])
      .filter((reqId) => byId.has(reqId))
      .map((reqId) => {
        const req = byId.get(reqId) as TalentDef;
        return {
          key: `${reqId}>${node.id}`,
          fromId: reqId,
          toId: node.id,
          fromRow: req.row,
          toRow: node.row,
          open: talentRank(effective, reqId) >= 1,
        };
      }),
  );

  // Assign a stable gutter lane per unique source of a multi-row jump so parallel drops separate cleanly.
  const jumpSources = [...new Set(rawEdges.filter((e) => e.toRow > e.fromRow + 1).map((e) => e.fromId))];
  const jumpLane = new Map(jumpSources.map((id, idx) => [id, idx]));

  const measure = () => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const origin = canvas.getBoundingClientRect();
    const rects = new Map<string, DOMRect>();
    for (const el of canvas.querySelectorAll<HTMLElement>('[data-talent-id]')) {
      const id = el.dataset.talentId;
      if (id !== undefined) rects.set(id, el.getBoundingClientRect());
    }
    const edges: MeasuredEdge[] = [];
    for (const edge of rawEdges) {
      const from = rects.get(edge.fromId);
      const to = rects.get(edge.toId);
      if (from === undefined || to === undefined) continue;
      const fLeft = from.left - origin.left + canvas.scrollLeft;
      const fMidX = fLeft + from.width / 2;
      const fTop = from.top - origin.top + canvas.scrollTop;
      const fMidY = fTop + from.height / 2;
      const fBottom = fTop + from.height;

      const tLeft = to.left - origin.left + canvas.scrollLeft;
      const tMidX = tLeft + to.width / 2;
      const tTop = to.top - origin.top + canvas.scrollTop;

      let d: string;
      const longJump = edge.toRow > edge.fromRow + 1;
      if (edge.fromRow === edge.toRow) {
        // Gentle arch over the top edge of same-row cards inside .tierItems padding.
        const arch = Math.min(22, Math.max(14, Math.abs(tMidX - fMidX) * 0.08));
        d = `M ${fMidX} ${fTop} C ${fMidX} ${fTop - arch}, ${tMidX} ${tTop - arch}, ${tMidX} ${tTop}`;
      } else if (!longJump) {
        // Smooth vertical S-curve between adjacent tier bands.
        const dy = Math.max(18, (tTop - fBottom) * 0.5);
        d = `M ${fMidX} ${fBottom} C ${fMidX} ${fBottom + dy}, ${tMidX} ${tTop - dy}, ${tMidX} ${tTop}`;
      } else {
        // Dedicated left-gutter drop so multi-row jumps never slice through middle tier cards.
        const lane = jumpLane.get(edge.fromId) ?? 0;
        const gutterX = 6 + (lane % 4) * 5;
        const entryY = tTop - 10;
        d = `M ${fLeft} ${fMidY} L ${gutterX + 6} ${fMidY} Q ${gutterX} ${fMidY} ${gutterX} ${fMidY + 6} L ${gutterX} ${entryY - 6} Q ${gutterX} ${entryY} ${gutterX + 6} ${entryY} L ${tMidX - 6} ${entryY} Q ${tMidX} ${entryY} ${tMidX} ${entryY + 5} L ${tMidX} ${tTop}`;
      }
      edges.push({ key: edge.key, d, open: edge.open, longJump });
    }
    const next = { width: canvas.scrollWidth, height: canvas.scrollHeight, edges };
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

  const edgeState = (key: string): 'active' | 'dim' | undefined => {
    if (highlight === null) return undefined;
    return highlight.edges.has(key) ? 'active' : 'dim';
  };
  const nodeState = (id: string): 'active' | 'dim' | undefined => {
    if (highlight === null) return undefined;
    return highlight.nodes.has(id) ? 'active' : 'dim';
  };

  const renderCard = (node: TalentDef) => {
    const rank = talentRank(effective, node.id);
    const max = talentMaxRank(node);
    const status = talentStatus(classId, effective, node.id, budget);
    const icon = rank > 0 ? '✓' : status === 'locked' ? '🔒' : status === 'available' ? '●' : undefined;
    const check = canSpendPoint(classId, effective, node.id, budget);
    const removeCheck = canRemovePoint(classId, effective, node.id);
    const effect = shortTalentEffect(node);
    const reqs = (node.requires ?? []).filter((reqId) => TALENTS.has(reqId));

    return (
      <Tooltip
        placement="bottom"
        content={
          <div className={styles.tooltip}>
            <p className={styles.tooltipMeta}>
              <strong>{node.name}</strong> · {KIND_LABEL[node.kind]} · {rank}/{max}
            </p>
            <p className={styles.description}>{node.description}</p>
            {node.grants
              .filter((g) => g.kind !== 'ability')
              .map((g, i) => (
                <p key={i} className={styles.grants}>
                  {grantText(g)}
                </p>
              ))}
            {reqs.length > 0 && (
              <p className={styles.reqTooltip}>
                Requires:{' '}
                {reqs
                  .map((reqId) => `${TALENTS.get(reqId).name} (${talentRank(effective, reqId) >= 1 ? 'met' : 'not met'})`)
                  .join(', ')}
              </p>
            )}
            {!check.ok && status !== 'maxed' && <p className={styles.reason}>{check.reason}</p>}
          </div>
        }
      >
        <button
          type="button"
          aria-pressed={node.id === selectedId}
          data-status={status}
          className={cx(styles.node, STATUS_CLASS[status], node.id === selectedId && styles.selected)}
          onClick={() => onSelectNode(node.id)}
          onDoubleClick={() => {
            if (check.ok) onUpdateBuild(spendPoint(classId, effective, node.id, budget));
            onSelectNode(node.id, true);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (removeCheck.ok) onUpdateBuild(removePoint(classId, effective, node.id));
            onSelectNode(node.id, true);
          }}
          onMouseEnter={() => onHover(node.id)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(node.id)}
          onBlur={() => onHover(null)}
        >
          <span className={styles.nodeHead}>
            <span className={styles.nodeName}>{node.name}</span>
            {icon !== undefined && (
              <span aria-hidden="true" className={styles.statusIcon}>
                {icon}
              </span>
            )}
          </span>
          {effect !== null && (
            <span aria-hidden="true" className={styles.nodeEffect}>
              {effect}
            </span>
          )}
          {reqs.length > 0 && (
            <span aria-hidden="true" className={styles.reqRow}>
              {reqs.map((reqId) => (
                <span key={reqId} className={styles.reqPill} data-met={talentRank(effective, reqId) >= 1 || undefined}>
                  ↳ {TALENTS.get(reqId).name}
                </span>
              ))}
            </span>
          )}
          <span className={styles.meta}>
            <span className={styles.kindTag}>{KIND_LABEL[node.kind]}</span>
            {max > 1 && (
              <span className={cx(styles.rank, rank === max && styles.maxed)}>
                <span aria-hidden="true">
                  {rank}/{max}
                </span>
                <span className="sr-only">
                  (rank {rank} of {max})
                </span>
              </span>
            )}
          </span>
        </button>
      </Tooltip>
    );
  };

  return (
    <div ref={canvasRef} className={styles.treeCanvas} data-has-jumps={jumpSources.length > 0 || undefined}>
      <svg
        className={styles.edges}
        width={measured.width || undefined}
        height={measured.height || undefined}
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
          const state = edgeState(edge.key);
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
              data-jump={edge.longJump || undefined}
              markerEnd={marker}
              className={cx(styles.edge, edge.open && styles.edgeOpen)}
            />
          );
        })}
      </svg>

      <div role="list" aria-label="Talents" className={styles.bands}>
        {Array.from({ length: rows }, (_, i) => i + 1).map((row) => {
          const rowNodes = nodes.filter((n) => n.row === row);
          if (rowNodes.length === 0) return null;
          const gate = talentRowGate(row);
          const earlier = pointsBelowRow(effective, treeId, row);
          const locked = earlier < gate;
          const rowSpent = rowNodes.reduce((sum, n) => sum + talentRank(effective, n.id), 0);
          const isCapstone = row === rows && rowNodes.every((n) => n.kind === 'capstone');
          const items = groupRowItems(rowNodes);
          const pct = gate > 0 ? Math.min(100, Math.round((earlier / gate) * 100)) : 100;

          return (
            <section
              key={row}
              aria-label={`Tier ${roman(row)}`}
              data-locked={locked || undefined}
              data-capstone={isCapstone || undefined}
              className={styles.tierBand}
            >
              <header className={styles.tierHeader}>
                <span className={styles.tierTitle}>
                  Tier {roman(row)}
                  {isCapstone ? ' · Capstone' : ''}
                </span>
                {locked ? (
                  <Tooltip
                    content={
                      <div className={styles.tooltip}>
                        <p className={styles.tooltipMeta}>
                          Tier {roman(row)} · Locked ({earlier} / {gate} points)
                        </p>
                        <p className={styles.help}>
                          Spend {gate - earlier} more point{gate - earlier === 1 ? '' : 's'} in earlier tiers of {treeName} to open this tier.
                        </p>
                      </div>
                    }
                  >
                    <span tabIndex={0} className={styles.gateBadge}>
                      <span aria-hidden="true">🔒 </span>
                      Needs {gate} pts ({earlier}/{gate})
                      <span className={styles.gateBar} aria-hidden="true">
                        <span className={styles.gateFill} style={{ width: `${pct}%` }} />
                      </span>
                    </span>
                  </Tooltip>
                ) : (
                  <span className={styles.tierMeta}>{rowSpent > 0 ? `${rowSpent} ${rowSpent === 1 ? 'pt' : 'pts'}` : 'Open'}</span>
                )}
              </header>

              <div className={cx(styles.tierItems, isCapstone && styles.capstoneItems)}>
                {items.map((item) => {
                  if (item.kind === 'single') {
                    return (
                      <div
                        key={item.node.id}
                        role="listitem"
                        data-talent-id={item.node.id}
                        data-path={nodeState(item.node.id)}
                        className={cx(styles.cardSlot, isCapstone && styles.capstoneSlot)}
                      >
                        {renderCard(item.node)}
                      </div>
                    );
                  }
                  const chosen = item.nodes.find((n) => talentRank(effective, n.id) >= 1);
                  return (
                    <div key={item.group} className={styles.choiceGroup} role="group" aria-label="Choose one talent">
                      <p className={styles.choiceHeader}>
                        {chosen !== undefined ? `Chosen · 1 of ${item.nodes.length}` : 'Choose one'}
                      </p>
                      <div className={styles.choiceOptions}>
                        {item.nodes.map((node) => {
                          const isChosen = talentRank(effective, node.id) >= 1;
                          const isExcluded = chosen !== undefined && !isChosen;
                          return (
                            <div
                              key={node.id}
                              role="listitem"
                              data-talent-id={node.id}
                              data-path={nodeState(node.id)}
                              className={styles.choiceOption}
                            >
                              <span
                                aria-hidden="true"
                                className={cx(
                                  styles.radioMark,
                                  isChosen && styles.radioChosen,
                                  isExcluded && styles.radioExcluded,
                                )}
                              >
                                {isChosen ? '◉' : isExcluded ? '⊘' : '○'}
                              </span>
                              <div className={styles.choiceCard}>{renderCard(node)}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
