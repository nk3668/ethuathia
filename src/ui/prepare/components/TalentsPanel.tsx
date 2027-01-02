import { useState } from 'react';
import {
  classTalentTrees,
  MAX_TALENT_ROWS,
  TALENTS,
  talentMaxRank,
  treeTalents,
} from '../../../content';
import type { TalentDef, TalentTreeDef } from '../../../content';
import {
  availableClasses,
  canRemovePoint,
  canSpendPoint,
  effectiveSlotTalents,
  masteryOf,
  MAX_PARTY_SIZE,
  partySize,
  pointsInTree,
  pointsSpent,
  RANDOM_PICK,
  removePoint,
  resetTalents,
  resetTalentTree,
  spendPoint,
  talentRank,
  talentStatus,
  adventurerName,
  withoutBuild,
} from '../../../meta';
import type { RecruitPick, TalentBuild, TalentStatus } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { grantText } from '../../codex/renderers/talent';
import { Button, Card } from '../../kit';
import type { NodeTreeHighlight } from '../../kit';
import { SlotBadge } from '../../shell/SlotBadge';
import type { PreparePanelProps } from '../types';
import { KIND_LABEL } from './talentText';
import { TalentTreeView } from './TalentTreeView';
import styles from './TalentsPanel.module.css';

const STATUS_LABEL: Readonly<Record<TalentStatus, string>> = {
  maxed: 'Maxed',
  ranked: 'Invested',
  available: 'Available',
  excluded: 'Excluded',
  locked: 'Locked',
};

/** Mastery points a chosen slot has not spent yet (ETH-217). */
function unspentFor(profile: PreparePanelProps['profile'], classId: string, pick: RecruitPick): number {
  return Math.max(0, masteryOf(profile, classId).points - pointsSpent(effectiveSlotTalents(profile, classId, pick.talents)));
}

/**
 * Prepare screen talent tree editor (ETH-088, shown once Training Grounds is owned):
 * lets each chosen party slot spend Class Mastery points across its three talent trees.
 */
export function TalentsPanel({ profile, choices, update, unlinkBuildSlot, activeSlot: controlledSlot, onSelectSlot, singleSlot, onOpenTab }: PreparePanelProps) {
  const party = choices.party;
  const slotCount = Math.min(partySize(profile), MAX_PARTY_SIZE);
  const classes = availableClasses(profile);
  const [innerSlot, setInnerSlot] = useState(0);
  const [treeIndex, setTreeIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rawSlot = controlledSlot ?? innerSlot;
  const activeSlot = Math.min(Math.max(0, rawSlot), Math.max(0, slotCount - 1));
  const selectSlot = (slot: number) => {
    if (onSelectSlot !== undefined) onSelectSlot(slot);
    else setInnerSlot(slot);
    setTreeIndex(0);
    setSelectedId(null);
  };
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
      {singleSlot !== true && (
        <div className={styles.tabs} role="group" aria-label="Party member talents">
          {Array.from({ length: slotCount }, (_, i) => {
            const slotPick = party.slots[i] ?? RANDOM_PICK;
            const slotCls = slotPick.classId === null ? undefined : classes.find((c) => c.id === slotPick.classId);
            return (
              <Button
                key={i}
                variant="secondary"
                pressed={i === activeSlot}
                onClick={() => selectSlot(i)}
              >
                <SlotBadge slot={i + 1} />
                <span className="sr-only">{i + 1}</span> {adventurerName(profile, slotPick) ?? (slotCls === undefined ? 'Random' : slotCls.name)}
                {slotCls !== undefined && unspentFor(profile, slotCls.id, slotPick) > 0 ? ` (${unspentFor(profile, slotCls.id, slotPick)} unspent)` : ''}
              </Button>
            );
          })}
        </div>
      )}
      {cls === undefined ? (
        <div className={styles.emptyClass}>
          <p className={styles.note}>
            Pick a class to set its talents. Random recruits roll a build from the guild&rsquo;s Mastery points for their class when you descend.
          </p>
          <div className={styles.quickClassRow} role="group" aria-label="Quick-pick class for talents">
            {classes.map((c) => (
              <Button
                key={c.id}
                variant="secondary"
                onClick={() => {
                  setSlot(activeSlot, { ...withoutBuild(pick), classId: c.id });
                  unlinkBuildSlot(activeSlot);
                }}
              >
                {c.name}
                <span className={styles.quickClassMastery}>M{masteryOf(profile, c.id).level}</span>
              </Button>
            ))}
          </div>
          {onOpenTab !== undefined && (
            <Button variant="ghost" onClick={() => onOpenTab('embark')}>
              Choose a class on Embark →
            </Button>
          )}
        </div>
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
          onSelectNode={(id, keepOpen) => setSelectedId((prev) => (!keepOpen && prev === id ? null : id))}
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
  readonly onSelectNode: (id: string, keepOpen?: boolean) => void;
  readonly onUpdateBuild: (build: TalentBuild) => void;
}

function connectedTalentPath(nodes: readonly TalentDef[], activeId: string | null): NodeTreeHighlight | null {
  if (activeId === null) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const start = byId.get(activeId);
  if (start === undefined) return null;
  const activeNodes = new Set<string>([activeId]);
  const activeEdges = new Set<string>();
  const up = [activeId];
  while (up.length > 0) {
    const id = up.pop() as string;
    const node = byId.get(id);
    if (node === undefined) continue;
    for (const reqId of node.requires ?? []) {
      if (!byId.has(reqId)) continue;
      activeEdges.add(`${reqId}>${id}`);
      if (!activeNodes.has(reqId)) {
        activeNodes.add(reqId);
        up.push(reqId);
      }
    }
  }
  const down = [activeId];
  while (down.length > 0) {
    const id = down.pop() as string;
    for (const node of nodes) {
      if (!(node.requires ?? []).includes(id)) continue;
      activeEdges.add(`${id}>${node.id}`);
      if (!activeNodes.has(node.id)) {
        activeNodes.add(node.id);
        down.push(node.id);
      }
    }
  }
  if (start.exclusiveGroup !== undefined) {
    for (const node of nodes) {
      if (node.exclusiveGroup === start.exclusiveGroup) activeNodes.add(node.id);
    }
  }
  return activeEdges.size === 0 ? null : { nodes: activeNodes, edges: activeEdges };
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
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const trees = classTalentTrees(classId);
  const mastery = masteryOf(profile, classId);
  const budget = mastery.points;
  const effective = effectiveSlotTalents(profile, classId, pick.talents);
  const spent = pointsSpent(effective);

  if (trees.length === 0) {
    return <p className={styles.note}>{className} talent trees are not added yet.</p>;
  }

  const safeTreeIndex = treeIndex >= trees.length ? 0 : treeIndex;
  const activeTree = (trees[safeTreeIndex] ?? trees[0]) as TalentTreeDef;
  const nodes = treeTalents(activeTree.id);
  const highlight = connectedTalentPath(nodes, hoveredId ?? selectedId);
  const rows = Math.max(MAX_TALENT_ROWS, ...nodes.map((n) => n.row));
  const candidateNode = selectedId !== null && TALENTS.has(selectedId) ? TALENTS.get(selectedId) : null;
  const selectedNode = candidateNode !== null && trees.some((t) => t.id === candidateNode.tree) ? candidateNode : null;
  const treeSpent = pointsInTree(effective, activeTree.id);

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

      <div className={styles.workspace}>
        <TalentTreeView
          classId={classId}
          treeId={activeTree.id}
          treeName={activeTree.name}
          nodes={nodes}
          rows={rows}
          effective={effective}
          budget={budget}
          selectedId={selectedId}
          highlight={highlight}
          onHover={setHoveredId}
          onSelectNode={onSelectNode}
          onUpdateBuild={onUpdateBuild}
        />
        <div className={styles.inspector}>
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
            <p className={styles.note}>Select a talent to inspect it. Double-click to spend a point, right-click to remove one.</p>
          )}
        </div>
      </div>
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
