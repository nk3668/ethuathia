import { useShallow } from 'zustand/react/shallow';
import { BOUNTIES, CONTRACTS, GOLD_PER_TROPHY, ITEMS } from '../../content';
import { formatNumber } from '../../core';
import type { RewardAmounts } from '../../sim';
import { Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { useUiStore } from '../stores/uiStore';
import { goodsNoun } from './goodsText';
import { contractRewardText, questAmount } from './logText/quests';
import { currencyName } from './runSummaryText';
import styles from './RunStatusPill.module.css';

function formatMultiplier(multiplier: number): string {
  const rounded = Math.round(multiplier * 100) / 100;
  return `×${Number.isInteger(rounded) ? rounded.toFixed(0) : String(rounded)}`;
}

function formatRewardList(reward: RewardAmounts): string {
  const parts = Object.entries(reward)
    .filter(([, amount]) => amount > 0)
    .map(([key, amount]) => `${questAmount(amount)} ${currencyName(key)}`);
  return parts.length === 0 ? 'No currency reward' : parts.join(', ');
}

/**
 * Compact run status & objective pill (ETH-222) anchored top-left over the dungeon map.
 * Auto-hides while ETH-206 targeting or a sim error banner is active so map overlays never collide.
 */
export function RunStatusPill() {
  const targetingActive = useUiStore((s) => s.targeting !== null);
  const error = useSimStore((s) => s.error);
  const data = useSimStore(
    useShallow((s) => {
      const snap = s.snapshot;
      if (snap === null) return null;
      return {
        explored: snap.floor.explored,
        contracts: snap.domains.quests.contracts,
        bounties: snap.domains.quests.bounties,
        leaving: snap.domains.run.leaving,
        ended: snap.domains.run.end !== null,
        rewardMultiplier: snap.domains.stats.rewardMultiplier,
        runModifiers: snap.domains.stats.runModifiers,
        gold: snap.domains.items.gold,
      };
    }),
  );

  if (data === null || targetingActive || error !== null) return null;

  const percent = Math.round(data.explored.fraction * 100);
  const allContractsDone = data.contracts.length > 0 && data.contracts.every((c) => c.complete);
  const showMultiplier = data.rewardMultiplier > 1 || data.runModifiers.length > 0;
  const goldTrophies = Math.floor(data.gold / GOLD_PER_TROPHY);

  return (
    <section className={styles.pill} aria-label="Run status">
      <Tooltip
        placement="bottom-start"
        content={
          <>
            <strong>Floor explored: {percent}%</strong>
            <br />
            {data.explored.seen} of {data.explored.total} walkable tiles seen on this floor.
          </>
        }
      >
        <span className={styles.chip} tabIndex={0}>
          <span className={styles.label}>Map</span>{' '}
          <span className={styles.num}>{percent}%</span>
          <span className={styles.miniBar} aria-hidden="true">
            <span className={styles.miniFill} style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
          </span>
        </span>
      </Tooltip>

      {data.leaving && !data.ended && (
        <Tooltip
          placement="bottom-start"
          content="The party has turned back and is climbing out of the dungeon to bank all at-risk earnings."
        >
          <span className={`${styles.chip} ${styles.returning}`} tabIndex={0}>
            <span aria-hidden="true">⇡</span> Returning
          </span>
        </Tooltip>
      )}

      {data.contracts.map((c) => {
        const def = CONTRACTS.has(c.contract) ? CONTRACTS.get(c.contract) : undefined;
        const name = def?.name ?? c.contract;
        const progress = c.target > 1 ? ` ${c.current}/${c.target}` : '';
        return (
          <Tooltip
            key={c.contract}
            placement="bottom-start"
            content={
              <>
                <strong>{name}</strong>
                {def?.description !== undefined && (
                  <>
                    <br />
                    {def.description}
                  </>
                )}
                <br />
                Status:{' '}
                {c.complete
                  ? 'Complete (walk back out to claim victory)'
                  : c.impossible
                    ? def?.objective.kind === 'gather'
                      ? `${c.current} of ${c.target}. Can’t be completed this run: ${data.leaving ? `the party is heading out without enough ${goodsNoun(def.objective.item)}` : `too few ${goodsNoun(def.objective.item)} are left to find`}, so leaving counts as a retreat`
                      : def?.objective.kind === 'recover'
                        ? `Can’t be completed this run: the ${ITEMS.get(def.objective.item).name} has been left behind, so leaving counts as a retreat`
                        : 'Can’t be completed this run: the stairs to it have collapsed, so leaving counts as a retreat'
                    : `${c.current} of ${c.target}`}
                .{def?.objective.kind === 'gather' && ' Only goods carried by living adventurers count.'}
                <br />
                Reward: {contractRewardText(c.reward, c.depthBonus, formatRewardList)}.
              </>
            }
          >
            <span className={styles.chip} data-complete={c.complete || undefined} tabIndex={0}>
              <span aria-hidden="true">{c.complete ? '✓' : c.impossible ? '✕' : '◇'}</span> {name}
              {!c.complete && !c.impossible && <span className={styles.num}>{progress}</span>}
              {c.impossible && <span className={styles.muted}> · Can’t be completed</span>}
              {c.complete && allContractsDone && !data.leaving && !data.ended && (
                <span className={styles.muted}> · Head out</span>
              )}
            </span>
          </Tooltip>
        );
      })}

      {data.bounties?.map((b) => {
        const def = BOUNTIES.has(b.bounty) ? BOUNTIES.get(b.bounty) : undefined;
        const name = def?.name ?? b.bounty;
        return (
          <Tooltip
            key={b.bounty}
            placement="bottom-start"
            content={
              <>
                <strong>Bounty: {name}</strong>
                {def !== undefined && (
                  <>
                    <br />
                    {def.description}
                  </>
                )}
                <br />
                Status: {b.complete ? 'Done' : `${b.current} of ${b.target}`}.
                <br />
                Reward: {formatRewardList(b.reward)}. Omens multiply it. It does not count for victory.
              </>
            }
          >
            <span className={styles.chip} data-complete={b.complete || undefined} tabIndex={0}>
              <span aria-hidden="true">{b.complete ? '✓' : '☐'}</span> <span className={styles.label}>Bounty</span> {name}
              {!b.complete && b.target > 1 && <span className={styles.num}> {b.current}/{b.target}</span>}
            </span>
          </Tooltip>
        );
      })}

      {showMultiplier && (
        <Tooltip
          placement="bottom-start"
          content={
            <>
              <strong>Omen multiplier: {formatMultiplier(data.rewardMultiplier)}</strong>
              <br />
              Applied to every currency earned during this run.
              {data.runModifiers.length > 0 && (
                <ul className={styles.modList}>
                  {data.runModifiers.map((m) => (
                    <li key={m.key}>{m.text}</li>
                  ))}
                </ul>
              )}
            </>
          }
        >
          <span className={`${styles.chip} ${styles.omen}`} tabIndex={0}>
            <span aria-hidden="true">✦</span> <span className={styles.num}>{formatMultiplier(data.rewardMultiplier)}</span>
          </span>
        </Tooltip>
      )}

      {data.gold > 0 && (
        <Tooltip
          placement="bottom-start"
          content={
            <>
              <strong>In-run Gold: {formatNumber(data.gold)}g</strong>
              <br />
              Converts to {formatNumber(goldTrophies)} {goldTrophies === 1 ? 'Trophy' : 'Trophies'} on victory or retreat (
              {GOLD_PER_TROPHY} gold = 1 Trophy, not multiplied by Omens). All gold is lost on a wipe.
            </>
          }
        >
          <span className={`${styles.chip} ${styles.gold}`} tabIndex={0}>
            <span aria-hidden="true">●</span> <span className={styles.num}>{formatNumber(data.gold)}g</span>
          </span>
        </Tooltip>
      )}
    </section>
  );
}
