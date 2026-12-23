import { useState } from 'react';
import {
  classTalentTrees,
  MAX_TALENT_ROWS,
  TALENTS,
  talentMaxRank,
  talentRowGate,
  treeTalents,
} from '../../../content';
import type { TalentDef, TalentNodeKind, TalentTreeDef } from '../../../content';
import {
  availableClasses,
  canRemovePoint,
  canSpendPoint,
  effectiveSlotTalents,
  masteryOf,
  MAX_PARTY_SIZE,
  partySize,
  pointsBelowRow,
  pointsInTree,
  pointsSpent,
  RANDOM_PICK,
  removePoint,
  spendPoint,
  resetTalents,
  resetTalentTree,
  talentRank,
  talentStatus,
} from '../../../meta';
import type { RecruitPick, TalentBuild, TalentStatus } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { grantText } from '../../codex/renderers/talent';
import { Button, Card, NodeTree, nodeTreeStyles, Tooltip } from '../../kit';
import type { NodeTreeDivider, NodeTreeEdge, NodeTreeOrMark } from '../../kit';
import { cx } from '../../kit/cx';
import { SlotBadge } from '../../shell/SlotBadge';
import { roman } from '../../town/nodeText';
import type { PreparePanelProps } from '../types';
import styles from './TalentsPanel.module.css';

const STATUS_CLASS: Readonly<Partial<Record<TalentStatus, string>>> = {
  maxed: nodeTreeStyles.owned,
  ranked: nodeTreeStyles.owned,
  available: nodeTreeStyles.available,
  excluded: nodeTreeStyles.excluded,
  locked: nodeTreeStyles.locked,
};

const STATUS_LABEL: Readonly<Record<TalentStatus, string>> = {
  maxed: 'Maxed',
  ranked: 'Invested',
  available: 'Available',
  excluded: 'Excluded',
  locked: 'Locked',
};

const KIND_LABEL: Readonly<Record<TalentNodeKind, string>> = {
  ability: 'Ability',
  upgrade: 'Upgrade',
  passive: 'Passive',
  capstone: 'Capstone',
};

function orMarksFor(nodes: readonly TalentDef[]): NodeTreeOrMark[] {
  const marks: NodeTreeOrMark[] = [];
  for (const node of nodes) {
    if (node.exclusiveGroup === undefined) continue;
    const right = nodes.find((n) => n.exclusiveGroup === node.exclusiveGroup && n.row === node.row && n.column === node.column + 1);
    if (right !== undefined) marks.push({ key: `${node.id}|${right.id}`, row: node.row, column: right.column });
  }
  return marks;
}

/** Mastery points a chosen slot has not spent yet (ETH-217). */
function unspentFor(profile: PreparePanelProps['profile'], classId: string, pick: RecruitPick): number {
  return Math.max(0, masteryOf(profile, classId).points - pointsSpent(effectiveSlotTalents(profile, classId, pick.talents)));
}

/**
 * Prepare screen talent tree editor (ETH-088, shown once Training Grounds is owned):
 * lets each chosen party slot spend Class Mastery points across its three talent trees.
 */
export function TalentsPanel({ profile, choices, update, unlinkBuildSlot }: PreparePanelProps) {
  const party = choices.party;
  const slotCount = Math.min(partySize(profile), MAX_PARTY_SIZE);
  const classes = availableClasses(profile);
  const [slotIndex, setSlotIndex] = useState(0);
  const [treeIndex, setTreeIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activeSlot = Math.min(slotIndex, Math.max(0, slotCount - 1));
  const pick = party.slots[activeSlot] ?? RANDOM_PICK;
  const cls = pick.classId === null ? undefined : classes.find((c) => c.id === pick.classId);

  const setSlot = (i: number, nextPick: RecruitPick) => {
    const next = Array.from({ length: Math.max(party.slots.length, i + 1) }, (_, j) => party.slots[j] ?? RANDOM_PICK);
    next[i] = nextPick;
    update('party', { ...party, slots: next });
  };

  return (
    <div className={styles.root}>
      <p className={styles.note}>
        Spend each class&rsquo;s Mastery points (up to 40) freely between runs. A class newly put in a slot starts blank and keeps its build from run to run; points you earn stay unspent until you spend them.
      </p>
      <div className={styles.tabs} role="group" aria-label="Party member talents">
        {Array.from({ length: slotCount }, (_, i) => {
          const slotPick = party.slots[i] ?? RANDOM_PICK;
          const slotCls = slotPick.classId === null ? undefined : classes.find((c) => c.id === slotPick.classId);
          return (
            <Button
              key={i}
              variant="secondary"
              pressed={i === activeSlot}
              onClick={() => {
                setSlotIndex(i);
                setSelectedId(null);
              }}
            >
              <SlotBadge slot={i + 1} />
              <span className="sr-only">{i + 1}</span> {slotCls === undefined ? 'Random' : slotCls.name}
              {slotCls !== undefined && unspentFor(profile, slotCls.id, slotPick) > 0 ? ` (${unspentFor(profile, slotCls.id, slotPick)} unspent)` : ''}
            </Button>
          );
        })}
      </div>
      {cls === undefined ? (
        <p className={styles.note}>
          Pick a class in the Party panel to set its talents. Random recruits roll a build from the guild&rsquo;s Mastery points for their class when you descend.
        </p>
      ) : (
        <ClassTalentEditor
          classId={cls.id}
          className={cls.name}
          profile={profile}
          pick={pick}
          treeIndex={treeIndex}
          selectedId={selectedId}
          onSelectTree={(idx) => {
            setTreeIndex(idx);
            setSelectedId(null);
          }}
          onSelectNode={(id) => setSelectedId((prev) => (prev === id ? null : id))}
          onUpdateBuild={(next) => {
            setSlot(activeSlot, { ...pick, talents: next });
            unlinkBuildSlot(activeSlot);
          }}
        />
      )}
    </div>
  );
}

interface ClassTalentEditorProps {
  readonly classId: string;
  readonly className: string;
  readonly profile: PreparePanelProps['profile'];
  readonly pick: RecruitPick;
  readonly treeIndex: number;
  readonly selectedId: string | null;
  readonly onSelectTree: (index: number) => void;
  readonly onSelectNode: (id: string) => void;
  readonly onUpdateBuild: (build: TalentBuild) => void;
}

function ClassTalentEditor({
  classId,
  className,
  profile,
  pick,
  treeIndex,
  selectedId,
  onSelectTree,
  onSelectNode,
  onUpdateBuild,
}: ClassTalentEditorProps) {
  const trees = classTalentTrees(classId);
  const mastery = masteryOf(profile, classId);
  const budget = mastery.points;
  const effective = effectiveSlotTalents(profile, classId, pick.talents);
  const spent = pointsSpent(effective);

  if (trees.length === 0) {
    return <p className={styles.note}>{className} talent trees are not added yet.</p>;
  }

  const activeTree = (trees[Math.min(treeIndex, trees.length - 1)] ?? trees[0]) as TalentTreeDef;
  const nodes = treeTalents(activeTree.id);
  const columns = Math.max(1, ...nodes.map((n) => n.column)) + 1;
  const rows = Math.max(MAX_TALENT_ROWS, ...nodes.map((n) => n.row));
  const selectedNode = selectedId !== null && TALENTS.has(selectedId) ? TALENTS.get(selectedId) : null;
  const treeSpent = pointsInTree(effective, activeTree.id);

  const edges: NodeTreeEdge[] = nodes.flatMap((node) =>
    (node.requires ?? []).filter(TALENTS.has.bind(TALENTS)).map((reqId) => {
      const req = TALENTS.get(reqId);
      return {
        key: `${reqId}>${node.id}`,
        fromRow: req.row,
        fromColumn: req.column,
        toRow: node.row,
        toColumn: node.column,
        open: talentRank(effective, reqId) >= 1,
      };
    }),
  );

  const dividers: NodeTreeDivider[] = Array.from({ length: rows }, (_, i) => i + 1)
    .filter((row) => talentRowGate(row) > pointsBelowRow(effective, activeTree.id, row))
    .map((row) => {
      const gate = talentRowGate(row);
      const earlier = pointsBelowRow(effective, activeTree.id, row);
      return {
        key: `row-gate-${row}`,
        row,
        render: (y) => (
          <Tooltip
            key={`row-gate-${row}`}
            content={
              <div className={styles.tooltip}>
                <p className={styles.tooltipMeta}>Row {roman(row)} · Locked ({earlier} / {gate} points)</p>
                <p className={styles.help}>Spend {gate - earlier} more point{gate - earlier === 1 ? '' : 's'} in earlier rows of {activeTree.name} to open this row.</p>
              </div>
            }
          >
            <div tabIndex={0} className={nodeTreeStyles.gate} style={{ top: y }}>
              <span className={nodeTreeStyles.gateLabel}>
                <span aria-hidden="true">🔒 </span>
                Needs {gate} pts in {activeTree.name} ({earlier}/{gate})
              </span>
            </div>
          </Tooltip>
        ),
      };
    });

  return (
    <>
      <div className={styles.header}>
        <div className={styles.budget}>
          <strong>Points {spent} / {budget}</strong>
          <span className={styles.detailMeta}>Mastery {mastery.level}</span>
          {mastery.overflowHp > 0 && <span className={styles.overflowBadge}>+{mastery.overflowHp} max HP</span>}
        </div>
        <div className={styles.headerActions}>
          <Button
            variant="secondary"
            disabledReason={spent === 0 ? 'No talent points spent.' : null}
            onClick={() => onUpdateBuild(resetTalents())}
          >
            Reset build
          </Button>
        </div>
      </div>

      <div className={styles.tabs} role="group" aria-label={`${className} trees`}>
        {trees.map((tree, idx) => (
          <Button
            key={tree.id}
            variant="secondary"
            aria-pressed={tree.id === activeTree.id}
            onClick={() => onSelectTree(idx)}
          >
            {tree.name} ({pointsInTree(effective, tree.id)})
          </Button>
        ))}
      </div>

      <NodeTree
        rows={rows}
        columns={columns}
        rowLabels={Array.from({ length: rows }, (_, i) => ({ label: roman(i + 1) }))}
        edges={edges}
        orMarks={orMarksFor(nodes)}
        dividers={dividers}
        ariaLabel="Talents"
        nodes={nodes.map((node) => {
          const rank = talentRank(effective, node.id);
          const max = talentMaxRank(node);
          const status = talentStatus(classId, effective, node.id, budget);
          const icon = rank > 0 ? '✓' : status === 'locked' ? '🔒' : undefined;
          const check = canSpendPoint(classId, effective, node.id, budget);
          return {
            id: node.id,
            row: node.row,
            column: node.column,
            render: () => (
              <Tooltip
                placement="bottom"
                content={
                  <div className={styles.tooltip}>
                    <p className={styles.tooltipMeta}><strong>{node.name}</strong> · {KIND_LABEL[node.kind]} · {rank}/{max}</p>
                    <p className={styles.description}>{node.description}</p>
                    {node.grants
                      .filter((g) => g.kind !== 'ability')
                      .map((g, i) => (
                        <p key={i} className={styles.grants}>{grantText(g)}</p>
                      ))}
                    {!check.ok && status !== 'maxed' && <p className={styles.reason}>{check.reason}</p>}
                  </div>
                }
              >
                <button
                  type="button"
                  aria-pressed={node.id === selectedId}
                  data-status={status}
                  className={cx(nodeTreeStyles.node, STATUS_CLASS[status], node.id === selectedId && nodeTreeStyles.selected)}
                  onClick={() => onSelectNode(node.id)}
                >
                  <span className={nodeTreeStyles.name}>{node.name}</span>
                  <span className={nodeTreeStyles.meta}>
                    {icon !== undefined && <span aria-hidden="true" className={nodeTreeStyles.icon}>{icon}</span>}
                    <span className={styles.kindTag}>{KIND_LABEL[node.kind]}</span>
                    {max > 1 && (
                      <span className={cx(nodeTreeStyles.rank, rank === max && nodeTreeStyles.maxed)}>
                        <span aria-hidden="true">{rank}/{max}</span>
                        <span className="sr-only">(rank {rank} of {max})</span>
                      </span>
                    )}
                  </span>
                </button>
              </Tooltip>
            ),
          };
        })}
      />

      {selectedNode ? (
        <TalentNodeDetail
          node={selectedNode}
          classId={classId}
          treeName={activeTree.name}
          build={effective}
          budget={budget}
          treeSpent={treeSpent}
          onUpdateBuild={onUpdateBuild}
        />
      ) : (
        <p className={styles.note}>Select a talent to view its details and spend points.</p>
      )}
    </>
  );
}

interface TalentNodeDetailProps {
  readonly node: TalentDef;
  readonly classId: string;
  readonly treeName: string;
  readonly build: TalentBuild;
  readonly budget: number;
  readonly treeSpent: number;
  readonly onUpdateBuild: (build: TalentBuild) => void;
}

function TalentNodeDetail({ node, classId, treeName, build, budget, treeSpent, onUpdateBuild }: TalentNodeDetailProps) {
  const rank = talentRank(build, node.id);
  const max = talentMaxRank(node);
  const status = talentStatus(classId, build, node.id, budget);
  const spendCheck = canSpendPoint(classId, build, node.id, budget);
  const removeCheck = canRemovePoint(classId, build, node.id);
  const abilities = node.grants.flatMap((g) => (g.kind === 'ability' ? [g.ability] : []));

  return (
    <Card className={styles.detail} aria-label={`${node.name} details`} role="region">
      <p className={styles.detailTitle}>
        <strong><Explain id={node.id} reveal /></strong>
        <span className={styles.detailMeta}>
          {KIND_LABEL[node.kind]} · {rank}/{max} · {STATUS_LABEL[status]}
        </span>
      </p>
      <p className={styles.description}>{node.description}</p>
      {node.grants
        .filter((g) => g.kind !== 'ability')
        .map((g, i) => (
          <p key={i} className={styles.grants}>{grantText(g)}</p>
        ))}
      {abilities.length > 0 && (
        <p className={styles.grants}>
          Grants:{' '}
          {abilities.map((id, i) => (
            <span key={id}>
              {i > 0 && ', '}
              <Explain id={id} reveal />
            </span>
          ))}
        </p>
      )}
      {!spendCheck.ok && status !== 'maxed' && <p className={styles.reason}>{spendCheck.reason}</p>}
      <div className={styles.actions}>
        <Button
          variant="primary"
          disabledReason={spendCheck.ok ? null : spendCheck.reason}
          onClick={() => onUpdateBuild(spendPoint(classId, build, node.id, budget))}
        >
          Spend point
        </Button>
        <Button
          variant="secondary"
          disabledReason={removeCheck.ok ? null : removeCheck.reason}
          onClick={() => onUpdateBuild(removePoint(classId, build, node.id))}
        >
          Remove point
        </Button>
        <Button
          variant="secondary"
          disabledReason={treeSpent === 0 ? `No points spent in ${treeName}.` : null}
          onClick={() => onUpdateBuild(resetTalentTree(build, node.tree))}
        >
          Reset {treeName}
        </Button>
      </div>
    </Card>
  );
}
