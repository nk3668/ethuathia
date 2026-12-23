import { useState } from 'react';
import { ITEM_CATEGORY_INFO, ITEMS } from '../../content';
import type { ActionRequest, Command, EntityId, ItemView, StashEntryView, StashView } from '../../sim';
import { Explain } from '../codex/Explain';
import { runKeyAction } from '../input/useKeymap';
import { Button, Tooltip } from '../kit';
import { useSimStore } from '../stores/simStore';
import styles from './PartyColumn.module.css';
import { comparePip, qualitySymbol, wasted, withQualityNote } from './packHints';
import { StairsQuantity } from './StairsQuantity';

/** Sends a stash order for `actor` (ETH-245): carried out as their next action, or queued for the next stairs, without possessing them. */
function sendStash(actor: EntityId, fields: Record<string, unknown>): void {
  useSimStore.getState().send({ type: 'orderStash', actor, ...fields } as unknown as Command);
}

/** Sends a use order for the stash entry at `index` (ETH-244 with the stash source). */
function sendQuaff(actor: EntityId, index: number): void {
  useSimStore.getState().send({ type: 'orderGear', actor, order: 'use', index, stash: true } as unknown as Command);
}

const act = (action: ActionRequest): void => runKeyAction({ type: 'act', action });

/** A small stash button with a tooltip saying what it does (or why it is disabled). */
function StashButton({ label, hint, reason, onClick }: { label: string; hint: string; reason?: string; onClick(): void }) {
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

/**
 * "Stash" and "At stairs" for a pack entry (ETH-245, the Quartermaster's Cache). A possessed adventurer stashes it as their
 * own move; otherwise it is an order they carry out next. Scrolls, food and the like can't go in: the button says why.
 */
export function StashPackButtons({ id, index, item, who, possessed }: { id: EntityId; index: number; item: ItemView; who: string; possessed: boolean }) {
  if (item.stashReason === undefined && item.handable !== true) return null;
  const qty = item.qty;
  return (
    <span className={styles.packActions}>
      <StashButton
        label="Stash"
        reason={item.stashReason}
        hint={`${possessed ? 'Put' : `Order ${who} to put`} ${item.name} in the party stash${possessed ? '' : ' on their next turn'}. Takes a turn, only when no enemy is in sight, and only while the stash has room.`}
        onClick={() => (possessed ? act({ id: 'stash', index, ...(qty > 1 ? { qty } : {}) }) : sendStash(id, { order: 'deposit', index, qty }))}
      />
      {item.handable === true && (
        <StashButton
          label="At stairs"
          hint={`Put ${item.name} in the party stash when the party reaches a new floor. No turn and no need to be calm.`}
          onClick={() => sendStash(id, { order: 'queueDeposit', index, qty })}
        />
      )}
    </span>
  );
}

function StashEntry({ id, entry, index, who, possessed, full, cap }: { id: EntityId; entry: StashEntryView; index: number; who: string; possessed: boolean; full: boolean; cap: number }) {
  const [pickedQty, setPickedQty] = useState<number>();
  const maxQty = Math.min(entry.qty, cap);
  const stairsQty = Math.min(pickedQty ?? maxQty, maxQty);
  const stairsItem = stairsQty === 1 ? entry.name : `${stairsQty} × ${entry.name}`;
  const categoryLabel = ITEMS.has(entry.def) ? ITEM_CATEGORY_INFO[ITEMS.get(entry.def).category].label : 'Item';
  const notes = [entry.pickNote, entry.training].filter((n): n is string => n !== undefined && n !== '').join(' ');
  const as = (item: StashEntryView): ItemView => ({ ...item, usable: true });
  const mark = qualitySymbol(entry.quality);
  const pip = comparePip(entry.compare);
  return (
    <li className={`${styles.packRow} ${styles.packItemRow}`}>
      <span className={styles.qualityItem} data-quality={entry.quality}>
        {mark !== '' && (
          <span className={styles.qualityMark} aria-hidden="true">
            {mark}{' '}
          </span>
        )}
        <Explain
          id={entry.def}
          name={entry.name}
          note={withQualityNote(entry.quality, [entry.stateNote, entry.training].filter((n): n is string => n !== undefined && n !== '').join(' ') || undefined, entry.compareNote)}
          unidentified={entry.typeUnknown === true ? { name: entry.name, category: categoryLabel } : undefined}
        />
        {pip !== '' && (
          <span className={styles.comparePip} data-compare={entry.compare} aria-hidden="true">
            {' '}{pip}
          </span>
        )}
        {entry.qty > 1 && <span className={styles.packQty}> ×{entry.qty}</span>}
      </span>
      <span className={styles.packActions}>
        <StashButton
          label="Take"
          reason={entry.takeReason}
          hint={`${possessed ? 'Take' : `Order ${who} to take`} ${entry.name} from the party stash into ${possessed ? 'your' : 'their'} pack. Takes a turn.`}
          onClick={() => (possessed ? act({ id: 'unstash', stashIndex: index, ...(entry.qty > 1 ? { qty: entry.qty } : {}) }) : sendStash(id, { order: 'withdraw', index, qty: entry.qty }))}
        />
        <StairsQuantity label={`Take ${entry.name} quantity at stairs`} max={maxQty} qty={stairsQty} onChange={setPickedQty} />
        <StashButton
          label="At stairs"
          hint={`Take ${stairsItem} from the party stash when the party reaches a new floor. No turn. Each adventurer takes at most ${cap} items per stairs, including gives.`}
          onClick={() => sendStash(id, { order: 'queueWithdraw', index, qty: stairsQty })}
        />
        {entry.wearable === true && (
          <StashButton
            label="Equip"
            reason={entry.equipReason}
            hint={`${possessed ? 'Put on' : `Order ${who} to put on`} ${entry.name} straight from the stash; whatever was worn there goes into the pack, or the stash if the pack is full. Takes a turn, only when no enemy is in sight.${notes === '' ? '' : ` ${notes}`}`}
            onClick={() => (possessed ? act({ id: 'equipStash', stashIndex: index }) : sendStash(id, { order: 'equip', index }))}
          />
        )}
        {entry.drinkable === true && (
          <StashButton
            label="Quaff"
            reason={entry.quaffReason}
            hint={`${possessed ? 'Drink' : `Order ${who} to drink`} one ${entry.name} straight from the stash. Takes a turn and works in a fight.${wasted(as(entry), who, full)}`}
            onClick={() => (possessed ? act({ id: 'quaffStash', stashIndex: index }) : sendQuaff(id, index))}
          />
        )}
      </span>
    </li>
  );
}

/**
 * The party stash (ETH-245), shown only with the Quartermaster's Cache: the room, the selected adventurer's moves waiting
 * for the next stairs, and each entry with Take, Equip and Quaff for them. The view comes from the sim's snapshot, so every
 * reason a button is off is the sim's own.
 */
export function StashSection({ id, stash, who, possessed, full }: { id: EntityId; stash: StashView; who: string; possessed: boolean; full: boolean }) {
  return (
    <section aria-label="Party stash">
      <p className={styles.packHeader}>
        <Tooltip content="The party's shared stash for gear and potions: as roomy as all the living adventurers' packs together. It shrinks when someone falls; nothing is lost, but nothing more goes in until there is room. What is left is sold when the party leaves, and a wipe sells it at half price.">
          <span tabIndex={0} data-over={stash.used > stash.limit || undefined}>
            Party stash {stash.used}/{stash.limit}
          </span>
        </Tooltip>
      </p>
      {stash.queued.map((text, i) => (
        <p key={`${i}-${text}`} className={styles.packRow}>
          <span>At the next stairs: {text}</span>
          <Button variant="ghost" className={styles.packAction} onClick={() => sendStash(id, { order: 'unqueue', index: i })}>
            Cancel
          </Button>
        </p>
      ))}
      {stash.items.length === 0 ? (
        <p className={styles.packEmpty}>Nothing in the stash.</p>
      ) : (
        <ul className={styles.packList} aria-label="Stash items">
          {stash.items.map((entry, i) => (
            <StashEntry key={`${entry.def}-${i}`} id={id} entry={entry} index={i} who={who} possessed={possessed} full={full} cap={stash.cap} />
          ))}
        </ul>
      )}
    </section>
  );
}
