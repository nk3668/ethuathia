import { useState } from 'react';
import type { ReactNode } from 'react';
import { BUILDINGS, buildingNodes, CONTRACTS, maxRank, opensBuilding, opensTier, TREE_KIND_INFO, UPGRADE_HELP, UPGRADES } from '../../content';
import type { TierGate, UpgradeNodeDef } from '../../content';
import { formatNumber } from '../../core';
import {
  canBeGoal,
  canPurchase,
  describeGate,
  formatCurrencies,
  gateGoal,
  HIDDEN_GATE_GOAL,
  isTierQuestHidden,
  nextRankCost,
  nodeCost,
  nodeStatus,
  owns,
  questOffer,
  rankOf,
  respecBlock,
  respecPlan,
  resetPlan,
  shortfall,
} from '../../meta';
import type { Currencies, NodeStatus, Profile } from '../../meta';
import { Button, Card, nodeTreeStyles, Tooltip } from '../kit';
import { cx } from '../kit/cx';
import type { PrepareHubTab } from '../prepare/types';
import { FRAGMENTS_ICON } from '../shell/fragments';
import { useProfileStore } from '../stores/profileStore';
import { useRunActive } from '../stores/runStore';
import { HorizontalChainGraph } from './HorizontalChainGraph';
import { NodeFacts, NodeTooltip } from './NodeFacts';
import { PinGoalButton } from './PinGoalButton';
import { feeText, nodeKindTag, roman, shortNodeEffect, STATUS_TEXT } from './nodeText';
import { QuestAction } from './QuestAction';
import { buildingProgress, buildTierBands, connectedPath } from './treeBands';
import type { TierBandGroup } from './treeBands';
import styles from './UpgradeTree.module.css';

const STATUS_ICON: Readonly<Partial<Record<NodeStatus, string>>> = { owned: '✓', locked: '🔒', available: '●' };

export interface UpgradeTreeProps {
  /** The building whose tree to draw (`building.guild_hall`). */
  buildingId: string;
  /** Optional Prepare Hub tab switcher for one-click quest shortcuts (ETH-384). */
  onOpenTab?(tab: PrepareHubTab): void;
}

/**
 * A building's upgrade tree organized into real Building Tier bands (ETH-384 Option 3):
 * each tier separates standalone direct upgrades (grid) from connected dependency chains
 * (`HorizontalChainGraph`). Locked tiers collapse behind a **Preview** toggle until opened;
 * the affordable badge toggles an affordable-only highlight; double-clicking an available node
 * buys it immediately.
 */
export function UpgradeTree({ buildingId, onOpenTab }: UpgradeTreeProps) {
  const profile = useProfileStore((s) => s.profile);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [expandedLocked, setExpandedLocked] = useState<ReadonlySet<number>>(() => new Set());
  const nodes = buildingNodes(buildingId);
  if (nodes.length === 0) return <p className={styles.empty}>Nothing to build here yet.</p>;

  const building = BUILDINGS.get(buildingId);
  const bands = buildTierBands(building, nodes, profile);
  const affordableIds = new Set(nodes.filter((n) => canPurchase(profile, n.id).ok).map((n) => n.id));
  const highlight =
    hovered !== null
      ? connectedPath(nodes, hovered)
      : affordableOnly && affordableIds.size > 0
        ? { nodes: affordableIds, edges: new Set<string>() }
        : connectedPath(nodes, selected);
  const selectedNode = selected !== null && UPGRADES.has(selected) ? UPGRADES.get(selected) : null;

  const toggleBand = (bandNum: number) => {
    setExpandedLocked((prev) => {
      const next = new Set(prev);
      if (next.has(bandNum)) next.delete(bandNum);
      else next.add(bandNum);
      return next;
    });
  };

  return (
    <div className={styles.tree}>
      <TreeHeader
        buildingId={buildingId}
        profile={profile}
        affordableOnly={affordableOnly}
        onToggleAffordable={() => setAffordableOnly((v) => !v)}
      />
      <div className={styles.workspace}>
        <div role="list" aria-label="Upgrades" className={styles.bands}>
          {bands.map((band) => (
            <TierBandSection
              key={band.band}
              band={band}
              buildingId={buildingId}
              profile={profile}
              selected={selected}
              collapsed={band.gate !== null && !expandedLocked.has(band.band)}
              onToggleExpand={() => toggleBand(band.band)}
              onOpenTab={onOpenTab}
              highlight={highlight}
              onSelect={(id, keepOpen) => setSelected(keepOpen ? id : id === selected ? null : id)}
              onHover={setHovered}
            />
          ))}
        </div>
        <div className={styles.inspector}>
          {selectedNode ? (
            <NodeDetail node={selectedNode} profile={profile} />
          ) : (
            <p className={styles.hint}>Select an upgrade to inspect it, or double-click an available one to buy.</p>
          )}
        </div>
      </div>
    </div>
  );
}

interface TierBandSectionProps {
  band: TierBandGroup;
  buildingId: string;
  profile: Profile;
  selected: string | null;
  collapsed: boolean;
  onToggleExpand(): void;
  onOpenTab?(tab: PrepareHubTab): void;
  highlight: ReturnType<typeof connectedPath>;
  onSelect(id: string, keepOpen?: boolean): void;
  onHover(id: string | null): void;
}

function TierBandSection({
  band,
  buildingId,
  profile,
  selected,
  collapsed,
  onToggleExpand,
  onOpenTab,
  highlight,
  onSelect,
  onHover,
}: TierBandSectionProps) {
  const both = band.standalone.length > 0 && band.chains.length > 0;
  const tierQuest =
    band.gate === null
      ? undefined
      : CONTRACTS.all().find((c) => opensBuilding(c) === buildingId && opensTier(c) === band.gate?.fromTier);

  return (
    <section
      className={styles.band}
      data-locked={band.gate !== null ? 'true' : undefined}
      data-collapsed={collapsed ? 'true' : undefined}
      aria-label={`Tier ${roman(band.band)}`}
    >
      <div className={styles.bandHeader}>
        {band.gate !== null ? (
          <GateHeader gate={band.gate} buildingId={buildingId} band={band.band} />
        ) : (
          <div className={styles.bandTitleRow}>
            <h3 className={styles.bandTitle}>Tier {roman(band.band)}</h3>
            {band.fresh && (
              <>
                <span className={styles.fresh}>New</span>
                <span className="sr-only">Tier {roman(band.band)} just opened.</span>
              </>
            )}
          </div>
        )}
        <div className={styles.bandControls}>
          {band.gate !== null ? (
            <>
              <span className={styles.bandProgress}>
                {band.totalCount} {band.totalCount === 1 ? 'upgrade' : 'upgrades'}
              </span>
              {tierQuest !== undefined && <QuestAction quest={tierQuest} onOpenTab={onOpenTab} />}
              <Button variant="ghost" aria-expanded={!collapsed} onClick={onToggleExpand}>
                {collapsed ? 'Preview ▸' : 'Hide ▾'}
              </Button>
            </>
          ) : (
            <span className={styles.bandProgress}>
              {band.ownedCount}/{band.totalCount} bought
            </span>
          )}
        </div>
      </div>

      {!collapsed && band.standalone.length > 0 && (
        <div className={styles.bandGroup}>
          {both && <p className={styles.sectionLabel}>Direct upgrades</p>}
          <div className={styles.standaloneGrid}>
            {band.standalone.map((node) => (
              <div
                key={node.id}
                role="listitem"
                data-path={highlight === null ? undefined : highlight.nodes.has(node.id) ? 'active' : 'dim'}
                className={styles.standaloneCell}
              >
                <TreeNode
                  node={node}
                  profile={profile}
                  crossBandReqs={[]}
                  selected={node.id === selected}
                  onSelect={(keepOpen) => onSelect(node.id, keepOpen)}
                  onHover={onHover}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {!collapsed && band.chains.length > 0 && (
        <div className={styles.bandGroup}>
          {both && <p className={styles.sectionLabel}>Upgrade paths</p>}
          <HorizontalChainGraph
            chains={band.chains}
            profile={profile}
            highlight={highlight}
            renderNode={(entry) => (
              <TreeNode
                node={entry.node}
                profile={profile}
                crossBandReqs={entry.crossBandReqs}
                selected={entry.node.id === selected}
                onSelect={(keepOpen) => onSelect(entry.node.id, keepOpen)}
                onHover={onHover}
              />
            )}
          />
        </div>
      )}
    </section>
  );
}

/** The tree's kind, bought/affordable counters, and Reset tree. */
function TreeHeader({
  buildingId,
  profile,
  affordableOnly,
  onToggleAffordable,
}: {
  buildingId: string;
  profile: Profile;
  affordableOnly: boolean;
  onToggleAffordable(): void;
}) {
  const runActive = useRunActive();
  const doReset = useProfileStore((s) => s.resetTree);
  const info = TREE_KIND_INFO[BUILDINGS.get(buildingId).kind];
  const progress = buildingProgress(profile, buildingId);
  const plan = resetPlan(profile, buildingId);
  const reason = respecBlock({ runActive }) ?? (plan === null ? 'Nothing in this tree is bought yet.' : null);
  return (
    <div className={styles.header}>
      <Tooltip content={info.about}>
        <span tabIndex={0} className={styles.kind}>
          <span aria-hidden="true">{BUILDINGS.get(buildingId).kind === 'foundations' ? '▣' : '✦'} </span>
          {info.name} tree
        </span>
      </Tooltip>
      <span className={styles.progressCount}>
        {progress.owned}/{progress.total} bought
      </span>
      {progress.affordable > 0 && (
        <Tooltip content="Highlight affordable upgrades only.">
          <button
            type="button"
            aria-pressed={affordableOnly}
            className={cx(styles.affordableToggle, affordableOnly && styles.affordableToggleActive)}
            onClick={onToggleAffordable}
          >
            {progress.affordable} affordable
          </button>
        </Tooltip>
      )}
      <Button disabledReason={reason} onClick={() => doReset(buildingId, runActive)}>
        Reset tree
      </Button>
      {plan !== null && reason === null && (
        <span className={styles.respecNote}>
          Refunds {formatCurrencies(plan.refund)} with {feeText(plan.fee)}.
        </span>
      )}
    </div>
  );
}

interface TreeNodeProps {
  node: UpgradeNodeDef;
  profile: Profile;
  crossBandReqs: readonly string[];
  selected: boolean;
  onSelect(keepOpen?: boolean): void;
  onHover(id: string | null): void;
}

const STATUS_CLASS: Readonly<Partial<Record<NodeStatus, string>>> = {
  owned: nodeTreeStyles.owned,
  available: nodeTreeStyles.available,
  locked: nodeTreeStyles.locked,
  excluded: nodeTreeStyles.excluded,
};

function TreeNode({ node, profile, crossBandReqs, selected, onSelect, onHover }: TreeNodeProps) {
  const buy = useProfileStore((s) => s.purchase);
  const runActive = useRunActive();
  const status = nodeStatus(profile, node.id);
  const rank = rankOf(profile, node.id);
  const max = maxRank(node);
  const kindTag = nodeKindTag(node);
  // A partly bought ranked node is still "available" for its next rank; its check mark shows what is owned.
  const icon = status === 'owned' || rank > 0 ? '✓' : STATUS_ICON[status];
  const price = nextRankCost(profile, node.id) ?? nodeCost(node);
  const allCrossMet = crossBandReqs.every((id) => owns(profile, id));
  const pinned = profile.goal.pinned === node.id && canBeGoal(profile, node.id);
  return (
    <Tooltip placement="bottom" content={<NodeTooltip node={node} profile={profile} status={status} />}>
      <button
        type="button"
        aria-pressed={selected}
        data-status={status}
        className={cx(nodeTreeStyles.node, STATUS_CLASS[status], selected && nodeTreeStyles.selected)}
        onClick={() => onSelect()}
        onDoubleClick={() => {
          if (!runActive && canPurchase(profile, node.id).ok) {
            buy(node.id);
            onSelect(true);
          }
        }}
        onMouseEnter={() => onHover(node.id)}
        onMouseLeave={() => onHover(null)}
        onFocus={() => onHover(node.id)}
        onBlur={() => onHover(null)}
      >
        <span className={nodeTreeStyles.name}>{node.name}</span>
        {pinned && (
          <span className={styles.goalMark}>
            <span aria-hidden="true">⚑ </span>Goal
          </span>
        )}
        <span className="sr-only">({STATUS_TEXT[status]})</span>
        {crossBandReqs.length > 0 && (
          <span className={cx(styles.crossReq, allCrossMet && styles.crossReqMet)}>
            <span aria-hidden="true">{allCrossMet ? '✓ ' : '↑ '}</span>
            {crossBandReqs.map((id) => (UPGRADES.has(id) ? UPGRADES.get(id).name : id)).join(', ')}
          </span>
        )}
        <span className={styles.effect}>{shortNodeEffect(node)}</span>
        <span className={nodeTreeStyles.meta}>
          {icon !== undefined && (
            <span aria-hidden="true" className={nodeTreeStyles.icon}>
              {icon}
            </span>
          )}
          {status !== 'owned' && <Cost cost={price} short={status === 'expensive' ? shortfall(profile.currencies, price) : null} />}
          <span className={cx(nodeTreeStyles.rank, rank >= max && nodeTreeStyles.maxed)}>
            {max > 1 ? (
              <>
                <span aria-hidden="true">
                  {rank}/{max}
                </span>
                <span className="sr-only">
                  (rank {rank} of {max})
                </span>
              </>
            ) : (
              <>
                {kindTag !== null && <span className={styles.kindTag}>{kindTag}</span>}
                <span aria-hidden="true"> {rank > 0 ? '1/1' : '0/1'}</span>
                <span className="sr-only"> (one-time)</span>
              </>
            )}
          </span>
        </span>
      </button>
    </Tooltip>
  );
}

/**
 * The locked tier band header: "Tier II — locked: <goal>", with the full requirement, tier quest
 * status, and Building Tiers explanation in its tooltip.
 */
function GateHeader({ gate, buildingId, band }: { gate: TierGate; buildingId: string; band: number }) {
  const profile = useProfileStore((s) => s.profile);
  const quest = CONTRACTS.all().find((c) => opensBuilding(c) === buildingId && opensTier(c) === gate.fromTier);
  const offer = quest === undefined ? null : questOffer(profile, quest);
  const hidden = isTierQuestHidden(profile, buildingId, gate.fromTier);
  return (
    <Tooltip
      content={
        <div className={styles.tooltip}>
          <p className={styles.tooltipTitle}>
            <strong>Tier {roman(band)}</strong> · Locked
          </p>
          {!hidden && <p className={styles.reason}>{describeGate(gate)}</p>}
          {!hidden && quest !== undefined && offer !== null && (
            <p className={styles.help}>
              Quest: <strong>{quest.name}</strong>.{' '}
              {offer.state === 'offered' ? 'Take it as a contract on the Prepare screen.' : offer.state === 'locked' ? `Not offered yet. ${offer.need}.` : ''}
            </p>
          )}
          <p className={styles.help}>
            {UPGRADE_HELP.tiers.name}: {UPGRADE_HELP.tiers.about}
          </p>
        </div>
      }
    >
      <div tabIndex={0} className={styles.gateHeader}>
        <span aria-hidden="true">🔒 </span>
        Tier {roman(band)} — locked: {hidden ? HIDDEN_GATE_GOAL : gateGoal(gate)}
      </div>
    </Tooltip>
  );
}

/** A compact price: "♛ 120", with any part the player can't pay in the danger color and marked. */
function Cost({ cost, short }: { cost: Currencies; short: Currencies | null }) {
  const parts: ReactNode[] = [];
  const part = (key: string, icon: string, tone: string | undefined, n: number, lacking: boolean, label: string) =>
    parts.push(
      <span key={key} className={cx(styles.costPart, lacking && styles.lacking)}>
        <span aria-hidden="true" className={tone}>
          {icon}
        </span>
        <span className="sr-only">{label}</span> {formatNumber(n)}
        {lacking && <span className="sr-only"> (not enough)</span>}
      </span>,
    );
  if (cost.renown > 0) part('renown', '♛', styles.renown, cost.renown, (short?.renown ?? 0) > 0, 'Renown');
  if (cost.trophies > 0) part('trophies', '☠', styles.trophies, cost.trophies, (short?.trophies ?? 0) > 0, 'Trophies');
  if (cost.fragments > 0) part('fragments', FRAGMENTS_ICON, styles.fragments, cost.fragments, (short?.fragments ?? 0) > 0, 'Chart Fragments');
  for (const [deity, n] of Object.entries(cost.favor)) {
    part(deity, '♨', styles.favor, n, (short?.favor[deity] ?? 0) > 0, 'Favor');
  }
  return <span className={styles.cost}>{parts}</span>;
}

function NodeDetail({ node, profile }: { node: UpgradeNodeDef; profile: Profile }) {
  const buy = useProfileStore((s) => s.purchase);
  const doRespec = useProfileStore((s) => s.respec);
  const runActive = useRunActive();
  const status = nodeStatus(profile, node.id);
  const check = canPurchase(profile, node.id);
  const group = node.exclusiveGroup;
  const plan = group !== undefined ? respecPlan(profile, group) : null;
  const showRespec = plan !== null && (owns(profile, node.id) || status === 'excluded');
  const rank = rankOf(profile, node.id);
  const ranked = maxRank(node) > 1;
  const price = nextRankCost(profile, node.id) ?? nodeCost(node);

  return (
    <Card className={styles.detail} aria-label={`${node.name} details`} role="region">
      <p className={styles.detailTitle}>
        <strong>
          {node.name}
          {ranked && rank > 0 ? ` ${roman(rank)}` : ''}
        </strong>
        <span className={styles.detailStatus}>
          {STATUS_ICON[status] !== undefined && status !== 'available' && <span aria-hidden="true">{STATUS_ICON[status]} </span>}
          {STATUS_TEXT[status]}
        </span>
      </p>
      <p className={styles.description}>{node.description}</p>
      <NodeFacts node={node} profile={profile} />
      {!check.ok && status !== 'owned' && <p className={styles.reason}>{check.reason}</p>}
      <div className={styles.actions}>
        {status !== 'owned' && status !== 'excluded' && (
          <Button variant="primary" disabledReason={check.ok ? undefined : check.reason} onClick={() => buy(node.id)}>
            Buy {ranked ? `rank ${roman(rank + 1)} ` : ''}for {formatCurrencies(price)}
          </Button>
        )}
        {showRespec && (
          <Button disabledReason={respecBlock({ runActive })} onClick={() => doRespec(plan.group, runActive)}>
            Respec: give up {UPGRADES.get(plan.chosen).name}
          </Button>
        )}
        <PinGoalButton nodeId={node.id} />
      </div>
      {showRespec && (
        <p className={styles.respecNote}>
          Respec gives up {plan.removed.map((id) => UPGRADES.get(id).name).join(', ')} and pays back{' '}
          {formatCurrencies(plan.refund)}, with {feeText(plan.fee)}.
        </p>
      )}
    </Card>
  );
}
