import { buildingNodes, BUILDINGS, CONTRACTS, defName, describeMilestone, describeProgress, tierGateId } from '../../content';
import type { BuildingDef, Milestone } from '../../content';
import { formatNumber } from '../../core';
import { CURRENCY_INFO, isBuildingShown, latestUnlocks, lockingMilestone, milestoneProgress, questOffer, unlockOf } from '../../meta';
import { describeRequirement } from '../../sim';
import { Tabs, Tooltip } from '../kit';
import type { TabItem } from '../kit';
import { FRAGMENTS_ICON, hasEarnedFragments } from '../shell/fragments';
import type { PrepareHubTab } from '../prepare/types';
import { useProfileStore } from '../stores/profileStore';
import { BUILDING_PANELS } from './panels';
import { QuestAction } from './QuestAction';
import styles from './TownPanel.module.css';
import { buildingProgress } from './treeBands';
import { UpgradeTree } from './UpgradeTree';

export interface TownPanelProps {
  /** Hides the banked-currency strip when the TopBar already displays it (e.g. Prepare Hub). */
  hidePurse?: boolean;
  /** Optional Prepare Hub tab switcher for one-click quest shortcuts (ETH-384). */
  onOpenTab?(tab: PrepareHubTab): void;
}

function buildingCurrencyMark(buildingId: string): { icon: string; tone: string } | null {
  const nodes = buildingNodes(buildingId);
  if (nodes.some((n) => (n.cost.trophies ?? 0) > 0)) return { icon: '☠', tone: styles.trophies ?? '' };
  if (nodes.some((n) => (n.cost.fragments ?? 0) > 0)) return { icon: FRAGMENTS_ICON, tone: styles.fragments ?? '' };
  if (nodes.some((n) => (n.cost.renown ?? 0) > 0)) return { icon: '♛', tone: styles.renown ?? '' };
  return null;
}

/**
 * The Town tab (docs/VISUAL-DESIGN.md §5.2): one tab per building, each showing its upgrade
 * tree (or the building's own panel from `BUILDING_PANELS`), and the banked currency to spend.
 * A building still locked by its milestone (ETH-074) has a padlocked tab that says what opens it,
 * unless that would name a locked dungeon (`isBuildingShown`).
 */
export function TownPanel({ hidePurse = false, onOpenTab }: TownPanelProps = {}) {
  const profile = useProfileStore((s) => s.profile);
  const { renown, trophies, fragments } = profile.currencies;
  const fresh = new Set(latestUnlocks(profile).map((u) => u.id));
  // A building is new when it just opened, or when a tier of it did (ETH-170).
  const isFresh = (building: BuildingDef) => fresh.has(building.id) || (building.tierGates ?? []).some((g) => fresh.has(tierGateId(building.id, g.fromTier)));
  // A locked building whose quest lies in a dungeon still shut is left out (ETH-301).
  const shown = BUILDINGS.all().filter((building) => isBuildingShown(profile, building.id));
  const items: TabItem[] = shown.map((building) => {
    const shut = lockingMilestone(profile, building.id);
    if (shut !== null) {
      return {
        id: building.id,
        label: (
          <Tooltip content={`${building.description} Locked: ${describeMilestone(shut, describeRequirement, defName)}.`}>
            <span>
              {building.name}{' '}
              <span aria-hidden="true" className={styles.padlock}>
                🔒
              </span>
              <span className="sr-only">(locked)</span>
            </span>
          </Tooltip>
        ),
        content: <LockedBuilding building={building} milestone={shut} onOpenTab={onOpenTab} />,
      };
    }
    const Panel = BUILDING_PANELS[building.id] ?? UpgradeTree;
    const opened = unlockOf(profile, building.id);
    const progress = buildingProgress(profile, building.id);
    const mark = buildingCurrencyMark(building.id);
    const affordNote = progress.affordable > 0 ? ` ${progress.affordable} affordable upgrade${progress.affordable === 1 ? '' : 's'} now.` : '';
    const about = `${building.description}${opened === undefined ? '' : ` Opened after run ${opened.run}.`}${affordNote}`;
    return {
      id: building.id,
      label: (
        <Tooltip content={about}>
          <span>
            {mark !== null && (
              <span aria-hidden="true" className={mark.tone}>
                {mark.icon}{' '}
              </span>
            )}
            {building.name}
            {progress.affordable > 0 && (
              <span aria-hidden="true" className={styles.affordable}>
                {progress.affordable}
              </span>
            )}
            {isFresh(building) && (
              <>
                {' '}
                <span className={styles.fresh}>New</span>
                <span className="sr-only"> (just opened)</span>
              </>
            )}
          </span>
        </Tooltip>
      ),
      content: <Panel buildingId={building.id} onOpenTab={onOpenTab} />,
    };
  });

  return (
    <div className={styles.town}>
      {profile.history.totals.runs === 0 && (
        <p role="region" aria-label="Earning Town currency" className={styles.firstRunHint}>
          Earn <strong>Renown</strong> (<span aria-hidden="true" className={styles.renown}>♛</span>) from depth, turns, and contracts,
          and <strong>Trophies</strong> (<span aria-hidden="true" className={styles.trophies}>☠</span>) from monsters and gold.
          Descend on your first run, then return here to buy permanent upgrades.
        </p>
      )}
      {!hidePurse && (
        <div role="group" className={styles.purse} aria-label="Banked currency to spend">
          <Tooltip content="Banked Renown, spent in the Guild Hall and the Library.">
            <span tabIndex={0}>
              <span aria-hidden="true" className={styles.renown}>
                ♛
              </span>
              <span className="sr-only">Renown</span> {formatNumber(renown)}
            </span>
          </Tooltip>
          <Tooltip content="Banked Trophies, spent in the Smithy.">
            <span tabIndex={0}>
              <span aria-hidden="true" className={styles.trophies}>
                ☠
              </span>
              <span className="sr-only">Trophies</span> {formatNumber(trophies)}
            </span>
          </Tooltip>
          {hasEarnedFragments(profile) && (
            <Tooltip content={`Banked Chart Fragments. ${CURRENCY_INFO.fragments.about}`}>
              <span tabIndex={0}>
                <span aria-hidden="true" className={styles.fragments}>
                  {FRAGMENTS_ICON}
                </span>
                <span className="sr-only">Chart Fragments</span> {formatNumber(fragments)}
              </span>
            </Tooltip>
          )}
        </div>
      )}
      <Tabs label="Buildings" items={items} />
    </div>
  );
}

/** A building's panel while its milestone is unmet: what opens it and how far along the player is. */
function LockedBuilding({ building, milestone, onOpenTab }: { building: BuildingDef; milestone: Milestone; onOpenTab?(tab: PrepareHubTab): void }) {
  const profile = useProfileStore((s) => s.profile);
  const progress = milestoneProgress(profile);
  return (
    <div className={styles.locked}>
      <p className={styles.lockedTitle}>
        <span aria-hidden="true">🔒 </span>
        {building.name} is locked
      </p>
      <p>{building.description}</p>
      <p>
        Unlocks when you: <strong>{describeMilestone(milestone, describeRequirement, defName)}</strong>
      </p>
      <p className={styles.progress}>{describeProgress(milestone, progress)}</p>
      <QuestHint buildingId={building.id} onOpenTab={onOpenTab} />
    </div>
  );
}

/** For a building with a quest (ETH-093): where to take it, or what is still needed before it is offered. */
function QuestHint({ buildingId, onOpenTab }: { buildingId: string; onOpenTab?(tab: PrepareHubTab): void }) {
  const profile = useProfileStore((s) => s.profile);
  const quest = CONTRACTS.all().find((c) => c.opens === buildingId); // a plain building quest, not a tier quest
  if (quest === undefined) return null;
  const offer = questOffer(profile, quest);
  return (
    <div className={styles.questActionRow}>
      <p>
        Quest: <strong>{quest.name}</strong>.{' '}
        {offer.state === 'offered' ? 'Take it as a contract on the Prepare screen.' : offer.state === 'locked' ? `Not offered yet. ${offer.need}.` : ''}
      </p>
      {offer.state === 'offered' && <QuestAction quest={quest} onOpenTab={onOpenTab} />}
    </div>
  );
}
