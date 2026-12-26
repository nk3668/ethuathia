import { useShallow } from 'zustand/react/shallow';
import type { EntityId } from '../../sim';
import { Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import { gatherFor, goodsNoun } from './goodsText';
import styles from './PartyCard.module.css';

/**
 * On the card of an adventurer carrying Gather goods (ETH-027): the party's progress, "2/4", with this
 * one's own count in the tooltip. Nothing for anyone else.
 */
export function GoodsMarkers({ id, name }: { id: EntityId; name: string }) {
  // One "item|own|current|target" per goods kind carried, as strings so the card rerenders only on a change.
  const carried = useSimStore(
    useShallow((s) => {
      const snap = s.snapshot;
      const pack = snap?.domains.items.members[id];
      if (snap === null || pack === undefined) return [];
      const own = new Map<string, number>();
      for (const item of pack.items) own.set(item.def, (own.get(item.def) ?? 0) + item.qty);
      return [...own].flatMap(([def, qty]) => {
        const found = gatherFor(snap.domains.quests.contracts, def);
        return found === undefined ? [] : [`${def}|${qty}|${found.view.current}|${found.view.target}|${found.def.name}`];
      });
    }),
  );
  return carried.map((entry) => {
    const [item, qty, current, target, contract] = entry.split('|') as [string, string, string, string, string];
    return (
      <Tooltip
        key={item}
        // The progress stops at the goal, so with spares it says no more than that the party has enough.
        content={`${contract}: the party ${current === target ? `has the ${target}` : `carries ${current} of the ${target}`} ${goodsNoun(item)} it needs. ${name} carries ${qty}.`}
      >
        <span className={styles.goods} tabIndex={0}>
          <span aria-hidden="true">◆ </span>
          <span className="sr-only">{`${goodsNoun(item)} `}</span>
          {current}/{target}
        </span>
      </Tooltip>
    );
  });
}
