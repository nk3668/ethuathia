/**
 * What the town gives this run (ETH-064, ETH-384): every active upgrade's party/run bundles,
 * start perks, and run capacities (XP, contract pay, trade bonus, rations) that `buildRunConfig`
 * applies. Collapses by default once more than 6 bonuses are active so Embark stays compact.
 */
import { useState } from 'react';
import { maxRank } from '../../../content';
import { describeGrant, ownedNodes, rankOf, withOptIns } from '../../../meta';
import { Explain } from '../../codex/Explain';
import { Button } from '../../kit';
import { townRunGrants } from '../hubSummary';
import styles from '../panels.module.css';
import type { PreparePanelProps } from '../types';

const COLLAPSE_THRESHOLD = 6;

export function TownPanel({ profile, choices }: PreparePanelProps) {
  const [userExpanded, setUserExpanded] = useState<boolean | null>(null);
  const active = withOptIns(profile, choices.optIns);
  const nodes = ownedNodes(active).filter((node) => townRunGrants(node).length > 0);
  if (nodes.length === 0) {
    return <p className={styles.note}>No town upgrades strengthen the party yet. The Town tab has them.</p>;
  }
  const collapsible = nodes.length > COLLAPSE_THRESHOLD;
  const expanded = !collapsible || (userExpanded ?? false);

  return (
    <div className={styles.townBonusWrap}>
      {collapsible && (
        <div className={styles.townBonusHeader}>
          <span className={styles.note}>
            <strong>{nodes.length}</strong> active town bonuses
          </span>
          <Button variant="ghost" aria-expanded={expanded} onClick={() => setUserExpanded(!expanded)}>
            {expanded ? 'Hide' : 'Show all'}
          </Button>
        </div>
      )}
      {expanded && (
        <ul className={styles.list}>
          {nodes.map((node) => {
            const rank = rankOf(active, node.id);
            return (
              <li key={node.id}>
                <Explain id={node.id} />
                <span className={styles.note}>
                  {' '}
                  {townRunGrants(node)
                    .map((g) => describeGrant(g, rank))
                    .join('; ')}
                  {maxRank(node) > 1 && ` (rank ${rank}/${maxRank(node)})`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
