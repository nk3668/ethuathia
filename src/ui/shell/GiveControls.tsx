import { useState } from 'react';
import type { ActionRequest, Command, EntityId, ItemView, ShareView } from '../../sim';
import { runKeyAction } from '../input/useKeymap';
import { Button, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import styles from './PartyColumn.module.css';
import { StairsQuantity } from './StairsQuantity';

/** Sends a give order for `actor` (ETH-216): carried out as their next action, or queued for the next stairs, without possessing them. */
function sendGive(type: 'giveItem' | 'queueGive' | 'unqueueGive' | 'cancelGive', actor: EntityId, fields: Record<string, unknown> = {}): void {
  useSimStore.getState().send({ type, actor, ...fields } as unknown as Command);
}

/** Why `ally` can't take `qty` of `item` right now, or `undefined`. `adjacentOnly` is the mid-floor hand-over. */
function refusal(share: ShareView, allyId: EntityId, weight: number, adjacentOnly: boolean): string | undefined {
  const ally = share.allies.find((a) => a.id === allyId);
  if (ally === undefined) return 'Nobody to hand it to.';
  if (adjacentOnly && ally.distance === null) return `${ally.name} is on another floor.`;
  if (adjacentOnly && !ally.adjacent) return `${ally.name} is ${ally.distance} ${ally.distance === 1 ? 'tile' : 'tiles'} away: only an adjacent ally can take it mid-floor.`;
  if (weight > ally.free) return `${ally.name} can only carry ${ally.free} more.`;
  return undefined;
}

/**
 * "Give to" for a gear piece or potion in a pack (ETH-216, the Bucket Brigade): pick an ally, then hand it over now
 * (an adjacent ally, a turn) or at the next stairs (any ally, free). A possessed adventurer hands it over as their own move.
 */
export function GiveControls({ id, index, item, share, possessed }: { id: EntityId; index: number; item: ItemView; share: ShareView; possessed: boolean }) {
  const [pick, setPick] = useState<EntityId | undefined>(undefined);
  const [pickedQty, setPickedQty] = useState<number>();
  if (share.allies.length === 0) return null;
  const to = pick !== undefined && share.allies.some((a) => a.id === pick) ? pick : (share.allies[0] as { id: EntityId }).id;
  const qty = item.qty;
  const maxQty = Math.min(qty, share.cap);
  const stairsQty = Math.min(pickedQty ?? maxQty, maxQty);
  const stairsItem = stairsQty === 1 ? item.name : `${stairsQty} × ${item.name}`;
  const now = refusal(share, to, item.weight, true);
  const later = refusal(share, to, (item.weight / qty) * stairsQty, false);
  return (
    <span className={styles.packActions}>
      <label className={styles.packSlot}>
        Give to{' '}
        <select aria-label={`Give ${item.name} to`} value={to} onChange={(e) => setPick(Number(e.target.value))}>
          {share.allies.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.adjacent ? ' (next to them)' : a.distance === null ? ' (other floor)' : ` (${a.distance} away)`}
            </option>
          ))}
        </select>
      </label>
      <HandButton
        label="Now"
        reason={now}
        hint={`${possessed ? 'Hand' : 'Order them to hand'} ${item.name} to the ally you picked, who must be next to them. Takes a turn.`}
        onClick={() => (possessed ? runKeyAction({ type: 'act', action: { id: 'give', index, to, ...(qty > 1 ? { qty } : {}) } as ActionRequest }) : sendGive('giveItem', id, { index, to }))}
      />
      <StairsQuantity label={`Give ${item.name} quantity at stairs`} max={maxQty} qty={stairsQty} onChange={setPickedQty} />
      <HandButton
        label="At next stairs"
        reason={later}
        hint={`Pass ${stairsItem} to the ally you picked when the party reaches a new floor. No turn and no need to stand together. Each adventurer takes at most ${share.cap} items per stairs.`}
        onClick={() => sendGive('queueGive', id, { index, to, qty: stairsQty })}
      />
    </span>
  );
}

function HandButton({ label, reason, hint, onClick }: { label: string; reason?: string; hint: string; onClick(): void }) {
  if (reason !== undefined) {
    return (
      <Button variant="ghost" className={styles.packAction} disabledReason={reason} onClick={onClick}>
        {label}
      </Button>
    );
  }
  return (
    <Tooltip content={hint}>
      <Button variant="ghost" className={styles.packAction} onClick={onClick}>
        {label}
      </Button>
    </Tooltip>
  );
}

/** The pending hand-over and the gives waiting for the next stairs, each with a cancel. */
export function QueuedGives({ id, share }: { id: EntityId; share: Pick<ShareView, 'give' | 'gives'> }) {
  if (share.give === undefined && share.gives.length === 0) return null;
  return (
    <>
      {share.give !== undefined && (
        <p className={styles.packRow}>
          <span>Handing over: {share.give}</span>
          <Button variant="ghost" className={styles.packAction} onClick={() => sendGive('cancelGive', id)}>
            Cancel
          </Button>
        </p>
      )}
      {share.gives.map((text, i) => (
        <p key={`${i}-${text}`} className={styles.packRow}>
          <span>At the next stairs: {text}</span>
          <Button variant="ghost" className={styles.packAction} onClick={() => sendGive('unqueueGive', id, { index: i })}>
            Cancel
          </Button>
        </p>
      ))}
    </>
  );
}
