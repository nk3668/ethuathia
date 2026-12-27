/**
 * Sticky Launch Bar for the Prepare Expedition Hub (ETH-384): stays pinned beneath every camp
 * tab with a live expedition summary, clickable readiness nudges, and the primary Descend CTA.
 */
import type { RefObject } from 'react';
import { multiplierText } from '../../meta';
import { Button, Tooltip } from '../kit';
import type { ExpeditionSummary, TownReadyInfo, UnspentTalentInfo } from './hubSummary';
import styles from './PrepareScreen.module.css';
import type { PrepareHubTab } from './types';

export interface LaunchBarProps {
  readonly summary: ExpeditionSummary;
  readonly unspent: UnspentTalentInfo;
  readonly townReady: TownReadyInfo;
  readonly activeTab: PrepareHubTab;
  readonly descendRef: RefObject<HTMLButtonElement | null>;
  onOpenTab(tab: PrepareHubTab): void;
  onDescend(): void;
}

export function LaunchBar({
  summary,
  unspent,
  townReady,
  activeTab,
  descendRef,
  onOpenTab,
  onDescend,
}: LaunchBarProps) {
  const showTalentNudge = unspent.total > 0 && activeTab !== 'builds';
  const showTownNudge = (townReady.fresh || townReady.affordableCount > 0) && activeTab !== 'town';
  const contractLabel = `${summary.contractCount} ${summary.contractCount === 1 ? 'contract' : 'contracts'}`;
  const supplyLabel = `${summary.packedSupplies} ${summary.packedSupplies === 1 ? 'supply' : 'supplies'} packed`;

  return (
    <footer className={styles.launchBar} aria-label="Launch run">
      <div className={styles.summary} aria-label="Expedition summary">
        <Tooltip content="Party size and selected classes for the next run.">
          <span tabIndex={0} className={styles.summaryItem}>
            {summary.partyText}
          </span>
        </Tooltip>
        <span aria-hidden="true" className={styles.summaryDot}>·</span>
        {activeTab !== 'embark' ? (
          <Tooltip content="Open Embark to change dungeon or Omens.">
            <button type="button" className={styles.summaryLink} onClick={() => onOpenTab('embark')}>
              <span>{summary.dungeonName}</span>
              <span className={styles.difficultyChip} data-tier={summary.difficultyTier}>
                {summary.difficultyLabel}
              </span>
            </button>
          </Tooltip>
        ) : (
          <Tooltip content="Chosen dungeon and expected difficulty tier.">
            <span tabIndex={0} className={styles.summaryItem}>
              <span>{summary.dungeonName}</span>{' '}
              <span className={styles.difficultyChip} data-tier={summary.difficultyTier}>
                {summary.difficultyLabel}
              </span>
            </span>
          </Tooltip>
        )}
        <span aria-hidden="true" className={styles.summaryDot}>·</span>
        <Tooltip content="Contracts selected for this run. All must be completed before exiting for victory.">
          <span tabIndex={0} className={styles.summaryItem}>
            {contractLabel}
          </span>
        </Tooltip>
        {summary.maxExtraFloors > 0 && (
          <>
            <span aria-hidden="true" className={styles.summaryDot}>·</span>
            <Tooltip content="After every contract is complete, each extra floor asks for your approval. The party goes home if you leave the choice unanswered.">
              <span tabIndex={0} className={styles.summaryItem}>
                Up to {summary.maxExtraFloors} extra {summary.maxExtraFloors === 1 ? 'floor' : 'floors'}
              </span>
            </Tooltip>
          </>
        )}
        {summary.hasOmens && (
          <>
            <span aria-hidden="true" className={styles.summaryDot}>·</span>
            <Tooltip content="Total reward multiplier from active Omens.">
              <span tabIndex={0} className={styles.rewardChip}>
                <span aria-hidden="true">✦ </span>
                {multiplierText(summary.rewardMultiplier)}
              </span>
            </Tooltip>
          </>
        )}
        {summary.packedSupplies > 0 && (
          <>
            <span aria-hidden="true" className={styles.summaryDot}>·</span>
            <Tooltip content="Reagents packed from the Guild Hall pantry for this run.">
              <span tabIndex={0} className={styles.summaryItem}>
                {supplyLabel}
              </span>
            </Tooltip>
          </>
        )}
      </div>
      <div className={styles.launchActions}>
        {showTalentNudge && (
          <Tooltip content="Open Builds to spend remaining Mastery points.">
            <Button variant="secondary" className={styles.nudge} onClick={() => onOpenTab('builds')}>
              <span aria-hidden="true">✦ </span>
              {unspent.total} unspent {unspent.total === 1 ? 'talent pt' : 'talent pts'}
            </Button>
          </Tooltip>
        )}
        {showTownNudge && (
          <Tooltip
            content={
              townReady.fresh
                ? 'Open Town to inspect newly unlocked buildings or tiers.'
                : 'Open Town to spend banked currency on affordable upgrades.'
            }
          >
            <Button variant="secondary" className={styles.nudge} onClick={() => onOpenTab('town')}>
              <span aria-hidden="true">♛ </span>
              {townReady.fresh ? 'New in Town' : `${townReady.affordableCount} ready in Town`}
            </Button>
          </Tooltip>
        )}
        <Button ref={descendRef} variant="primary" className={styles.descend} onClick={onDescend}>
          Descend
        </Button>
      </div>
    </footer>
  );
}
